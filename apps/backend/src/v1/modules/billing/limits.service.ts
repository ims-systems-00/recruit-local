import { ClientSession, Types } from "mongoose";
import {
  ENTITLEMENT_ACCESS,
  Entitlements,
  JOBS_STATUS_ENUMS,
  PLAN_TIER,
  PlanLimitKey,
  PlanLimitUsage,
  PlanUsageDto,
} from "@rl/types";
import { BillingLimitGuard } from "../../../models/billing-limit-guard.model";
import { BillingUsage } from "../../../models/billing-usage.model";
import { Job } from "../../../models/job.model";
import { PLAN_LIMITS, TIER_DISPLAY_NAMES } from "./billing.config";
import { PlanLimitException } from "./billing.errors";
import { runInTransaction } from "./billing.utils";
import { getEntitlements } from "./entitlement.service";
import { packBalance } from "./assessment-pack.service";

type TenantId = string | Types.ObjectId;

interface LimitDefinition {
  /** Plural, as it reads in messages: "live vacancies". */
  label: string;
  /** What to do on a paid plan that's full. */
  makeRoom: string;
  count: (tenantId: TenantId, entitlements: Entitlements, session?: ClientSession) => Promise<number>;
  /** The cap that applies right now. Null = no cap. */
  limit: (entitlements: Entitlements) => number | null;
  /** What to say when there's no paid plan. */
  noPlanMessage: (entitlements: Entitlements, limit: number) => string;
  /** Bought units on top of the cap, used once it's reached. */
  extra?: (tenantId: TenantId, now: Date) => Promise<{ remaining: number; total: number }>;
}

// add a limit here, then wrap its write in enforceLimit
const LIMITS: Partial<Record<PlanLimitKey, LimitDefinition>> = {
  liveJobs: {
    label: "live vacancies",
    makeRoom: "Upgrade your plan, buy an extra slot or close a live vacancy first.",
    count: (tenantId, _entitlements, session) =>
      Job.countDocuments({ tenantId, status: JOBS_STATUS_ENUMS.OPEN, "deleteMarker.status": false }).session(
        session ?? null
      ),
    // no plan means no live vacancies unless a Single pass is running
    limit: ({ tier, limits, singlePassEndsAt }) =>
      tier === PLAN_TIER.PAYG && !singlePassEndsAt ? 0 : limits.liveJobs,
    noPlanMessage: ({ singlePassEndsAt }, limit) =>
      singlePassEndsAt
        ? `Your Single pass allows ${limit} live vacancy at a time. Close your live vacancy or choose a plan first.`
        : "You need a plan or a Single pass to have live vacancies. Buy one on the Upgrade Plan page.",
  },
  aiAssessmentsPerMonth: {
    label: "AI assessments this month",
    makeRoom: "Upgrade your plan or buy extra assessments first.",
    // no paid plan means no period and nothing to count
    count: async (tenantId, { usagePeriodStart }, session) => {
      if (!usagePeriodStart) return 0;
      return BillingUsage.countDocuments({
        tenantId,
        key: "aiAssessmentsPerMonth",
        usedAt: { $gte: new Date(usagePeriodStart) },
        packId: null,
      })
        .session(session ?? null)
        .exec();
    },
    limit: ({ limits }) => limits.aiAssessmentsPerMonth,
    noPlanMessage: ({ singlePassEndsAt }) =>
      singlePassEndsAt
        ? "You have no AI assessments left. Buy extra assessments or choose a plan on the Upgrade Plan page."
        : "AI assessments come with a paid plan. Choose one on the Upgrade Plan page.",
    extra: (tenantId, now) => packBalance(tenantId, { now }),
  },
};

const ENFORCED_KEYS = Object.keys(LIMITS) as PlanLimitKey[];

const definitionOf = (key: PlanLimitKey) => {
  const definition = LIMITS[key];
  if (!definition) throw new Error(`No limit is defined for ${key}.`);
  return definition;
};

const limitMessage = (
  key: PlanLimitKey,
  { label, makeRoom, noPlanMessage }: LimitDefinition,
  entitlements: Entitlements,
  limit: number,
  used: number
) => {
  const { access, tier, subscribedTier } = entitlements;
  if (access === ENTITLEMENT_ACCESS.BLOCKED && subscribedTier) {
    return `Your ${TIER_DISPLAY_NAMES[subscribedTier]} plan is paused because a payment failed. Update your payment method to add more ${label}.`;
  }
  if (tier === PLAN_TIER.PAYG) return noPlanMessage(entitlements, limit);
  const allows = limit > (PLAN_LIMITS[tier][key] ?? 0) ? "plan and add-ons allow" : "plan allows";
  return `Your ${TIER_DISPLAY_NAMES[tier]} ${allows} ${limit} ${label} and you have ${used}. ${makeRoom}`;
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

interface EnforceOptions<T> {
  adding?: number;
  now?: Date;
  /** Covers the units past the cap another way, like a bought pack. Null when it can't, which throws as usual. */
  overLimit?: (session: ClientSession) => Promise<T | null>;
}

/** Runs work only if adding more units keeps the tenant within the limit. */
export const enforceLimit = async <T>(
  tenantId: TenantId,
  key: PlanLimitKey,
  work: (session: ClientSession) => Promise<T>,
  { adding = 1, now = new Date(), overLimit }: EnforceOptions<T> = {}
): Promise<T> => {
  const definition = definitionOf(key);
  const entitlements = await getEntitlements(tenantId, now);
  const limit = definition.limit(entitlements);

  return withLimitGuard(tenantId, key, async (session) => {
    if (limit !== null) {
      const used = await definition.count(tenantId, entitlements, session);
      if (used + adding > limit) {
        const covered = overLimit ? await overLimit(session) : null;
        if (covered !== null) return covered;
        throw new PlanLimitException(limitMessage(key, definition, entitlements, limit, used), {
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

/** Throws the usual PlanLimitException unless adding more units fits the limit. Writes nothing. */
export const assertWithinLimit = (
  tenantId: TenantId,
  key: PlanLimitKey,
  options: { adding?: number; now?: Date } = {}
): Promise<void> => enforceLimit(tenantId, key, async () => undefined, options);

/** What's left of one limit right now, bought units included, with the entitlements it was worked out from. Null = no cap. */
export const getRemaining = async (tenantId: TenantId, key: PlanLimitKey, { now = new Date() }: { now?: Date } = {}) => {
  const definition = definitionOf(key);
  const entitlements = await getEntitlements(tenantId, now);
  const limit = definition.limit(entitlements);
  if (limit === null) return { remaining: null, entitlements };

  const [used, extra] = await Promise.all([
    definition.count(tenantId, entitlements),
    definition.extra?.(tenantId, now),
  ]);
  return { remaining: Math.max(0, limit - used) + (extra?.remaining ?? 0), entitlements };
};

/** Current use against every enforced limit, for the frontend's counters. */
export const getUsage = async (tenantId: TenantId, { now = new Date() }: { now?: Date } = {}): Promise<PlanUsageDto> => {
  const entitlements = await getEntitlements(tenantId, now);
  const entries = await Promise.all(
    ENFORCED_KEYS.map(async (key) => {
      const definition = definitionOf(key);
      const [used, extra] = await Promise.all([
        definition.count(tenantId, entitlements),
        definition.extra?.(tenantId, now),
      ]);
      const usage: PlanLimitUsage = { used, limit: definition.limit(entitlements) };
      if (extra) {
        usage.extraRemaining = extra.remaining;
        usage.extraTotal = extra.total;
      }
      return [key, usage] as const;
    })
  );
  return Object.fromEntries(entries);
};
