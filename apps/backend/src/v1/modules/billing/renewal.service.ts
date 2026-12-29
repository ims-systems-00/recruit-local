import Stripe from "stripe";
import { SUBSCRIPTION_STATUS } from "@rl/types";
import {
  BillingSubscription,
  IBillingSubscriptionInput,
  IHeldRenewal,
} from "../../../models/billing-subscription.model";
import { fromUnix, idOf, unix } from "./billing.utils";
import { taxRateIdFor } from "./checkout.service";
import {
  mapSubscriptionStatus,
  quantityAtRenewal,
  readSubscriptionItems,
  retrieveSubscription,
  upcomingPhase,
} from "./subscription-sync.service";

/** Planned changes wait for renewal, and never land before the commitment ends. */
export const renewalDate = ({ currentPeriodEnd, commitmentEndAt }: IBillingSubscriptionInput) =>
  commitmentEndAt && currentPeriodEnd && commitmentEndAt > currentPeriodEnd ? commitmentEndAt : currentPeriodEnd!;

/** The subscription's lines now and what each becomes at renewal. Pass the held renewal while an upgrade is unpaid. */
export const readLines = async (subscription: Stripe.Subscription, held?: IHeldRenewal | null) => {
  const { plan, addOns } = await readSubscriptionItems(subscription);
  const planPriceId = idOf(plan.item.price)!;
  const addOnLines = addOns.map(({ item, price }) => ({
    itemId: item.id,
    priceId: idOf(item.price)!,
    priceCode: price.priceCode,
    priceVersion: price.version,
    quantity: item.quantity ?? 1,
    nextQuantity: quantityAtRenewal(subscription, item),
  }));

  const phase = upcomingPhase(subscription);
  if (phase) {
    const addOnPriceIds = addOnLines.map(({ priceId }) => priceId);
    const nextPlan = phase.items.map((item) => idOf(item.price)!).find((priceId) => !addOnPriceIds.includes(priceId));
    return { planItemId: plan.item.id, planPriceId, nextPlanPriceId: nextPlan ?? planPriceId, addOns: addOnLines };
  }

  const periodStart = fromUnix(plan.item.current_period_start)!;
  if (!held || held.fromPriceId !== planPriceId || held.effectiveAt <= periodStart) {
    return { planItemId: plan.item.id, planPriceId, nextPlanPriceId: planPriceId, addOns: addOnLines };
  }
  return {
    planItemId: plan.item.id,
    planPriceId,
    nextPlanPriceId: held.planPriceId,
    addOns: addOnLines.map((line) => ({
      ...line,
      nextQuantity: held.addOns.find(({ priceId }) => priceId === line.priceId)?.quantity ?? line.quantity,
    })),
  };
};

export type SubscriptionLines = Awaited<ReturnType<typeof readLines>>;

const changesAtRenewal = ({ planPriceId, nextPlanPriceId, addOns }: SubscriptionLines) =>
  nextPlanPriceId !== planPriceId || addOns.some(({ quantity, nextQuantity }) => nextQuantity !== quantity);

/** Makes Stripe renew with the lines' next plan and quantities. Returns the schedule id, or null if nothing changes. */
export const scheduleRenewal = async (
  stripe: Stripe,
  subscription: Stripe.Subscription,
  lines: SubscriptionLines,
  effectiveAt: Date
) => {
  const current = subscription.schedule && typeof subscription.schedule === "object" ? subscription.schedule : null;
  const reusable = current && upcomingPhase(subscription) ? current : null;
  if (!changesAtRenewal(lines)) {
    if (current) await stripe.subscriptionSchedules.release(current.id);
    return null;
  }

  // one whose changes already happened can't be planned on again
  if (current && !reusable) await stripe.subscriptionSchedules.release(current.id);
  const schedule = reusable ?? (await stripe.subscriptionSchedules.create({ from_subscription: subscription.id }));

  const taxRateId = await taxRateIdFor(stripe);
  const tax = taxRateId ? {} : { automatic_tax: { enabled: true } };
  const taxRates = taxRateId ? { tax_rates: [taxRateId] } : {};
  // a phase replaces every line, so add-ons left out here would be removed
  const phaseItems = (planPriceId: string, addOns: Array<{ price: string; quantity: number }>) =>
    [{ price: planPriceId, quantity: 1 }, ...addOns.filter(({ quantity }) => quantity > 0)].map((item) => ({
      ...item,
      ...taxRates,
    }));

  await stripe.subscriptionSchedules.update(schedule.id, {
    end_behavior: "release",
    phases: [
      {
        items: phaseItems(
          lines.planPriceId,
          lines.addOns.map(({ priceId, quantity }) => ({ price: priceId, quantity }))
        ),
        start_date: schedule.phases[0].start_date,
        end_date: unix(effectiveAt),
        ...tax,
      },
      {
        items: phaseItems(
          lines.nextPlanPriceId,
          lines.addOns.map(({ priceId, nextQuantity }) => ({ price: priceId, quantity: nextQuantity }))
        ),
        duration: { interval: "year", interval_count: 1 },
        proration_behavior: "none",
        ...tax,
      },
    ],
  });
  return schedule.id;
};

const saveHeldRenewal = (stripeSubscriptionId: string, heldRenewal: IHeldRenewal | null) =>
  BillingSubscription.updateOne({ stripeSubscriptionId }, { $set: { heldRenewal } }, { runValidators: true });

/** Remembers the planned renewal, because an upgrade drops it before we know it's paid. */
export const holdRenewal = (stripeSubscriptionId: string, lines: SubscriptionLines, effectiveAt: Date) =>
  saveHeldRenewal(
    stripeSubscriptionId,
    changesAtRenewal(lines)
      ? {
          fromPriceId: lines.planPriceId,
          planPriceId: lines.nextPlanPriceId,
          addOns: lines.addOns.map(({ priceId, nextQuantity }) => ({ priceId, quantity: nextQuantity })),
          effectiveAt,
        }
      : null
  );

export const clearHeldRenewal = (stripeSubscriptionId: string) => saveHeldRenewal(stripeSubscriptionId, null);

/** Plans the held renewal again once its upgrade fell through. Safe to repeat. */
export const restoreHeldRenewal = async (stripe: Stripe, stripeSubscriptionId: string) => {
  const local = await BillingSubscription.findOne({ stripeSubscriptionId }, { heldRenewal: 1 }).lean();
  if (!local?.heldRenewal) return;

  const subscription = await retrieveSubscription(stripe, stripeSubscriptionId);
  if (subscription.pending_update) return;

  const ending =
    subscription.cancel_at_period_end ||
    subscription.cancel_at ||
    ![SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.PAST_DUE].includes(mapSubscriptionStatus(subscription.status));
  if (!ending && !upcomingPhase(subscription)) {
    const lines = await readLines(subscription, local.heldRenewal);
    await scheduleRenewal(stripe, subscription, lines, local.heldRenewal.effectiveAt);
  }
  await clearHeldRenewal(stripeSubscriptionId);
};
