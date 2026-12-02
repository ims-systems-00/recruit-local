import Stripe from "stripe";
import moment from "moment";
import { ClientSession } from "mongoose";
import { SUBSCRIPTION_STATUS } from "@rl/types";
import { logger } from "../../../common/helper/logger";
import { withTransaction } from "../../../common/helper/database-transaction";
import { BillingAccount } from "../../../models/billing-account.model";
import { BillingSubscription } from "../../../models/billing-subscription.model";
import { CataloguePrice } from "../../../models/catalogue-price.model";
import { LIVE_SUBSCRIPTION_STATUSES } from "./billing.config";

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

export const fromUnix = (seconds?: number | null) => (seconds ? new Date(seconds * 1000) : null);
export const idOf = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : value?.id;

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

/** A scheduled downgrade: the last schedule phase that moves to a different price. */
const pendingChangeFrom = async (schedule: Stripe.SubscriptionSchedule, currentPriceId?: string) => {
  const next = [...schedule.phases].reverse().find((phase) => idOf(phase.items[0]?.price) !== currentPriceId);
  if (!next) return null;

  const price = await CataloguePrice.findOne({ stripePriceId: idOf(next.items[0].price) }).lean();
  if (!price?.tier) return null;

  return {
    tier: price.tier,
    priceCode: price.priceCode,
    priceVersion: price.version,
    effectiveAt: fromUnix(next.start_date)!,
    stripeScheduleId: schedule.id,
  };
};

// null schedule = nothing pending; an unexpanded id tells us nothing, so leave pendingChange alone
const pendingChangeFields = async (subscription: Stripe.Subscription, currentPriceId?: string) => {
  if (subscription.schedule === null) return { pendingChange: null };
  if (subscription.schedule && typeof subscription.schedule === "object") {
    return { pendingChange: await pendingChangeFrom(subscription.schedule, currentPriceId) };
  }
  return {};
};

/**
 * Everything needed to write a Stripe subscription locally, read outside the transaction.
 * Returns null for subscriptions that aren't ours (no tenant).
 */
export const prepareSubscriptionSync = async (subscription: Stripe.Subscription, syncedAt: Date) => {
  const tenantId = await resolveTenantId(subscription.metadata, idOf(subscription.customer));
  if (!tenantId) {
    logger.warn(`Stripe subscription ${subscription.id} has no RecruitLocal tenant; ignored.`);
    return null;
  }

  const item = subscription.items.data[0];
  const stripePriceId = idOf(item?.price);
  const price = await CataloguePrice.findOne({ stripePriceId }).lean();
  if (!item || !price?.tier) {
    // throwing makes Stripe retry, which gives time to run stripe:sync
    throw new Error(
      `Stripe subscription ${subscription.id} uses price ${stripePriceId}, which isn't in the catalogue.`
    );
  }

  const status = mapSubscriptionStatus(subscription.status);
  const currentPeriodStart = fromUnix(item.current_period_start);
  const currentPeriodEnd = fromUnix(item.current_period_end);
  const cancelAt = fromUnix(subscription.cancel_at) ?? (subscription.cancel_at_period_end ? currentPeriodEnd : null);
  const commitmentEndAt =
    price.minimumTermMonths && currentPeriodStart
      ? moment.utc(currentPeriodStart).add(price.minimumTermMonths, "months").toDate()
      : null;

  const fields = {
    tenantId,
    tier: price.tier,
    productCode: price.productCode,
    priceCode: price.priceCode,
    priceVersion: price.version,
    cataloguePriceId: price._id,
    interval: price.interval,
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
    ...(await pendingChangeFields(subscription, stripePriceId)),
    // paid again, so any grace period is over
    ...(status === SUBSCRIPTION_STATUS.ACTIVE ? { pastDueAt: null, graceEndsAt: null } : {}),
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
  if (apply) await withTransaction(apply);
};
