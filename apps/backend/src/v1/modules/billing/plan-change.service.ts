import Stripe from "stripe";
import {
  BILLING_PRICE_CODE,
  PLAN_CHANGE_KIND,
  PlanChangePreviewDto,
  PlanChangeResultDto,
  SUBSCRIPTION_STATUS,
  SubscriptionDto,
} from "@rl/types";
import { getStripe } from "../../../.config/stripe";
import { BadRequestException, ConflictException } from "../../../common/helper/errors/api-error";
import { BillingPlanChange } from "../../../models/billing-plan-change.model";
import { getCheckoutConfig, TIER_DISPLAY_NAMES, TIER_RANK } from "./billing.config";
import { invoiceTaxAmount, toAddOnDtos } from "./billing.dto";
import { addMonths, idOf, periodMonths, unix } from "./billing.utils";
import { assertPreviewFresh, assertTermsAccepted, getSellablePrice } from "./checkout.service";
import {
  clearHeldRenewal,
  holdRenewal,
  readLines,
  renewalDate,
  restoreHeldRenewal,
  scheduleRenewal,
  SubscriptionLines,
} from "./renewal.service";
import { retrieveSubscription, syncSubscriptionNow } from "./subscription-sync.service";
import { loadSubscriptionDto, requireCurrentSubscription } from "./subscription.service";

export interface PlanChangeInput {
  priceCode: BILLING_PRICE_CODE;
  acceptTerms: boolean;
  termsVersion: string;
  /** When the preview was made, so a stale one is refused. */
  prorationDate?: number | null;
}

export interface ChangePlanParams {
  tenantId: string;
  userId: string;
  input: PlanChangeInput;
}

interface Deps {
  stripe?: Stripe;
  now?: Date;
}

type SellablePrice = Awaited<ReturnType<typeof getSellablePrice>>;

const commitmentFrom = (start: Date, price: SellablePrice) =>
  price.minimumTermMonths ? addMonths(start, price.minimumTermMonths) : null;

// a new 12-month year from today; the unused part of the old one is credited
const upgradeDetails = ({ planItemId, addOns }: SubscriptionLines, priceId: string) => ({
  items: [
    { id: planItemId, price: priceId },
    // Stripe keeps lines we leave out, so only planned removals are sent
    ...addOns
      .filter(({ quantity, nextQuantity }) => nextQuantity !== quantity)
      .map(({ itemId, nextQuantity }) => ({ id: itemId, quantity: nextQuantity })),
  ],
  billing_cycle_anchor: { type: "now" as const },
  proration_behavior: "always_invoice" as const,
});

const resolveChange = async (tenantId: string, priceCode: BILLING_PRICE_CODE) => {
  const current = await requireCurrentSubscription(tenantId);
  if (current.status !== SUBSCRIPTION_STATUS.ACTIVE) {
    throw new ConflictException("Your plan has an unpaid invoice. Sort out the payment before changing plan.");
  }
  if (current.cancelAtPeriodEnd) {
    throw new ConflictException("Your plan is set to cancel. Keep it first, then change it.");
  }

  const target = await getSellablePrice(priceCode);
  if (target.tier === current.tier) throw new BadRequestException("You're already on this plan.");

  const kind = TIER_RANK[target.tier] > TIER_RANK[current.tier] ? PLAN_CHANGE_KIND.UPGRADE : PLAN_CHANGE_KIND.DOWNGRADE;
  return { current, target, kind };
};

export const previewPlanChange = async (
  tenantId: string,
  priceCode: BILLING_PRICE_CODE,
  { stripe = getStripe(), now = new Date() }: Deps = {}
): Promise<PlanChangePreviewDto> => {
  const { current, target, kind } = await resolveChange(tenantId, priceCode);
  const { termsVersion, termsUrl } = getCheckoutConfig();
  const subscription = await retrieveSubscription(stripe, current.stripeSubscriptionId);
  const lines = await readLines(subscription, current.heldRenewal);
  const base = {
    kind,
    from: { tier: current.tier, name: TIER_DISPLAY_NAMES[current.tier] },
    to: {
      tier: target.tier,
      name: TIER_DISPLAY_NAMES[target.tier],
      priceCode: target.priceCode,
      priceVersion: target.version,
    },
    addOns: toAddOnDtos(lines.addOns.map(({ priceCode, nextQuantity }) => ({ priceCode, quantity: nextQuantity }))),
    terms: { version: termsVersion, url: termsUrl },
  };

  if (kind === PLAN_CHANGE_KIND.DOWNGRADE) {
    const effectiveAt = renewalDate(current);
    return {
      ...base,
      effectiveAt: effectiveAt.toISOString(),
      renewsAt: effectiveAt.toISOString(),
      commitmentEndAt: commitmentFrom(effectiveAt, target)?.toISOString() ?? null,
      creditAmount: 0,
      netAmount: 0,
      taxAmount: 0,
      amountDue: 0,
      prorationDate: null,
    };
  }

  const prorationDate = unix(now);
  const preview = await stripe.invoices.createPreview({
    customer: current.stripeCustomerId,
    subscription: current.stripeSubscriptionId,
    subscription_details: upgradeDetails(lines, target.stripePriceId),
  });
  const credit = preview.lines.data.filter((line) => line.amount < 0).reduce((sum, line) => sum + line.amount, 0);

  return {
    ...base,
    effectiveAt: now.toISOString(),
    renewsAt: addMonths(now, periodMonths(target.interval)).toISOString(),
    commitmentEndAt: commitmentFrom(now, target)?.toISOString() ?? null,
    creditAmount: -credit,
    netAmount: preview.total_excluding_tax ?? preview.subtotal,
    taxAmount: invoiceTaxAmount(preview),
    amountDue: preview.amount_due,
    prorationDate,
  };
};

/** Upgrades apply now (once paid); downgrades are scheduled. Terms are accepted again either way. */
export const changePlan = async (
  { tenantId, userId, input }: ChangePlanParams,
  { stripe = getStripe(), now = new Date() }: Deps = {}
): Promise<PlanChangeResultDto> => {
  const termsVersion = assertTermsAccepted(input.acceptTerms, input.termsVersion);
  const { current, target, kind } = await resolveChange(tenantId, input.priceCode);
  const subscription = await retrieveSubscription(stripe, current.stripeSubscriptionId);
  const lines = await readLines(subscription, current.heldRenewal);

  let status: PlanChangeResultDto["status"];
  let effectiveAt: Date;
  let stripeScheduleId: string | null = null;

  if (kind === PLAN_CHANGE_KIND.UPGRADE) {
    assertPreviewFresh(input.prorationDate ?? unix(now), now);

    // an upgrade replaces anything planned for renewal, unless it's never paid
    await holdRenewal(current.stripeSubscriptionId, lines, renewalDate(current));
    const scheduleId = idOf(subscription.schedule);
    if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);

    const updated = await stripe.subscriptions
      .update(current.stripeSubscriptionId, {
        ...upgradeDetails(lines, target.stripePriceId),
        payment_behavior: "pending_if_incomplete",
      })
      .catch(async (error) => {
        await restoreHeldRenewal(stripe, current.stripeSubscriptionId);
        throw error;
      });
    if (!updated.pending_update) await clearHeldRenewal(current.stripeSubscriptionId);
    await syncSubscriptionNow(updated);
    status = updated.pending_update ? "awaiting_payment" : "applied";
    effectiveAt = now;
  } else {
    effectiveAt = renewalDate(current);
    stripeScheduleId = await scheduleRenewal(
      stripe,
      subscription,
      { ...lines, nextPlanPriceId: target.stripePriceId },
      effectiveAt
    );
    await clearHeldRenewal(current.stripeSubscriptionId);
    await syncSubscriptionNow(await retrieveSubscription(stripe, current.stripeSubscriptionId));
    status = "scheduled";
  }

  await BillingPlanChange.create({
    tenantId,
    userId,
    kind,
    fromTier: current.tier,
    fromPriceCode: current.priceCode,
    fromPriceVersion: current.priceVersion,
    toTier: target.tier,
    toPriceCode: target.priceCode,
    toPriceVersion: target.version,
    termsVersion,
    termsAcceptedAt: now,
    effectiveAt,
    stripeSubscriptionId: current.stripeSubscriptionId,
    stripeScheduleId,
  });

  return { kind, status, subscription: await loadSubscriptionDto(current._id) };
};

/** Drops a scheduled downgrade; the plan renews as it is. Planned add-on removals stay. */
export const cancelPendingChange = async (
  tenantId: string,
  { stripe = getStripe() }: Deps = {}
): Promise<SubscriptionDto> => {
  const current = await requireCurrentSubscription(tenantId);
  const subscription = await retrieveSubscription(stripe, current.stripeSubscriptionId);
  const lines = await readLines(subscription);
  await scheduleRenewal(stripe, subscription, { ...lines, nextPlanPriceId: lines.planPriceId }, renewalDate(current));

  await syncSubscriptionNow(await retrieveSubscription(stripe, current.stripeSubscriptionId));
  return loadSubscriptionDto(current._id);
};
