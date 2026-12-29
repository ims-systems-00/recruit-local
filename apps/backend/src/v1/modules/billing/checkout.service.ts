import Stripe from "stripe";
import {
  BILLING_PRICE_CODE,
  CATALOGUE_PRICE_STATUS,
  CHECKOUT_STATUS,
  CheckoutMethod,
  CheckoutQuoteDto,
  CheckoutResultDto,
  CheckoutStatusDto,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
} from "@rl/types";
import { getStripe } from "../../../.config/stripe";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from "../../../common/helper/errors/api-error";
import { CataloguePrice } from "../../../models/catalogue-price.model";
import { BillingCheckout } from "../../../models/billing-checkout.model";
import { BillingSubscription } from "../../../models/billing-subscription.model";
import {
  BILLING_CURRENCY,
  getCheckoutConfig,
  getTaxMode,
  LIVE_SUBSCRIPTION_STATUSES,
  TAX_MODE,
  TIER_DISPLAY_NAMES,
} from "./billing.config";
import { calculateTax } from "./billing.tax";
import { addMonths, periodMonths, unix } from "./billing.utils";
import { isBillingVerified } from "./billing.access";
import { ensureStripeCustomer } from "./customer.service";
import { findTaxRate, usesTaxRate } from "./stripe-setup.service";
import { getPassEndsAt, nextPassEnd } from "./single-pass.service";
import { assessmentsFromCheckout, findAssessmentPack, isAssessmentPack } from "./assessment-pack.service";

export interface StartCheckoutInput {
  priceCode: BILLING_PRICE_CODE;
  acceptTerms: boolean;
  termsVersion: string;
  paymentMethod?: CheckoutMethod;
  /** Packs to buy; only assessment packs take more than 1. */
  quantity?: number;
}

export interface StartCheckoutParams {
  tenantId: string;
  userId: string;
  input: StartCheckoutInput;
}

interface Deps {
  stripe?: Stripe;
  now?: Date;
}

const isSinglePass = (priceCode: BILLING_PRICE_CODE) => priceCode === BILLING_PRICE_CODE.ADVERT;

/** Any active, synced price, plan or not. */
export const findSellablePrice = async (priceCode: BILLING_PRICE_CODE) => {
  const price = await CataloguePrice.findOne({ priceCode, status: CATALOGUE_PRICE_STATUS.ACTIVE }).lean();
  if (!price?.stripePriceId) throw new BadRequestException(`${priceCode} isn't on sale.`);
  return price as typeof price & { stripePriceId: string };
};

/** The active, synced version of a plan price. Anything else can't be bought. */
export const getSellablePrice = async (priceCode: BILLING_PRICE_CODE) => {
  const price = await findSellablePrice(priceCode);
  if (!price.tier) throw new BadRequestException(`${priceCode} isn't on sale.`);
  return price as typeof price & { tier: NonNullable<typeof price.tier> };
};

export const getQuote = async (
  priceCode: BILLING_PRICE_CODE,
  { now = new Date(), tenantId, quantity = 1 }: { now?: Date; tenantId?: string; quantity?: number } = {}
): Promise<CheckoutQuoteDto> => {
  const singlePass = isSinglePass(priceCode);
  const pack = findAssessmentPack(priceCode);
  const price = singlePass || pack ? await findSellablePrice(priceCode) : await getSellablePrice(priceCode);
  const tier = price.tier ?? PLAN_TIER.PAYG;
  const { netAmount, taxAmount, grossAmount, taxPercentage } = calculateTax(price.unitAmount * quantity);
  const { termsVersion, termsUrl } = getCheckoutConfig();
  const passEndsAt = singlePass ? nextPassEnd(tenantId ? await getPassEndsAt(tenantId) : null, now) : null;

  return {
    tier,
    name: pack?.name ?? TIER_DISPLAY_NAMES[tier],
    priceCode: price.priceCode,
    priceVersion: price.version,
    interval: price.interval,
    currency: BILLING_CURRENCY,
    netAmount,
    taxAmount,
    grossAmount,
    taxPercentage,
    taxIsEstimate: getTaxMode() !== TAX_MODE.TAX_RATE,
    startsAt: now.toISOString(),
    renewsAt: singlePass || pack ? null : addMonths(now, periodMonths(price.interval)).toISOString(),
    passEndsAt: passEndsAt?.toISOString() ?? null,
    quantity,
    assessments: pack ? pack.assessments * quantity : null,
    minimumTermMonths: price.minimumTermMonths,
    commitmentEndAt: price.minimumTermMonths ? addMonths(now, price.minimumTermMonths).toISOString() : null,
    terms: { version: termsVersion, url: termsUrl },
  };
};

/** Throws unless the current terms version was accepted. Shared by checkout and plan changes. */
export const assertTermsAccepted = (acceptTerms: boolean, acceptedVersion: string): string => {
  const { termsVersion } = getCheckoutConfig();
  if (!termsVersion) throw new ServiceUnavailableException("Billing terms aren't set up yet. Please try again later.");
  if (acceptTerms !== true) throw new BadRequestException("You must accept the terms to continue.");
  if (acceptedVersion !== termsVersion) {
    throw new ConflictException("The terms have changed. Please review the latest version and accept again.");
  }
  return termsVersion;
};

// an older preview has to be redone, so the charge still matches what was shown
const PREVIEW_VALID_SECONDS = 10 * 60;

/** Throws once a price preview is too old to charge from. */
export const assertPreviewFresh = (prorationDate: number, now: Date) => {
  if (unix(now) - prorationDate > PREVIEW_VALID_SECONDS || prorationDate > unix(now) + 60) {
    throw new ConflictException("The price preview has expired. Preview the change again.");
  }
};

/** Null when Stripe Tax works out VAT itself. */
export const taxRateIdFor = async (stripe: Stripe) => {
  if (!(await usesTaxRate(stripe))) return null;
  const rate = await findTaxRate(stripe);
  if (!rate) throw new ServiceUnavailableException("The VAT rate isn't set up in Stripe. Run the stripe:sync script.");
  return rate.id;
};

const withSessionId = (url: string) => `${url}${url.includes("?") ? "&" : "?"}session_id={CHECKOUT_SESSION_ID}`;

// a second open session could be paid too and start a second subscription
const expireOpenCheckouts = async (stripe: Stripe, tenantId: string) => {
  const open = await BillingCheckout.find({ tenantId, status: CHECKOUT_STATUS.OPEN }).lean();
  const plansAndPasses = open.filter((checkout) => !isAssessmentPack(checkout.priceCode));
  for (const checkout of plansAndPasses) {
    try {
      await stripe.checkout.sessions.expire(checkout.stripeSessionId);
      await BillingCheckout.updateOne({ _id: checkout._id }, { $set: { status: CHECKOUT_STATUS.EXPIRED } });
    } catch {
      // already completed or expired in Stripe; the webhook settles its status
    }
  }
};

// a plan in grace or blocked still counts, since bought assessments work then too
const assertCanBuyPack = async (tenantId: string, now: Date) => {
  const [onPlan, passEndsAt] = await Promise.all([
    BillingSubscription.exists({
      tenantId,
      status: { $in: [SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.PAST_DUE] },
    }),
    getPassEndsAt(tenantId),
  ]);
  if (!onPlan && !(passEndsAt && passEndsAt > now)) {
    throw new ConflictException("Extra AI assessments need a plan or a Single pass. Buy one first.");
  }
};

export const startCheckout = async (
  { tenantId, userId, input }: StartCheckoutParams,
  { stripe = getStripe(), now = new Date() }: Deps = {}
): Promise<CheckoutResultDto> => {
  if (!(await isBillingVerified(tenantId))) {
    throw new ForbiddenException("Your organisation needs to be verified before it can buy a plan.");
  }

  const config = getCheckoutConfig();
  const termsVersion = assertTermsAccepted(input.acceptTerms, input.termsVersion);
  const singlePass = isSinglePass(input.priceCode);
  const pack = isAssessmentPack(input.priceCode);
  const oneOff = singlePass || pack;
  const quantity = pack ? (input.quantity ?? 1) : 1;
  const price = oneOff ? await findSellablePrice(input.priceCode) : await getSellablePrice(input.priceCode);

  if (pack) {
    await assertCanBuyPack(tenantId, now);
    if (input.paymentMethod === "invoice") {
      throw new BadRequestException("Extra AI assessments can't be paid by invoice.");
    }
  } else if (await BillingSubscription.exists({ tenantId, status: { $in: LIVE_SUBSCRIPTION_STATUSES } })) {
    throw new ConflictException(
      singlePass
        ? "Your organisation already has a plan, so it doesn't need a Single pass."
        : "Your organisation already has a plan. Change it from the billing page instead."
    );
  }
  if (singlePass && input.paymentMethod === "invoice") {
    throw new BadRequestException("A Single pass is paid by card.");
  }

  const account = (await ensureStripeCustomer(stripe, tenantId, userId))!;
  const customer = account.stripeCustomerId!;
  const taxRateId = await taxRateIdFor(stripe);
  const taxRates = taxRateId ? { tax_rates: [taxRateId] } : {};
  const automaticTax = taxRateId ? {} : { automatic_tax: { enabled: true } };
  const metadata = {
    tenantId,
    userId,
    priceCode: price.priceCode,
    priceVersion: String(price.version),
    cataloguePriceId: String(price._id),
    termsVersion,
  };
  const record = {
    tenantId,
    userId,
    priceCode: price.priceCode,
    priceVersion: price.version,
    cataloguePriceId: price._id,
    termsVersion,
    termsAcceptedAt: now,
    quantity,
  };

  if (input.paymentMethod === "invoice") {
    if (!config.invoicePaymentsEnabled || !account.invoiceBillingApproved) {
      throw new ForbiddenException("Paying by invoice isn't available for this account.");
    }
    // TODO(TBD-13): Checkout can't bill by invoice, so the subscription is created directly
    const subscription = await stripe.subscriptions.create({
      customer,
      items: [{ price: price.stripePriceId, ...taxRates }],
      collection_method: "send_invoice",
      days_until_due: config.invoiceDaysUntilDue,
      ...automaticTax,
      metadata,
    });
    await BillingCheckout.create({ ...record, status: CHECKOUT_STATUS.COMPLETED, stripeSessionId: subscription.id });
    return { method: "invoice", url: null, sessionId: null, subscriptionId: subscription.id };
  }

  if (!pack) await expireOpenCheckouts(stripe, tenantId);

  const shared = {
    customer,
    client_reference_id: tenantId,
    line_items: [{ price: price.stripePriceId, quantity, ...taxRates }],
    billing_address_collection: "required" as const,
    customer_update: { address: "auto" as const, name: "auto" as const },
    tax_id_collection: { enabled: true },
    ...automaticTax,
    metadata,
    success_url: withSessionId(config.successUrl),
    cancel_url: config.cancelUrl,
  };
  const checkout = await stripe.checkout.sessions.create(
    oneOff
      ? {
          ...shared,
          mode: "payment",
          allowed_payment_method_types: pack && config.bacsEnabled ? ["card", "bacs_debit"] : ["card"],
          invoice_creation: { enabled: true, invoice_data: { metadata } },
          payment_intent_data: { metadata },
        }
      : {
          ...shared,
          mode: "subscription",
          allowed_payment_method_types: config.bacsEnabled ? ["card", "bacs_debit"] : ["card"],
          subscription_data: { metadata },
        }
  );

  await BillingCheckout.create({ ...record, status: CHECKOUT_STATUS.OPEN, stripeSessionId: checkout.id });
  return { method: "checkout", url: checkout.url, sessionId: checkout.id, subscriptionId: null };
};

export const getCheckoutStatus = async (tenantId: string, sessionId: string): Promise<CheckoutStatusDto> => {
  const checkout = await BillingCheckout.findOne({ tenantId, stripeSessionId: sessionId }).lean();
  if (!checkout) throw new NotFoundException("Checkout not found.");

  const subscription = await BillingSubscription.findOne({ tenantId }).sort({ createdAt: -1 }).lean();
  return {
    status: checkout.status,
    priceCode: checkout.priceCode,
    subscription: subscription
      ? {
          status: subscription.status,
          tier: subscription.tier,
          currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
        }
      : null,
    passEndsAt: checkout.passEndsAt?.toISOString() ?? null,
    assessments: isAssessmentPack(checkout.priceCode) ? await assessmentsFromCheckout(String(checkout._id)) : null,
  };
};
