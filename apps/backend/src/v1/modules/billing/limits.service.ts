import { ClientSession, Types } from "mongoose";
import {
  ENTITLEMENT_ACCESS,
  Entitlements,
  JOBS_STATUS_ENUMS,
  PLAN_TIER,
  PlanLimitKey,
  PlanUsageDto,
} from "@rl/types";
import { BillingLimitGuard } from "../../../models/billing-limit-guard.model";
import { Job } from "../../../models/job.model";
import { TIER_DISPLAY_NAMES } from "./billing.config";
import { PlanLimitException } from "./billing.errors";
import { runInTransaction } from "./billing.utils";
import { getEntitlements } from "./entitlement.service";

type TenantId = string | Types.ObjectId;

interface LimitDefinition {
  /** Plural, as it reads in messages: "live vacancies". */
  label: string;
  /** What makes room without upgrading: "close a live vacancy". */
  freeUp: string;
  count: (tenantId: TenantId, session?: ClientSession) => Promise<number>;
  /** The cap that applies right now. Null = no cap. */
  limit: (entitlements: Entitlements) => number | null;
}

// add a limit here, then wrap its write in enforceLimit
const LIMITS: Partial<Record<PlanLimitKey, LimitDefinition>> = {
  liveJobs: {
    label: "live vacancies",
    freeUp: "close a live vacancy",
    count: (tenantId, session) =>
      Job.countDocuments({ tenantId, status: JOBS_STATUS_ENUMS.OPEN, "deleteMarker.status": false }).session(
        session ?? null
      ),
    // no plan means no live vacancies unless a Single pass is running
    limit: ({ tier, limits, singlePassEndsAt }) =>
      tier === PLAN_TIER.PAYG && !singlePassEndsAt ? 0 : limits.liveJobs,
  },
};

const ENFORCED_KEYS = Object.keys(LIMITS) as PlanLimitKey[];

const definitionOf = (key: PlanLimitKey) => {
  const definition = LIMITS[key];
  if (!definition) throw new Error(`No limit is defined for ${key}.`);
  return definition;
};

const limitMessage = (
  { label, freeUp }: LimitDefinition,
  { access, tier, subscribedTier, singlePassEndsAt }: Entitlements,
  limit: number,
  used: number
) => {
  if (access === ENTITLEMENT_ACCESS.BLOCKED && subscribedTier) {
    return `Your ${TIER_DISPLAY_NAMES[subscribedTier]} plan is paused because a payment failed. Update your payment method to add more ${label}.`;
  }
  if (tier === PLAN_TIER.PAYG && singlePassEndsAt) {
    return `Your Single pass allows ${limit} live vacancy at a time. Close your live vacancy or choose a plan first.`;
  }
  if (tier === PLAN_TIER.PAYG) {
    return `You need a plan or a Single pass to have ${label}. Buy one on the Upgrade Plan page.`;
  }
  return `Your ${TIER_DISPLAY_NAMES[tier]} plan allows ${limit} ${label} and you have ${used}. Upgrade your plan or ${freeUp} first.`;
};

/** Writes the tenant's guard first so checks on the same limit run one at a time. work can be retried, so db writes only. */
export const withLimitGuard = async <T>(
  tenantId: TenantId,
  key: PlanLimitKey,
  work: (session: ClientSession) => Promise<T>
): Promise<T> => {
  // created outside the transaction, where a first-time race is retried instead of failing
  await BillingLimitGuard.updateOne({ tenantId, key }, { $setOnInsert: { version: 0 } }, { upsert: true });

  return runInTransaction(async (session) => {
    await BillingLimitGuard.updateOne({ tenantId, key }, { $inc: { version: 1 } }, { session });
    return work(session);
  });
};

/** Runs work only if adding more units keeps the tenant within the limit. */
export const enforceLimit = async <T>(
  tenantId: TenantId,
  key: PlanLimitKey,
  work: (session: ClientSession) => Promise<T>,
  { adding = 1, now = new Date() }: { adding?: number; now?: Date } = {}
): Promise<T> => {
  const definition = definitionOf(key);
  const entitlements = await getEntitlements(tenantId, now);
  const limit = definition.limit(entitlements);

  return withLimitGuard(tenantId, key, async (session) => {
    if (limit !== null) {
      const used = await definition.count(tenantId, session);
      if (used + adding > limit) {
        throw new PlanLimitException(limitMessage(definition, entitlements, limit, used), {
          key,
          tier: entitlements.tier,
          used,
          limit,
        });
      }
    }
    return work(session);
  });
};

/** Current use against every enforced limit, for the frontend's counters. */
export const getUsage = async (tenantId: TenantId, { now = new Date() }: { now?: Date } = {}): Promise<PlanUsageDto> => {
  const entitlements = await getEntitlements(tenantId, now);
  const entries = await Promise.all(
    ENFORCED_KEYS.map(async (key) => {
      const definition = definitionOf(key);
      return [key, { used: await definition.count(tenantId), limit: definition.limit(entitlements) }] as const;
    })
  );
  return Object.fromEntries(entries);
};
