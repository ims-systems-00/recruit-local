import Stripe from "stripe";
import {
  AddOnPreviewDto,
  AddOnPurchaseResultDto,
  BILLING_PRICE_CODE,
  SUBSCRIPTION_STATUS,
  SubscriptionDto,
} from "@rl/types";
import { getStripe } from "../../../.config/stripe";
import { BadRequestException, ConflictException } from "../../../common/helper/errors/api-error";
import { BillingAddOnChange } from "../../../models/billing-addon-change.model";
import { getCheckoutConfig, PLAN_ADDONS } from "./billing.config";
import { invoiceTaxAmount } from "./billing.dto";
import { idOf, unix } from "./billing.utils";
import { assertPreviewFresh, assertTermsAccepted, findSellablePrice, taxRateIdFor } from "./checkout.service";
import { getEntitlements } from "./entitlement.service";
import { clearHeldRenewal, readLines, renewalDate, scheduleRenewal } from "./renewal.service";
import {
  readSubscriptionItems,
  retrieveSubscription,
  syncSubscriptionNow,
  upcomingPhase,
} from "./subscription-sync.service";
import { loadSubscriptionDto, requireCurrentSubscription } from "./subscription.service";

export interface AddOnPurchaseInput {
  priceCode: BILLING_PRICE_CODE;
  quantity: number;
  /** How many they had when the price was previewed. */
  currentQuantity: number;
  prorationDate: number;
  acceptTerms: boolean;
  termsVersion: string;
}

export interface BuyAddOnParams {
  tenantId: string;
  userId: string;
  input: AddOnPurchaseInput;
}

export interface AddOnRenewalInput {
  priceCode: BILLING_PRICE_CODE;
  /** How many to keep from the next renewal. All of them undoes a planned removal. */
  quantity: number;
}

interface Deps {
  stripe?: Stripe;
  now?: Date;
}

// Link pays from a saved card
const SAVED_CARD_TYPES = ["card", "link"];

const findAddOn = (priceCode: BILLING_PRICE_CODE) => {
  const addOn = PLAN_ADDONS.find((entry) => entry.priceCode === priceCode);
  if (!addOn) throw new BadRequestException(`${priceCode} isn't an add-on.`);
  return addOn;
};

const paysBySavedCard = (subscription: Stripe.Subscription) => {
  if (subscription.collection_method === "send_invoice") return false;
  const customer = subscription.customer as Stripe.Customer;
  const method = subscription.default_payment_method ?? customer.invoice_settings?.default_payment_method;
  return Boolean(method && typeof method === "object" && SAVED_CARD_TYPES.includes(method.type));
};

/** The subscription, once it's clear add-ons can be bought on it. */
const loadForPurchase = async (stripe: Stripe, tenantId: string) => {
  const current = await requireCurrentSubscription(tenantId);
  if (current.status !== SUBSCRIPTION_STATUS.ACTIVE) {
    throw new ConflictException("Your plan has an unpaid invoice. Sort out the payment before buying add-ons.");
  }
  if (current.cancelAtPeriodEnd) {
    throw new ConflictException("Your plan is set to cancel. Keep it first, then buy add-ons.");
  }

  const subscription = await stripe.subscriptions.retrieve(current.stripeSubscriptionId, {
    expand: ["schedule", "default_payment_method", "customer.invoice_settings.default_payment_method"],
  });
  // Stripe drops an unpaid change when another one is made
  if (subscription.pending_update) {
    throw new ConflictException("You have a change waiting for payment. Pay its invoice first, then buy add-ons.");
  }
  if (upcomingPhase(subscription)) {
    throw new ConflictException("You have a change scheduled for renewal. Call it off first, then buy add-ons.");
  }
  if (!paysBySavedCard(subscription)) {
    throw new ConflictException("Add-ons are paid by saved card. Add a card as your payment method first.");
  }
  return { current, subscription };
};

const resolvePurchase = async (
  stripe: Stripe,
  tenantId: string,
  { priceCode, quantity }: Pick<AddOnPurchaseInput, "priceCode" | "quantity">
) => {
  const addOn = findAddOn(priceCode);
  const { current, subscription } = await loadForPurchase(stripe, tenantId);
  const price = await findSellablePrice(priceCode);
  const lines = (await readSubscriptionItems(subscription)).addOns.filter((line) => line.price.priceCode === priceCode);

  // slots on an older price stay on their own line
  const line = lines.find(({ item }) => idOf(item.price) === price.stripePriceId)?.item;
  return {
    addOn,
    current,
    subscription,
    price,
    currentQuantity: lines.reduce((sum, { item }) => sum + (item.quantity ?? 1), 0),
    items: [
      line ? { id: line.id, quantity: (line.quantity ?? 1) + quantity } : { price: price.stripePriceId, quantity },
    ],
    taxRateId: await taxRateIdFor(stripe),
  };
};

export const previewAddOn = async (
  tenantId: string,
  input: Pick<AddOnPurchaseInput, "priceCode" | "quantity">,
  { stripe = getStripe(), now = new Date() }: Deps = {}
): Promise<AddOnPreviewDto> => {
  const { addOn, current, price, currentQuantity, items, taxRateId } = await resolvePurchase(stripe, tenantId, input);
  const { termsVersion, termsUrl } = getCheckoutConfig();
  const prorationDate = unix(now);
  const [preview, { limits }] = await Promise.all([
    stripe.invoices.createPreview({
      customer: current.stripeCustomerId,
      subscription: current.stripeSubscriptionId,
      subscription_details: {
        items,
        proration_behavior: "always_invoice",
        proration_date: prorationDate,
        ...(taxRateId ? { default_tax_rates: [taxRateId] } : {}),
      },
    }),
    getEntitlements(tenantId, now),
  ]);
  const limit = limits[addOn.limitKey];

  return {
    priceCode: input.priceCode,
    name: addOn.name,
    quantity: input.quantity,
    currentQuantity,
    newLimit: limit === null ? null : limit + input.quantity,
    unitAmount: price.unitAmount,
    netAmount: preview.total_excluding_tax ?? preview.subtotal,
    taxAmount: invoiceTaxAmount(preview),
    amountDue: preview.amount_due,
    renewsAt: current.currentPeriodEnd?.toISOString() ?? null,
    prorationDate,
    terms: { version: termsVersion, url: termsUrl },
  };
};

/** Adds them to the plan's subscription and charges the saved card; they only start once it's paid. */
export const buyAddOn = async (
  { tenantId, userId, input }: BuyAddOnParams,
  { stripe = getStripe(), now = new Date() }: Deps = {}
): Promise<AddOnPurchaseResultDto> => {
  const termsVersion = assertTermsAccepted(input.acceptTerms, input.termsVersion);
  assertPreviewFresh(input.prorationDate, now);
  const { addOn, current, subscription, price, currentQuantity, items, taxRateId } = await resolvePurchase(
    stripe,
    tenantId,
    input
  );
  // also stops a repeated click from buying twice
  if (currentQuantity !== input.currentQuantity) {
    throw new ConflictException(`Your number of ${addOn.name} add-ons has changed. Check the price again.`);
  }

  // a finished schedule would still control the subscription's lines
  const scheduleId = idOf(subscription.schedule);
  if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);

  // Stripe won't take a tax rate along with a change that waits for payment
  if (taxRateId && !subscription.default_tax_rates?.some((rate) => rate.id === taxRateId)) {
    await stripe.subscriptions.update(current.stripeSubscriptionId, { default_tax_rates: [taxRateId] });
  }

  const updated = await stripe.subscriptions.update(current.stripeSubscriptionId, {
    items,
    proration_behavior: "always_invoice",
    proration_date: input.prorationDate,
    payment_behavior: "pending_if_incomplete",
  });
  await clearHeldRenewal(current.stripeSubscriptionId);
  await syncSubscriptionNow(updated);

  await BillingAddOnChange.create({
    tenantId,
    userId,
    priceCode: price.priceCode,
    priceVersion: price.version,
    fromQuantity: currentQuantity,
    toQuantity: currentQuantity + input.quantity,
    termsVersion,
    termsAcceptedAt: now,
    effectiveAt: now,
    stripeSubscriptionId: current.stripeSubscriptionId,
  });

  return {
    status: updated.pending_update ? "awaiting_payment" : "applied",
    subscription: await loadSubscriptionDto(current._id),
  };
};

/** Sets how many of an add-on renew with the plan. They all keep working until then, and nothing is refunded. */
export const setAddOnRenewal = async (
  { tenantId, userId, input }: { tenantId: string; userId: string; input: AddOnRenewalInput },
  { stripe = getStripe() }: Deps = {}
): Promise<SubscriptionDto> => {
  const addOn = findAddOn(input.priceCode);
  const current = await requireCurrentSubscription(tenantId);
  if (current.status !== SUBSCRIPTION_STATUS.ACTIVE) {
    throw new ConflictException("Your plan has an unpaid invoice. Sort out the payment before changing add-ons.");
  }
  if (current.cancelAtPeriodEnd) {
    throw new ConflictException("Your plan is set to cancel, so your add-ons already end with it.");
  }

  const subscription = await retrieveSubscription(stripe, current.stripeSubscriptionId);
  if (subscription.pending_update) {
    throw new ConflictException("You have a change waiting for payment. Pay its invoice first, then change add-ons.");
  }

  const lines = await readLines(subscription, current.heldRenewal);
  const owned = lines.addOns.filter(({ priceCode }) => priceCode === input.priceCode);
  const total = owned.reduce((sum, { quantity }) => sum + quantity, 0);
  const planned = owned.reduce((sum, { nextQuantity }) => sum + nextQuantity, 0);
  if (input.quantity > total) {
    throw new BadRequestException(`You have ${total} ${addOn.name} add-on${total === 1 ? "" : "s"}. Buy more instead.`);
  }
  if (input.quantity === planned) return loadSubscriptionDto(current._id);

  // the oldest price is kept longest
  const kept = new Map<string, number>();
  let left = input.quantity;
  for (const { itemId, quantity } of [...owned].sort((a, b) => a.priceVersion - b.priceVersion)) {
    kept.set(itemId, Math.min(quantity, left));
    left -= Math.min(quantity, left);
  }

  const effectiveAt = renewalDate(current);
  const addOns = lines.addOns.map((line) => ({ ...line, nextQuantity: kept.get(line.itemId) ?? line.nextQuantity }));
  await scheduleRenewal(stripe, subscription, { ...lines, addOns }, effectiveAt);
  await clearHeldRenewal(current.stripeSubscriptionId);
  await syncSubscriptionNow(await retrieveSubscription(stripe, current.stripeSubscriptionId));

  await BillingAddOnChange.create({
    tenantId,
    userId,
    priceCode: input.priceCode,
    priceVersion: Math.max(...owned.map(({ priceVersion }) => priceVersion)),
    fromQuantity: planned,
    toQuantity: input.quantity,
    effectiveAt,
    stripeSubscriptionId: current.stripeSubscriptionId,
  });
  return loadSubscriptionDto(current._id);
};
