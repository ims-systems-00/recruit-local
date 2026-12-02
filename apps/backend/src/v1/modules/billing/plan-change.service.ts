import Stripe from "stripe";
import moment from "moment";
import {
  BILLING_INTERVAL,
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
import { IBillingSubscriptionInput } from "../../../models/billing-subscription.model";
import { getCheckoutConfig, TIER_DISPLAY_NAMES, TIER_RANK } from "./billing.config";
import { invoiceTaxAmount } from "./billing.dto";
import { assertTermsAccepted, getSellablePrice, taxRateIdFor } from "./checkout.service";
import { idOf, retrieveSubscription, syncSubscriptionNow } from "./subscription-sync.service";
import { loadSubscriptionDto, requireCurrentSubscription, unix } from "./subscription.service";

export interface PlanChangeInput {
  priceCode: BILLING_PRICE_CODE;
  acceptTerms: boolean;
  termsVersion: string;
  /** From the preview, so the charge matches what the employer saw. */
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

// an older preview has to be redone, so the charge still matches what was shown
const PREVIEW_VALID_SECONDS = 60 * 60;

const addMonths = (date: Date, months: number) => moment.utc(date).add(months, "months").toDate();

type SellablePrice = Awaited<ReturnType<typeof getSellablePrice>>;

const periodMonths = (price: SellablePrice) => (price.interval === BILLING_INTERVAL.YEAR ? 12 : 0);

const commitmentFrom = (start: Date, price: SellablePrice) =>
  price.minimumTermMonths ? addMonths(start, price.minimumTermMonths) : null;

/** A downgrade waits for renewal, and never lands before the commitment ends. */
const downgradeDate = ({ currentPeriodEnd, commitmentEndAt }: IBillingSubscriptionInput) =>
  commitmentEndAt && currentPeriodEnd && commitmentEndAt > currentPeriodEnd ? commitmentEndAt : currentPeriodEnd!;

// a new 12-month year from today; the unused part of the old plan is credited
const upgradeDetails = (itemId: string, priceId: string, prorationDate: number) => ({
  items: [{ id: itemId, price: priceId }],
  billing_cycle_anchor: { type: "now" as const },
  proration_behavior: "always_invoice" as const,
  proration_date: prorationDate,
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
  const base = {
    kind,
    from: { tier: current.tier, name: TIER_DISPLAY_NAMES[current.tier] },
    to: {
      tier: target.tier,
      name: TIER_DISPLAY_NAMES[target.tier],
      priceCode: target.priceCode,
      priceVersion: target.version,
    },
    terms: { version: termsVersion, url: termsUrl },
  };

  if (kind === PLAN_CHANGE_KIND.DOWNGRADE) {
    const effectiveAt = downgradeDate(current);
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

  const subscription = await stripe.subscriptions.retrieve(current.stripeSubscriptionId);
  const prorationDate = unix(now);
  const preview = await stripe.invoices.createPreview({
    customer: current.stripeCustomerId,
    subscription: current.stripeSubscriptionId,
    subscription_details: upgradeDetails(subscription.items.data[0].id, target.stripePriceId, prorationDate),
  });
  const credit = preview.lines.data.filter((line) => line.amount < 0).reduce((sum, line) => sum + line.amount, 0);

  return {
    ...base,
    effectiveAt: now.toISOString(),
    renewsAt: addMonths(now, periodMonths(target)).toISOString(),
    commitmentEndAt: commitmentFrom(now, target)?.toISOString() ?? null,
    creditAmount: -credit,
    netAmount: preview.total_excluding_tax ?? preview.subtotal,
    taxAmount: invoiceTaxAmount(preview),
    amountDue: preview.amount_due,
    prorationDate,
  };
};

const scheduleDowngrade = async (
  stripe: Stripe,
  subscription: Stripe.Subscription,
  target: SellablePrice,
  effectiveAt: Date
) => {
  const existing = typeof subscription.schedule === "object" ? subscription.schedule : null;
  const schedule = existing ?? (await stripe.subscriptionSchedules.create({ from_subscription: subscription.id }));

  const taxRateId = await taxRateIdFor(stripe);
  const tax = taxRateId ? {} : { automatic_tax: { enabled: true } };
  const taxRates = taxRateId ? { tax_rates: [taxRateId] } : {};

  await stripe.subscriptionSchedules.update(schedule.id, {
    end_behavior: "release",
    phases: [
      {
        items: [{ price: idOf(subscription.items.data[0].price)!, quantity: 1, ...taxRates }],
        start_date: schedule.phases[0].start_date,
        end_date: unix(effectiveAt),
        ...tax,
      },
      {
        items: [{ price: target.stripePriceId, quantity: 1, ...taxRates }],
        duration: { interval: "year", interval_count: 1 },
        proration_behavior: "none",
        ...tax,
      },
    ],
  });
  return schedule.id;
};

/** Upgrades apply now (once paid); downgrades are scheduled. Terms are accepted again either way. */
export const changePlan = async (
  { tenantId, userId, input }: ChangePlanParams,
  { stripe = getStripe(), now = new Date() }: Deps = {}
): Promise<PlanChangeResultDto> => {
  const termsVersion = assertTermsAccepted(input.acceptTerms, input.termsVersion);
  const { current, target, kind } = await resolveChange(tenantId, input.priceCode);
  const subscription = await retrieveSubscription(stripe, current.stripeSubscriptionId);

  let status: PlanChangeResultDto["status"];
  let effectiveAt: Date;
  let stripeScheduleId: string | null = null;

  if (kind === PLAN_CHANGE_KIND.UPGRADE) {
    const prorationDate = input.prorationDate ?? unix(now);
    if (unix(now) - prorationDate > PREVIEW_VALID_SECONDS || prorationDate > unix(now) + 60) {
      throw new ConflictException("The price preview has expired. Preview the change again.");
    }

    // an upgrade replaces any scheduled downgrade
    const scheduleId = idOf(subscription.schedule);
    if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);

    const updated = await stripe.subscriptions.update(current.stripeSubscriptionId, {
      ...upgradeDetails(subscription.items.data[0].id, target.stripePriceId, prorationDate),
      payment_behavior: "pending_if_incomplete",
    });
    await syncSubscriptionNow(updated);
    status = updated.pending_update ? "awaiting_payment" : "applied";
    effectiveAt = now;
  } else {
    effectiveAt = downgradeDate(current);
    stripeScheduleId = await scheduleDowngrade(stripe, subscription, target, effectiveAt);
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

/** Drops a scheduled downgrade; the plan renews as it is. */
export const cancelPendingChange = async (
  tenantId: string,
  { stripe = getStripe() }: Deps = {}
): Promise<SubscriptionDto> => {
  const current = await requireCurrentSubscription(tenantId);
  const subscription = await retrieveSubscription(stripe, current.stripeSubscriptionId);
  const scheduleId = idOf(subscription.schedule);
  if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);

  await syncSubscriptionNow(await retrieveSubscription(stripe, current.stripeSubscriptionId));
  return loadSubscriptionDto(current._id);
};
