import Stripe from "stripe";
import { ClientSession } from "mongoose";
import { BILLING_PRICE_CODE, SUBSCRIPTION_STATUS } from "@rl/types";
import { logger } from "../../../common/helper/logger";
import { BillingAccount } from "../../../models/billing-account.model";
import { BillingSubscription } from "../../../models/billing-subscription.model";
import { CataloguePrice } from "../../../models/catalogue-price.model";
import { LIVE_SUBSCRIPTION_STATUSES, PLAN_ADDONS } from "./billing.config";
import { addMonths, fromUnix, idOf, runInTransaction } from "./billing.utils";

const STATUS_MAP: Record<string, SUBSCRIPTION_STATUS> = {
  active: SUBSCRIPTION_STATUS.ACTIVE,
  trialing: SUBSCRIPTION_STATUS.ACTIVE,
  incomplete: SUBSCRIPTION_STATUS.INCOMPLETE,
  past_due: SUBSCRIPTION_STATUS.PAST_DUE,
  unpaid: SUBSCRIPTION_STATUS.PAST_DUE,
  // pausing is switched off in the portal; if it happens anyway, no access
  paused: SUBSCRIPTION_STATUS.PAST_DUE,
  canceled: SUBSCRIPTION_STATUS.CANCELED,
  incomplete_expired: SUBSCRIPTION_STATUS.EXPIRED,
};

export const mapSubscriptionStatus = (status: string) => STATUS_MAP[status] ?? SUBSCRIPTION_STATUS.INCOMPLETE;

/** Tenant from our metadata, or from the Stripe customer when metadata is missing. */
export const resolveTenantId = async (metadata: Stripe.Metadata | null | undefined, customerId?: string) => {
  if (metadata?.tenantId) return metadata.tenantId;
  if (!customerId) return null;
  const account = await BillingAccount.findOne({ stripeCustomerId: customerId }).lean();
  return account ? String(account.tenantId) : null;
};

/** Always with the schedule expanded, so the sync can see a scheduled downgrade. */
export const retrieveSubscription = (stripe: Stripe, id: string) =>
  stripe.subscriptions.retrieve(id, { expand: ["schedule"] });

const isPlanAddOn = (priceCode: BILLING_PRICE_CODE) => PLAN_ADDONS.some((addOn) => addOn.priceCode === priceCode);

/** Splits a subscription's lines into its plan and its add-ons. Stripe doesn't promise their order. */
export const readSubscriptionItems = async (subscription: Stripe.Subscription) => {
  const items = subscription.items.data;
  const prices = await CataloguePrice.find({ stripePriceId: { $in: items.map((item) => idOf(item.price)) } }).lean();
  const lines = items.map((item) => {
    const price = prices.find(({ stripePriceId }) => stripePriceId === idOf(item.price));
    if (!price || (!price.tier && !isPlanAddOn(price.priceCode))) {
      // throwing makes Stripe retry, which gives time to run stripe:sync
      throw new Error(
        `Stripe subscription ${subscription.id} uses price ${idOf(item.price)}, which isn't in the catalogue.`
      );
    }
    return { item, price };
  });

  const plan = lines.find(({ price }) => price.tier);
  if (!plan) throw new Error(`Stripe subscription ${subscription.id} has no plan on it.`);
  return {
    plan: { item: plan.item, price: plan.price, tier: plan.price.tier! },
    addOns: lines.filter(({ price }) => !price.tier),
  };
};

type SubscriptionItems = Awaited<ReturnType<typeof readSubscriptionItems>>;

/** The schedule phase that starts at the next renewal. Null once it has started, though Stripe keeps the schedule. */
export const upcomingPhase = ({ schedule, items }: Stripe.Subscription) => {
  if (!schedule || typeof schedule !== "object") return null;
  const periodStart = items.data[0].current_period_start;
  return schedule.phases.find((phase) => phase.start_date > periodStart) ?? null;
};

/** How many of an add-on are left at renewal. Expects the schedule expanded, where removals are planned. */
export const quantityAtRenewal = (subscription: Stripe.Subscription, item: Stripe.SubscriptionItem) => {
  const next = upcomingPhase(subscription);
  if (!next) return item.quantity ?? 1;

  const planned = next.items.find(({ price }) => idOf(price) === idOf(item.price));
  return planned ? (planned.quantity ?? 1) : 0;
};

const toAddOnFields = (addOns: SubscriptionItems["addOns"], quantityOf: (item: Stripe.SubscriptionItem) => number) =>
  addOns
    .map(({ item, price }) => ({
      priceCode: price.priceCode,
      priceVersion: price.version,
      quantity: quantityOf(item),
    }))
    .filter(({ quantity }) => quantity > 0);

/** What the schedule changes at renewal: a lower plan, fewer add-ons, or both. */
const pendingFields = async (subscription: Stripe.Subscription, { plan, addOns }: SubscriptionItems) => {
  const { schedule } = subscription;
  // an unexpanded id tells us nothing, so leave what we have
  if (schedule === undefined || typeof schedule === "string") return {};

  const phase = upcomingPhase(subscription);
  if (!schedule || !phase) return { pendingChange: null, pendingAddOns: null };

  const effectiveAt = fromUnix(phase.start_date)!;
  const nextPlan = await CataloguePrice.findOne({
    stripePriceId: { $in: phase.items.map((item) => idOf(item.price)) },
    tier: { $ne: null },
  }).lean();
  const addOnsChange = addOns.some(({ item }) => quantityAtRenewal(subscription, item) !== (item.quantity ?? 1));

  return {
    pendingChange:
      nextPlan && nextPlan.stripePriceId !== idOf(plan.item.price)
        ? {
            tier: nextPlan.tier!,
            priceCode: nextPlan.priceCode,
            priceVersion: nextPlan.version,
            effectiveAt,
            stripeScheduleId: schedule.id,
          }
        : null,
    pendingAddOns: addOnsChange
      ? { effectiveAt, addOns: toAddOnFields(addOns, (item) => quantityAtRenewal(subscription, item)) }
      : null,
  };
};

/** Reads what's needed outside the transaction; null for subscriptions that aren't ours. */
export const prepareSubscriptionSync = async (subscription: Stripe.Subscription, syncedAt: Date) => {
  const tenantId = await resolveTenantId(subscription.metadata, idOf(subscription.customer));
  if (!tenantId) {
    logger.warn(`Stripe subscription ${subscription.id} has no RecruitLocal tenant; ignored.`);
    return null;
  }

  const lines = await readSubscriptionItems(subscription);
  const { plan, addOns } = lines;
  const { item, price } = plan;
  const stripePriceId = idOf(item.price);

  const status = mapSubscriptionStatus(subscription.status);
  const currentPeriodStart = fromUnix(item.current_period_start);
  const currentPeriodEnd = fromUnix(item.current_period_end);
  const cancelAt = fromUnix(subscription.cancel_at) ?? (subscription.cancel_at_period_end ? currentPeriodEnd : null);
  const commitmentEndAt =
    price.minimumTermMonths && currentPeriodStart ? addMonths(currentPeriodStart, price.minimumTermMonths) : null;

  const fields = {
    tenantId,
    tier: plan.tier,
    productCode: price.productCode,
    priceCode: price.priceCode,
    priceVersion: price.version,
    cataloguePriceId: price._id,
    interval: price.interval,
    addOns: toAddOnFields(addOns, ({ quantity }) => quantity ?? 1),
    status,
    currentPeriodStart,
    currentPeriodEnd,
    commitmentEndAt,
    cancelAtPeriodEnd: Boolean(cancelAt),
    cancelAt,
    canceledAt: fromUnix(subscription.canceled_at),
    endedAt: fromUnix(subscription.ended_at),
    stripeSubscriptionId: subscription.id,
    stripeCustomerId: idOf(subscription.customer)!,
    stripePriceId,
    stripeSyncedAt: syncedAt,
    ...(await pendingFields(subscription, lines)),
    // paid again, so any grace period is over
    ...(status === SUBSCRIPTION_STATUS.ACTIVE
      ? { pastDueAt: null, graceEndsAt: null, graceRemindersSent: [], gracePausedNotifiedAt: null }
      : {}),
  };

  return async (session: ClientSession) => {
    const existing = await BillingSubscription.findOne({ stripeSubscriptionId: subscription.id }).session(session);
    if (existing?.stripeSyncedAt && existing.stripeSyncedAt > syncedAt) return;

    if (!existing && LIVE_SUBSCRIPTION_STATUSES.includes(status)) {
      const other = await BillingSubscription.findOne({
        tenantId,
        stripeSubscriptionId: { $ne: subscription.id },
        status: { $in: LIVE_SUBSCRIPTION_STATUSES },
      }).session(session);
      if (other) {
        logger.error(
          `Tenant ${tenantId} now has two live subscriptions (${other.stripeSubscriptionId}, ${subscription.id}). ` +
            "Cancel and refund the duplicate in Stripe."
        );
      }
    }

    await BillingSubscription.updateOne(
      { stripeSubscriptionId: subscription.id },
      { $set: fields },
      { upsert: true, session, runValidators: true }
    );
  };
};

/** Writes a subscription Stripe just returned to us, so API responses don't wait for the webhook. */
export const syncSubscriptionNow = async (subscription: Stripe.Subscription, syncedAt = new Date()) => {
  const apply = await prepareSubscriptionSync(subscription, syncedAt);
  if (apply) await runInTransaction(apply);
};
