import { Types } from "mongoose";
import { ENTITLEMENT_ACCESS, Entitlements, PLAN_TIER, PlanLimits, SUBSCRIPTION_STATUS } from "@rl/types";
import {
  BillingSubscription,
  IBillingSubscriptionDoc,
  ISubscriptionAddOn,
} from "../../../models/billing-subscription.model";
import { PLAN_ADDONS, PLAN_LIMITS } from "./billing.config";
import { monthlyPeriodEnd, monthlyPeriodStart } from "./billing.utils";
import { liveFeatureKeys } from "./feature.service";
import { getPassEndsAt } from "./single-pass.service";

const subscriptionAccess = (
  subscription: Pick<IBillingSubscriptionDoc, "status" | "graceEndsAt"> | null,
  now = new Date()
): ENTITLEMENT_ACCESS => {
  if (!subscription) return ENTITLEMENT_ACCESS.PAYG;
  if (subscription.status === SUBSCRIPTION_STATUS.ACTIVE) return ENTITLEMENT_ACCESS.ACTIVE;
  if (subscription.status === SUBSCRIPTION_STATUS.PAST_DUE) {
    return subscription.graceEndsAt && subscription.graceEndsAt > now
      ? ENTITLEMENT_ACCESS.GRACE
      : ENTITLEMENT_ACCESS.BLOCKED;
  }
  return ENTITLEMENT_ACCESS.PAYG;
};

const currentAccess = async (tenantId: string | Types.ObjectId, now: Date) => {
  const subscription = await BillingSubscription.findOne({
    tenantId,
    status: { $in: [SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.PAST_DUE] },
  })
    .sort({ currentPeriodEnd: -1 })
    .lean();
  return { subscription, access: subscriptionAccess(subscription, now) };
};

const limitsWithAddOns = (tier: PLAN_TIER, addOns: ISubscriptionAddOn[] = []): PlanLimits => {
  const limits = { ...PLAN_LIMITS[tier] };
  for (const { priceCode, quantity } of addOns) {
    const limitKey = PLAN_ADDONS.find((addOn) => addOn.priceCode === priceCode)?.limitKey;
    const limit = limitKey ? limits[limitKey] : null;
    // null has no cap to raise
    if (limitKey && limit !== null) limits[limitKey] = limit + quantity;
  }
  return limits;
};

/** True while the tenant's plan is paid up or inside its grace period. */
export const hasPaidAccess = async (tenantId: string | Types.ObjectId, now = new Date()) => {
  const { access } = await currentAccess(tenantId, now);
  return access === ENTITLEMENT_ACCESS.ACTIVE || access === ENTITLEMENT_ACCESS.GRACE;
};

/** False only once a failed payment's grace period is over. Not wired into job posting yet. */
export const canCreateAdverts = async (tenantId: string | Types.ObjectId, now = new Date()) => {
  const { access } = await currentAccess(tenantId, now);
  return access !== ENTITLEMENT_ACCESS.BLOCKED;
};

/** Read-only plan limits for a tenant. Nothing enforces these yet. */
export const getEntitlements = async (tenantId: string | Types.ObjectId, now = new Date()): Promise<Entitlements> => {
  const [{ subscription, access }, passEndsAt] = await Promise.all([
    currentAccess(tenantId, now),
    getPassEndsAt(tenantId),
  ]);
  const paying = access === ENTITLEMENT_ACCESS.ACTIVE || access === ENTITLEMENT_ACCESS.GRACE;
  const tier = paying ? subscription!.tier : PLAN_TIER.PAYG;
  const singlePassEndsAt = !paying && passEndsAt && passEndsAt > now ? passEndsAt.toISOString() : null;
  // createdAt only covers a plan that hasn't synced its period yet
  const periodAnchor = paying ? (subscription!.currentPeriodStart ?? subscription!.createdAt) : null;

  return {
    tier,
    subscribedTier: subscription?.tier ?? null,
    access,
    graceEndsAt: subscription?.graceEndsAt?.toISOString() ?? null,
    singlePassEndsAt,
    usagePeriodStart: periodAnchor ? monthlyPeriodStart(periodAnchor, now).toISOString() : null,
    usagePeriodEnd: periodAnchor ? monthlyPeriodEnd(periodAnchor, now).toISOString() : null,
    limits: limitsWithAddOns(tier, paying ? subscription!.addOns : []),
    features: await liveFeatureKeys(tier),
  };
};
