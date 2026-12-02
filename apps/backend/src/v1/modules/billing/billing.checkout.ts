import Stripe from "stripe";
import moment from "moment";
import {
  AbilityAction,
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  CATALOGUE_PRICE_STATUS,
  CHECKOUT_STATUS,
  CheckoutMethod,
  CheckoutQuoteDto,
  CheckoutResultDto,
  CheckoutStatusDto,
  ISession,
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
import { BILLING_CURRENCY, getCheckoutConfig, getTaxMode, TAX_MODE, TIER_DISPLAY_NAMES } from "./billing.config";
import { calculateTax } from "./billing.tax";
import { isBillingVerified, requireBillingTenant } from "./billing.access";
import { ensureStripeCustomer } from "./billing.customer";
import { findTaxRate, usesTaxRate } from "./billing.stripe-setup";

export interface StartCheckoutInput {
  priceCode: BILLING_PRICE_CODE;
  acceptTerms: boolean;
  termsVersion: string;
  paymentMethod?: CheckoutMethod;
}

interface Deps {
  stripe?: Stripe;
  now?: Date;
}

export const LIVE_SUBSCRIPTION_STATUSES = [
  SUBSCRIPTION_STATUS.INCOMPLETE,
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.PAST_DUE,
];

const addMonths = (date: Date, months: number) => moment.utc(date).add(months, "months").toDate();

/** The active, synced version of a plan price. Anything else can't be bought. */
export const getSellablePrice = async (priceCode: BILLING_PRICE_CODE) => {
  const price = await CataloguePrice.findOne({ priceCode, status: CATALOGUE_PRICE_STATUS.ACTIVE }).lean();
  if (!price?.stripePriceId || !price.tier) throw new BadRequestException(`${priceCode} isn't on sale.`);
  return price as typeof price & { stripePriceId: string; tier: NonNullable<typeof price.tier> };
};

export const getQuote = async (
  session: ISession,
  priceCode: BILLING_PRICE_CODE,
  { now = new Date() }: Deps = {}
): Promise<CheckoutQuoteDto> => {
  requireBillingTenant(session);
  const price = await getSellablePrice(priceCode);
  const { netAmount, taxAmount, grossAmount, taxPercentage } = calculateTax(price.unitAmount);
  const { termsVersion, termsUrl } = getCheckoutConfig();
  const periodMonths = price.interval === BILLING_INTERVAL.YEAR ? 12 : 0;

  return {
    tier: price.tier,
    name: TIER_DISPLAY_NAMES[price.tier],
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
    renewsAt: addMonths(now, periodMonths).toISOString(),
    minimumTermMonths: price.minimumTermMonths,
    commitmentEndAt: price.minimumTermMonths ? addMonths(now, price.minimumTermMonths).toISOString() : null,
    terms: { version: termsVersion, url: termsUrl },
  };
};

const assertTermsAccepted = (input: StartCheckoutInput, termsVersion: string | null): string => {
  if (!termsVersion) throw new ServiceUnavailableException("Billing terms aren't set up yet. Please try again later.");
  if (input.acceptTerms !== true) throw new BadRequestException("You must accept the terms to continue.");
  if (input.termsVersion !== termsVersion) {
    throw new ConflictException("The terms have changed. Please review the latest version and accept again.");
  }
  return termsVersion;
};

/** Null when Stripe Tax works out VAT itself. */
const taxRateIdFor = async (stripe: Stripe) => {
  if (!(await usesTaxRate(stripe))) return null;
  const rate = await findTaxRate(stripe);
  if (!rate) throw new ServiceUnavailableException("The VAT rate isn't set up in Stripe. Run the stripe:sync script.");
  return rate.id;
};

const withSessionId = (url: string) => `${url}${url.includes("?") ? "&" : "?"}session_id={CHECKOUT_SESSION_ID}`;

// a second open session could be paid too and start a second subscription
const expireOpenCheckouts = async (stripe: Stripe, tenantId: string) => {
  const open = await BillingCheckout.find({ tenantId, status: CHECKOUT_STATUS.OPEN }).lean();
  for (const checkout of open) {
    try {
      await stripe.checkout.sessions.expire(checkout.stripeSessionId);
      await BillingCheckout.updateOne({ _id: checkout._id }, { $set: { status: CHECKOUT_STATUS.EXPIRED } });
    } catch {
      // already completed or expired in Stripe; the webhook settles its status
    }
  }
};

export const startCheckout = async (
  session: ISession,
  input: StartCheckoutInput,
  { stripe = getStripe(), now = new Date() }: Deps = {}
): Promise<CheckoutResultDto> => {
  const tenantId = requireBillingTenant(session);
  if (!(await isBillingVerified(tenantId))) {
    throw new ForbiddenException("Your organisation needs to be verified before it can buy a plan.");
  }

  const config = getCheckoutConfig();
  const termsVersion = assertTermsAccepted(input, config.termsVersion);
  const price = await getSellablePrice(input.priceCode);

  if (await BillingSubscription.exists({ tenantId, status: { $in: LIVE_SUBSCRIPTION_STATUSES } })) {
    throw new ConflictException("Your organisation already has a plan. Change it from the billing page instead.");
  }

  const account = (await ensureStripeCustomer(stripe, tenantId, session.user._id!))!;
  const customer = account.stripeCustomerId!;
  const taxRateId = await taxRateIdFor(stripe);
  const taxRates = taxRateId ? { tax_rates: [taxRateId] } : {};
  const automaticTax = taxRateId ? {} : { automatic_tax: { enabled: true } };
  const metadata = {
    tenantId,
    userId: session.user._id!,
    priceCode: price.priceCode,
    priceVersion: String(price.version),
    cataloguePriceId: String(price._id),
    termsVersion,
  };
  const record = {
    tenantId,
    userId: session.user._id,
    priceCode: price.priceCode,
    priceVersion: price.version,
    cataloguePriceId: price._id,
    termsVersion,
    termsAcceptedAt: now,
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

  await expireOpenCheckouts(stripe, tenantId);

  const checkout = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: tenantId,
    line_items: [{ price: price.stripePriceId, quantity: 1, ...taxRates }],
    allowed_payment_method_types: config.bacsEnabled ? ["card", "bacs_debit"] : ["card"],
    billing_address_collection: "required",
    customer_update: { address: "auto", name: "auto" },
    tax_id_collection: { enabled: true },
    ...automaticTax,
    subscription_data: { metadata },
    metadata,
    success_url: withSessionId(config.successUrl),
    cancel_url: config.cancelUrl,
  });

  await BillingCheckout.create({ ...record, status: CHECKOUT_STATUS.OPEN, stripeSessionId: checkout.id });
  return { method: "checkout", url: checkout.url, sessionId: checkout.id, subscriptionId: null };
};

export const getCheckoutStatus = async (session: ISession, sessionId: string): Promise<CheckoutStatusDto> => {
  const tenantId = requireBillingTenant(session, AbilityAction.Read);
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
  };
};
