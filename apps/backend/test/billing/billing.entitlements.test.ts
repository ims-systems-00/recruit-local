import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import {
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  ENTITLEMENT_ACCESS,
  FEATURE_STATUS,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { Feature } from "../../src/models/feature.model";
import { getEntitlements } from "../../src/v1/modules/billing/entitlement.service";
import { PLAN_LIMITS } from "../../src/v1/modules/billing/billing.config";

const NOW = new Date("2027-03-01T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

const subscribe = (tenantId: Types.ObjectId, overrides: Record<string, unknown> = {}) =>
  BillingSubscription.create({
    tenantId,
    tier: PLAN_TIER.SILVER,
    productCode: BILLING_PRODUCT_CODE.SILVER,
    priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
    priceVersion: 1,
    interval: BILLING_INTERVAL.YEAR,
    status: SUBSCRIPTION_STATUS.ACTIVE,
    stripeSubscriptionId: `sub_${new Types.ObjectId()}`,
    stripeCustomerId: "cus_1",
    ...overrides,
  });

describe("plan limits", () => {
  it("matches the agreed table", () => {
    const row = (tier: PLAN_TIER) => Object.values(PLAN_LIMITS[tier]);
    // live jobs, users, locations, AI assessments/month, featured credits/month
    expect(row(PLAN_TIER.PAYG)).toEqual([1, 1, 1, 0, 0]);
    expect(row(PLAN_TIER.BRONZE)).toEqual([3, 2, 1, 100, 0]);
    expect(row(PLAN_TIER.SILVER)).toEqual([10, 5, 2, 500, 2]);
    expect(row(PLAN_TIER.GOLD)).toEqual([30, 15, 10, 2000, 5]);
    expect(row(PLAN_TIER.ENTERPRISE)).toEqual([null, null, null, null, null]);
  });
});

describe("getEntitlements", () => {
  useTestDb();

  it("gives PAYG limits to a tenant with no subscription", async () => {
    const result = await getEntitlements(new Types.ObjectId(), NOW);
    expect(result).toEqual({
      tier: PLAN_TIER.PAYG,
      subscribedTier: null,
      access: ENTITLEMENT_ACCESS.PAYG,
      graceEndsAt: null,
      singlePassEndsAt: null,
      usagePeriodStart: null,
      usagePeriodEnd: null,
      limits: PLAN_LIMITS[PLAN_TIER.PAYG],
      features: [],
    });
  });

  it("shows a running Single pass to a tenant with no plan", async () => {
    const tenantId = new Types.ObjectId();
    const singlePassEndsAt = new Date(NOW.getTime() + 10 * DAY);
    await BillingAccount.create({ tenantId, singlePassEndsAt });

    const result = await getEntitlements(tenantId, NOW);

    expect(result).toMatchObject({
      tier: PLAN_TIER.PAYG,
      access: ENTITLEMENT_ACCESS.PAYG,
      singlePassEndsAt: singlePassEndsAt.toISOString(),
    });
  });

  it("drops a Single pass once it has ended", async () => {
    const tenantId = new Types.ObjectId();
    await BillingAccount.create({ tenantId, singlePassEndsAt: NOW });

    expect((await getEntitlements(tenantId, NOW)).singlePassEndsAt).toBeNull();
  });

  it("ignores a Single pass while a plan is paid for", async () => {
    const tenantId = new Types.ObjectId();
    await BillingAccount.create({ tenantId, singlePassEndsAt: new Date(NOW.getTime() + 10 * DAY) });
    await subscribe(tenantId);

    const result = await getEntitlements(tenantId, NOW);

    expect(result).toMatchObject({ tier: PLAN_TIER.SILVER, singlePassEndsAt: null });
  });

  it("starts this month's allowances on the plan's start day", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, { currentPeriodStart: new Date("2026-11-14T08:00:00Z") });

    const result = await getEntitlements(tenantId, NOW);

    expect(result.usagePeriodStart).toBe("2027-02-14T08:00:00.000Z");
    expect(result.usagePeriodEnd).toBe("2027-03-14T08:00:00.000Z");
  });

  it("has no allowance month once the plan is blocked", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, {
      status: SUBSCRIPTION_STATUS.PAST_DUE,
      currentPeriodStart: new Date("2026-11-14T08:00:00Z"),
      graceEndsAt: new Date(NOW.getTime() - DAY),
    });

    const result = await getEntitlements(tenantId, NOW);

    expect(result).toMatchObject({ access: ENTITLEMENT_ACCESS.BLOCKED, usagePeriodStart: null });
  });

  describe("extra live slots", () => {
    const addOns = [{ priceCode: BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL, priceVersion: 1, quantity: 2 }];

    it("raises only the live vacancy limit", async () => {
      const tenantId = new Types.ObjectId();
      await subscribe(tenantId, { addOns });

      expect((await getEntitlements(tenantId, NOW)).limits).toEqual({ ...PLAN_LIMITS[PLAN_TIER.SILVER], liveJobs: 12 });
      expect(PLAN_LIMITS[PLAN_TIER.SILVER].liveJobs).toBe(10);
    });

    it("keeps slots during grace and drops them once blocked", async () => {
      const inGrace = new Types.ObjectId();
      const blocked = new Types.ObjectId();
      const pastDue = { addOns, status: SUBSCRIPTION_STATUS.PAST_DUE };
      await subscribe(inGrace, { ...pastDue, graceEndsAt: new Date(NOW.getTime() + DAY) });
      await subscribe(blocked, { ...pastDue, graceEndsAt: new Date(NOW.getTime() - DAY) });

      expect((await getEntitlements(inGrace, NOW)).limits.liveJobs).toBe(12);
      expect((await getEntitlements(blocked, NOW)).limits).toEqual(PLAN_LIMITS[PLAN_TIER.PAYG]);
    });

    it("leaves an uncapped plan uncapped", async () => {
      const tenantId = new Types.ObjectId();
      await subscribe(tenantId, { addOns, tier: PLAN_TIER.ENTERPRISE });

      expect((await getEntitlements(tenantId, NOW)).limits.liveJobs).toBeNull();
    });
  });

  it("lists only live features the tier includes", async () => {
    await Feature.create([
      { key: "live_jobs", label: "Live jobs", status: FEATURE_STATUS.LIVE, limitKey: "liveJobs", sortOrder: 1 },
      { key: "careers_page", label: "Careers", status: FEATURE_STATUS.LIVE, plans: [{ tier: PLAN_TIER.GOLD }] },
      { key: "team_users", label: "Users", status: FEATURE_STATUS.COMING_SOON, limitKey: "users" },
    ]);
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId);

    const result = await getEntitlements(tenantId, NOW);

    expect(result.features).toEqual(["live_jobs"]);
  });

  it("gives the plan's limits to an active subscriber", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId);
    const result = await getEntitlements(tenantId, NOW);
    expect(result).toMatchObject({ tier: PLAN_TIER.SILVER, access: ENTITLEMENT_ACCESS.ACTIVE });
    expect(result.limits).toEqual(PLAN_LIMITS[PLAN_TIER.SILVER]);
  });

  it("keeps the plan during the grace period", async () => {
    const tenantId = new Types.ObjectId();
    const graceEndsAt = new Date(NOW.getTime() + 3 * DAY);
    await subscribe(tenantId, { status: SUBSCRIPTION_STATUS.PAST_DUE, graceEndsAt });
    const result = await getEntitlements(tenantId, NOW);
    expect(result).toMatchObject({
      tier: PLAN_TIER.SILVER,
      access: ENTITLEMENT_ACCESS.GRACE,
      graceEndsAt: graceEndsAt.toISOString(),
    });
  });

  it("drops to PAYG limits once the grace period is over", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, { status: SUBSCRIPTION_STATUS.PAST_DUE, graceEndsAt: new Date(NOW.getTime() - DAY) });
    const result = await getEntitlements(tenantId, NOW);
    expect(result).toMatchObject({
      tier: PLAN_TIER.PAYG,
      subscribedTier: PLAN_TIER.SILVER,
      access: ENTITLEMENT_ACCESS.BLOCKED,
    });
    expect(result.limits).toEqual(PLAN_LIMITS[PLAN_TIER.PAYG]);
  });

  it.each([SUBSCRIPTION_STATUS.INCOMPLETE, SUBSCRIPTION_STATUS.CANCELED, SUBSCRIPTION_STATUS.EXPIRED])(
    "gives nothing for a %s subscription",
    async (status) => {
      const tenantId = new Types.ObjectId();
      await subscribe(tenantId, { status });
      const result = await getEntitlements(tenantId, NOW);
      expect(result).toMatchObject({ tier: PLAN_TIER.PAYG, subscribedTier: null, access: ENTITLEMENT_ACCESS.PAYG });
    }
  );

  it("ignores other tenants' subscriptions", async () => {
    await subscribe(new Types.ObjectId(), { tier: PLAN_TIER.GOLD });
    const result = await getEntitlements(new Types.ObjectId(), NOW);
    expect(result.tier).toBe(PLAN_TIER.PAYG);
  });

  it("accepts the tenant id as a string", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, { tier: PLAN_TIER.GOLD });
    const result = await getEntitlements(tenantId.toString(), NOW);
    expect(result.tier).toBe(PLAN_TIER.GOLD);
  });
});
