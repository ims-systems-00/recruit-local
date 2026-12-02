import { Types } from "mongoose";
import { ENTITLEMENT_ACCESS, Entitlements, PLAN_TIER, SUBSCRIPTION_STATUS } from "@rl/types";
import { BillingSubscription, IBillingSubscriptionDoc } from "../../../models/billing-subscription.model";
import { PLAN_LIMITS } from "./billing.config";
import { liveFeatureKeys } from "./billing.features";

export const subscriptionAccess = (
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

/** Read-only plan limits for a tenant. Nothing enforces these yet. */
export const getEntitlements = async (
  tenantId: string | Types.ObjectId,
  now = new Date()
): Promise<Entitlements> => {
  const subscription = await BillingSubscription.findOne({
    tenantId,
    status: { $in: [SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.PAST_DUE] },
  })
    .sort({ currentPeriodEnd: -1 })
    .lean();

  const access = subscriptionAccess(subscription, now);
  const paying = access === ENTITLEMENT_ACCESS.ACTIVE || access === ENTITLEMENT_ACCESS.GRACE;
  const tier = paying ? subscription!.tier : PLAN_TIER.PAYG;

  return {
    tier,
    subscribedTier: subscription?.tier ?? null,
    access,
    graceEndsAt: subscription?.graceEndsAt?.toISOString() ?? null,
    limits: PLAN_LIMITS[tier],
    features: await liveFeatureKeys(tier),
  };
};
