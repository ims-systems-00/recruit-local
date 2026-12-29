import mongoose, { ClientSession, Schema, Types } from "mongoose";
import { describe, expect, it } from "vitest";
import {
  BILLING_ERROR_CODE,
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  JOBS_STATUS_ENUMS,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingLimitGuard } from "../../src/models/billing-limit-guard.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { BillingUsage } from "../../src/models/billing-usage.model";
import { Job } from "../../src/models/job.model";
import { BillingAssessmentPack } from "../../src/models/billing-assessment-pack.model";
import { enforceLimit, getRemaining, getUsage, withLimitGuard } from "../../src/v1/modules/billing/limits.service";
import { chargeAiAssessment } from "../../src/v1/modules/billing/usage.service";

const NOW = new Date("2027-03-01T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

const CODES = {
  [PLAN_TIER.BRONZE]: [BILLING_PRODUCT_CODE.BRONZE, BILLING_PRICE_CODE.BRONZE_ANNUAL],
  [PLAN_TIER.SILVER]: [BILLING_PRODUCT_CODE.SILVER, BILLING_PRICE_CODE.SILVER_ANNUAL],
  [PLAN_TIER.GOLD]: [BILLING_PRODUCT_CODE.GOLD, BILLING_PRICE_CODE.GOLD_ANNUAL],
};

const subscribe = (tenantId: Types.ObjectId, tier: keyof typeof CODES, overrides: Record<string, unknown> = {}) =>
  BillingSubscription.create({
    tenantId,
    tier,
    productCode: CODES[tier][0],
    priceCode: CODES[tier][1],
    priceVersion: 1,
    interval: BILLING_INTERVAL.YEAR,
    status: SUBSCRIPTION_STATUS.ACTIVE,
    stripeSubscriptionId: `sub_${new Types.ObjectId()}`,
    stripeCustomerId: "cus_1",
    ...overrides,
  });

let nextJobNumber = 1;

// raw inserts: only tenant, status and the delete marker matter; ID is unique, so each gets one
const addJobs = (tenantId: Types.ObjectId, status: JOBS_STATUS_ENUMS, count: number, deleted = false) =>
  Job.collection.insertMany(
    Array.from({ length: count }, () => ({
      ID: nextJobNumber++,
      tenantId,
      status,
      deleteMarker: { status: deleted, deletedAt: null },
    }))
  );

const buySinglePass = (tenantId: Types.ObjectId, endsAt = new Date(NOW.getTime() + 10 * DAY)) =>
  BillingAccount.create({ tenantId, singlePassEndsAt: endsAt });

const openJobs = (tenantId: Types.ObjectId) => Job.countDocuments({ tenantId, status: JOBS_STATUS_ENUMS.OPEN });

// what publishing does inside the guard
const publish = (tenantId: Types.ObjectId, jobId: unknown) =>
  enforceLimit(
    tenantId,
    "liveJobs",
    (session) => Job.updateOne({ _id: jobId }, { $set: { status: JOBS_STATUS_ENUMS.OPEN } }, { session }),
    { now: NOW }
  );

// plan started 14 Jan, so on NOW (1 Mar) the allowance month began 14 Feb
const PLAN_START = new Date("2027-01-14T09:00:00Z");
const MONTH_START = new Date("2027-02-14T09:00:00Z");

const addAssessments = (tenantId: Types.ObjectId, count: number, usedAt = MONTH_START) =>
  BillingUsage.collection.insertMany(
    Array.from({ length: count }, () => ({
      tenantId,
      key: "aiAssessmentsPerMonth",
      applicationId: new Types.ObjectId(),
      usedAt,
    }))
  );

const assess = (tenantId: Types.ObjectId, applicationId = new Types.ObjectId()) =>
  chargeAiAssessment(tenantId, applicationId, { now: NOW });

const assessmentsUsed = (tenantId: Types.ObjectId) => BillingUsage.countDocuments({ tenantId });

const Slot = mongoose.model("LimitsSlot", new Schema({ tenantId: Schema.Types.ObjectId }));

// takes a slot only while the tenant has fewer than max
const takeSlot = (tenantId: Types.ObjectId, max: number) => async (session: ClientSession) => {
  const used = await Slot.countDocuments({ tenantId }).session(session);
  if (used >= max) throw new Error("Limit reached");
  await Slot.create([{ tenantId }], { session });
};

describe("withLimitGuard", () => {
  useTestDb();

  it("lets only one of five simultaneous checks through a limit of one", async () => {
    const tenantId = new Types.ObjectId();

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => withLimitGuard(tenantId, "liveJobs", takeSlot(tenantId, 1)))
    );

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected").map((result) => result.reason.message)).toEqual(
      Array(4).fill("Limit reached")
    );
    expect(await Slot.countDocuments({ tenantId })).toBe(1);
  });

  it("fills a limit exactly under concurrent checks", async () => {
    const tenantId = new Types.ObjectId();

    await Promise.allSettled(
      Array.from({ length: 8 }, () => withLimitGuard(tenantId, "liveJobs", takeSlot(tenantId, 3)))
    );

    expect(await Slot.countDocuments({ tenantId })).toBe(3);
  });

  it("doesn't hold up another tenant", async () => {
    const first = new Types.ObjectId();
    const second = new Types.ObjectId();

    await Promise.all([
      withLimitGuard(first, "liveJobs", takeSlot(first, 1)),
      withLimitGuard(second, "liveJobs", takeSlot(second, 1)),
    ]);

    expect(await Slot.countDocuments()).toBe(2);
  });

  it("rolls back the work and its guard write when the work fails", async () => {
    const tenantId = new Types.ObjectId();

    await expect(
      withLimitGuard(tenantId, "liveJobs", async (session) => {
        await Slot.create([{ tenantId }], { session });
        throw new Error("Boom");
      })
    ).rejects.toThrow("Boom");

    expect(await Slot.countDocuments({ tenantId })).toBe(0);
    expect(await BillingLimitGuard.findOne({ tenantId, key: "liveJobs" }).lean()).toMatchObject({ version: 0 });
  });

  it("returns what the work returns", async () => {
    await expect(withLimitGuard(new Types.ObjectId(), "liveJobs", async () => "done")).resolves.toBe("done");
  });
});

describe("enforceLimit", () => {
  useTestDb();

  it("publishes while the plan has room", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 2);
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await publish(tenantId, insertedIds[0]);

    expect(await openJobs(tenantId)).toBe(3);
  });

  it("refuses once the plan is full, with the numbers for an upgrade prompt", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 3);
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await expect(publish(tenantId, insertedIds[0])).rejects.toMatchObject({
      httpStatusCode: 403,
      message:
        "Your Bronze plan allows 3 live vacancies and you have 3. Upgrade your plan, buy an extra slot or close a live vacancy first.",
      errorCode: BILLING_ERROR_CODE.PLAN_LIMIT_REACHED,
      errorData: { key: "liveJobs", tier: PLAN_TIER.BRONZE, used: 3, limit: 3 },
    });
    expect(await openJobs(tenantId)).toBe(3);
  });

  it("counts extra slots before refusing, and says so", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, {
      addOns: [{ priceCode: BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL, priceVersion: 1, quantity: 1 }],
    });
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 3);
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 2);

    await publish(tenantId, insertedIds[0]);

    await expect(publish(tenantId, insertedIds[1])).rejects.toMatchObject({
      message:
        "Your Bronze plan and add-ons allow 4 live vacancies and you have 4. Upgrade your plan, buy an extra slot or close a live vacancy first.",
      errorData: { key: "liveJobs", tier: PLAN_TIER.BRONZE, used: 4, limit: 4 },
    });
    expect(await openJobs(tenantId)).toBe(4);
  });

  it("doesn't count drafts, closed, archived or deleted jobs", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 2);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 4, true);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.CLOSED, 4);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.ARCHIVED, 4);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.EVALUATION, 4);
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await publish(tenantId, insertedIds[0]);

    expect(await Job.countDocuments({ tenantId, status: JOBS_STATUS_ENUMS.OPEN, "deleteMarker.status": false })).toBe(
      3
    );
  });

  it("asks a tenant with no plan to buy one", async () => {
    const tenantId = new Types.ObjectId();
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await expect(publish(tenantId, insertedIds[0])).rejects.toMatchObject({
      message: "You need a plan or a Single pass to have live vacancies. Buy one on the Upgrade Plan page.",
      errorData: { key: "liveJobs", tier: PLAN_TIER.PAYG, used: 0, limit: 0 },
    });
  });

  it("lets a Single pass have one live vacancy", async () => {
    const tenantId = new Types.ObjectId();
    await buySinglePass(tenantId);
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await publish(tenantId, insertedIds[0]);

    expect(await openJobs(tenantId)).toBe(1);
  });

  it("refuses a second live vacancy on a Single pass", async () => {
    const tenantId = new Types.ObjectId();
    await buySinglePass(tenantId);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 1);
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await expect(publish(tenantId, insertedIds[0])).rejects.toMatchObject({
      message: "Your Single pass allows 1 live vacancy at a time. Close your live vacancy or choose a plan first.",
      errorData: { key: "liveJobs", tier: PLAN_TIER.PAYG, used: 1, limit: 1 },
    });
  });

  it("lets a new vacancy go live after the Single pass's one is closed", async () => {
    const tenantId = new Types.ObjectId();
    await buySinglePass(tenantId);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.CLOSED, 1);
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await publish(tenantId, insertedIds[0]);

    expect(await openJobs(tenantId)).toBe(1);
  });

  it("refuses once the Single pass has ended", async () => {
    const tenantId = new Types.ObjectId();
    await buySinglePass(tenantId, NOW);
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await expect(publish(tenantId, insertedIds[0])).rejects.toMatchObject({
      errorData: { key: "liveJobs", tier: PLAN_TIER.PAYG, used: 0, limit: 0 },
    });
  });

  it("tells a tenant whose grace period is over that the plan is paused", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.SILVER, {
      status: SUBSCRIPTION_STATUS.PAST_DUE,
      graceEndsAt: new Date(NOW.getTime() - DAY),
    });
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await expect(publish(tenantId, insertedIds[0])).rejects.toMatchObject({
      message:
        "Your Silver plan is paused because a payment failed. Update your payment method to add more live vacancies.",
    });
  });

  it("keeps the limit during the grace period", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.SILVER, {
      status: SUBSCRIPTION_STATUS.PAST_DUE,
      graceEndsAt: new Date(NOW.getTime() + DAY),
    });
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 1);

    await publish(tenantId, insertedIds[0]);

    expect(await openJobs(tenantId)).toBe(1);
  });

  it("never goes over when drafts are published at the same moment", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 1);
    const { insertedIds } = await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 5);

    const results = await Promise.allSettled(Object.values(insertedIds).map((id) => publish(tenantId, id)));

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(2);
    expect(await openJobs(tenantId)).toBe(3);
  });
});

describe("AI assessments per month", () => {
  useTestDb();

  it("uses one assessment while the month has room", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, { currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 99);
    const applicationId = new Types.ObjectId();

    await assess(tenantId, applicationId);

    expect(await assessmentsUsed(tenantId)).toBe(100);
    expect(await BillingUsage.findOne({ applicationId }).lean()).toMatchObject({
      key: "aiAssessmentsPerMonth",
      usedAt: NOW,
    });
  });

  it("charges an application only once", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, { currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 99);
    const applicationId = new Types.ObjectId();

    await assess(tenantId, applicationId);
    await assess(tenantId, applicationId);

    expect(await assessmentsUsed(tenantId)).toBe(100);
  });

  it("refuses once the month's allowance is used, with the numbers for an upgrade prompt", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, { currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 100);

    await expect(assess(tenantId)).rejects.toMatchObject({
      message:
        "Your Bronze plan allows 100 AI assessments this month and you have 100. Upgrade your plan or buy extra assessments first.",
      errorCode: BILLING_ERROR_CODE.PLAN_LIMIT_REACHED,
      errorData: { key: "aiAssessmentsPerMonth", tier: PLAN_TIER.BRONZE, used: 100, limit: 100 },
    });
    expect(await assessmentsUsed(tenantId)).toBe(100);
  });

  it("starts again on the plan's day each month", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, { currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 100, new Date(MONTH_START.getTime() - 1));

    await assess(tenantId);

    expect(await assessmentsUsed(tenantId)).toBe(101);
  });

  it("doesn't count another tenant's assessments", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, { currentPeriodStart: PLAN_START });
    await addAssessments(new Types.ObjectId(), 100);

    await assess(tenantId);

    expect(await assessmentsUsed(tenantId)).toBe(1);
  });

  it("gives a tenant with no plan none", async () => {
    await expect(assess(new Types.ObjectId())).rejects.toMatchObject({
      message: "AI assessments come with a paid plan. Choose one on the Upgrade Plan page.",
      errorData: { key: "aiAssessmentsPerMonth", tier: PLAN_TIER.PAYG, used: 0, limit: 0 },
    });
  });

  it("gives a Single pass none", async () => {
    const tenantId = new Types.ObjectId();
    await buySinglePass(tenantId);

    await expect(assess(tenantId)).rejects.toMatchObject({
      errorData: { key: "aiAssessmentsPerMonth", tier: PLAN_TIER.PAYG, limit: 0 },
    });
  });

  it("keeps the allowance during the grace period", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.SILVER, {
      currentPeriodStart: PLAN_START,
      status: SUBSCRIPTION_STATUS.PAST_DUE,
      graceEndsAt: new Date(NOW.getTime() + DAY),
    });

    await assess(tenantId);

    expect(await assessmentsUsed(tenantId)).toBe(1);
  });

  it("gives none once the grace period is over", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.SILVER, {
      currentPeriodStart: PLAN_START,
      status: SUBSCRIPTION_STATUS.PAST_DUE,
      graceEndsAt: new Date(NOW.getTime() - DAY),
    });

    await expect(assess(tenantId)).rejects.toMatchObject({
      message:
        "Your Silver plan is paused because a payment failed. Update your payment method to add more AI assessments this month.",
    });
  });

  it("doesn't cap Enterprise", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.GOLD, { tier: PLAN_TIER.ENTERPRISE, currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 5000);

    await assess(tenantId);

    expect(await assessmentsUsed(tenantId)).toBe(5001);
  });

  it("never goes over when applications are assessed at the same moment", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, { currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 97);

    const results = await Promise.allSettled(Array.from({ length: 6 }, () => assess(tenantId)));

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3);
    expect(await assessmentsUsed(tenantId)).toBe(100);
  });
});

describe("getUsage", () => {
  useTestDb();

  it("reports live vacancies against the plan", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.GOLD);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 2);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 3);

    expect(await getUsage(tenantId, { now: NOW })).toMatchObject({ liveJobs: { used: 2, limit: 30 } });
  });

  it("gives a tenant with no plan no room", async () => {
    expect(await getUsage(new Types.ObjectId(), { now: NOW })).toEqual({
      liveJobs: { used: 0, limit: 0 },
      aiAssessmentsPerMonth: { used: 0, limit: 0, extraRemaining: 0, extraTotal: 0 },
    });
  });

  it("gives a Single pass room for one", async () => {
    const tenantId = new Types.ObjectId();
    await buySinglePass(tenantId);

    expect(await getUsage(tenantId, { now: NOW })).toEqual({
      liveJobs: { used: 0, limit: 1 },
      aiAssessmentsPerMonth: { used: 0, limit: 0, extraRemaining: 0, extraTotal: 0 },
    });
  });

  it("reports this month's AI assessments against the plan", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.SILVER, { currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 7);
    await addAssessments(tenantId, 40, new Date(MONTH_START.getTime() - DAY));

    expect((await getUsage(tenantId, { now: NOW })).aiAssessmentsPerMonth).toEqual({
      used: 7,
      limit: 500,
      extraRemaining: 0,
      extraTotal: 0,
    });
  });
});

describe("bought AI assessment packs", () => {
  useTestDb();

  const addPack = (
    tenantId: Types.ObjectId,
    remaining: number,
    purchasedAt = new Date(NOW.getTime() - DAY),
    expiresAt: Date | null = null
  ) =>
    BillingAssessmentPack.create({
      tenantId,
      checkoutId: new Types.ObjectId(),
      priceCode: BILLING_PRICE_CODE.AI_ASSESSMENTS_100,
      assessments: 100,
      remaining,
      purchasedAt,
      expiresAt,
    });

  const remainingIn = async (packId: unknown) => (await BillingAssessmentPack.findById(packId).lean())!.remaining;
  const chargeFor = (applicationId: Types.ObjectId) => BillingUsage.findOne({ applicationId }).lean();

  const fullMonth = async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, { currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 100);
    return tenantId;
  };

  it("uses the month's allowance before a pack", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, { currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 99);
    const pack = await addPack(tenantId, 100);
    const applicationId = new Types.ObjectId();

    await assess(tenantId, applicationId);

    expect(await remainingIn(pack._id)).toBe(100);
    expect((await chargeFor(applicationId))?.packId).toBeNull();
  });

  it("takes from a pack once the month is used up", async () => {
    const tenantId = await fullMonth();
    const pack = await addPack(tenantId, 100);
    const applicationId = new Types.ObjectId();

    await assess(tenantId, applicationId);

    expect(await remainingIn(pack._id)).toBe(99);
    expect(String((await chargeFor(applicationId))?.packId)).toBe(String(pack._id));
  });

  it("takes from the oldest pack first, then the next one", async () => {
    const tenantId = await fullMonth();
    const newer = await addPack(tenantId, 50, new Date(NOW.getTime() - DAY));
    const older = await addPack(tenantId, 1, new Date(NOW.getTime() - 5 * DAY));

    await assess(tenantId);
    expect([await remainingIn(older._id), await remainingIn(newer._id)]).toEqual([0, 50]);

    await assess(tenantId);
    expect([await remainingIn(older._id), await remainingIn(newer._id)]).toEqual([0, 49]);
  });

  it("skips a pack that has expired", async () => {
    const tenantId = await fullMonth();
    const expired = await addPack(tenantId, 10, new Date(NOW.getTime() - 5 * DAY), new Date(NOW.getTime() - DAY));
    const current = await addPack(tenantId, 10);

    await assess(tenantId);

    expect([await remainingIn(expired._id), await remainingIn(current._id)]).toEqual([10, 9]);
  });

  it("doesn't count pack assessments against the month", async () => {
    const tenantId = await fullMonth();
    await addPack(tenantId, 10);

    await assess(tenantId);
    await assess(tenantId);

    expect((await getUsage(tenantId, { now: NOW })).aiAssessmentsPerMonth).toEqual({
      used: 100,
      limit: 100,
      extraRemaining: 8,
      extraTotal: 100,
    });
  });

  it("refuses once the month and every pack are used up", async () => {
    const tenantId = await fullMonth();
    await addPack(tenantId, 0);

    await expect(assess(tenantId)).rejects.toMatchObject({
      errorCode: BILLING_ERROR_CODE.PLAN_LIMIT_REACHED,
      errorData: { key: "aiAssessmentsPerMonth", used: 100, limit: 100 },
    });
    expect(await assessmentsUsed(tenantId)).toBe(100);
  });

  it.each([
    ["a Single pass", (tenantId: Types.ObjectId) => buySinglePass(tenantId)],
    ["no plan any more", async () => undefined],
    [
      "a plan blocked after its grace period",
      (tenantId: Types.ObjectId) =>
        subscribe(tenantId, PLAN_TIER.SILVER, {
          currentPeriodStart: PLAN_START,
          status: SUBSCRIPTION_STATUS.PAST_DUE,
          graceEndsAt: new Date(NOW.getTime() - DAY),
        }),
    ],
  ])("lets %s use its packs", async (_label, setUp) => {
    const tenantId = new Types.ObjectId();
    await setUp(tenantId);
    const pack = await addPack(tenantId, 5);

    await assess(tenantId);

    expect(await remainingIn(pack._id)).toBe(4);
  });

  it("tells a Single pass with no packs left to buy more", async () => {
    const tenantId = new Types.ObjectId();
    await buySinglePass(tenantId);

    await expect(assess(tenantId)).rejects.toMatchObject({
      message: "You have no AI assessments left. Buy extra assessments or choose a plan on the Upgrade Plan page.",
    });
  });

  it("never goes past a pack when applications are assessed at the same moment", async () => {
    const tenantId = await fullMonth();
    const pack = await addPack(tenantId, 3);

    const results = await Promise.allSettled(Array.from({ length: 6 }, () => assess(tenantId)));

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3);
    expect(await remainingIn(pack._id)).toBe(0);
    expect(await assessmentsUsed(tenantId)).toBe(103);
  });

  it("leaves packs alone on Enterprise", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.GOLD, { tier: PLAN_TIER.ENTERPRISE, currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 5000);
    const pack = await addPack(tenantId, 5);

    await assess(tenantId);

    expect(await remainingIn(pack._id)).toBe(5);
  });

  it("counts usable packs in what's left", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.BRONZE, { currentPeriodStart: PLAN_START });
    await addAssessments(tenantId, 90);
    await addPack(tenantId, 25);
    await addPack(tenantId, 40, new Date(NOW.getTime() - 5 * DAY), new Date(NOW.getTime() - DAY));

    const { remaining } = await getRemaining(tenantId, "aiAssessmentsPerMonth", { now: NOW });

    expect(remaining).toBe(35);
  });

  it("reports the bought total from packs that still have some left", async () => {
    const tenantId = new Types.ObjectId();
    await buySinglePass(tenantId);
    await addPack(tenantId, 30);
    await addPack(tenantId, 0);
    await addPack(tenantId, 40, new Date(NOW.getTime() - 5 * DAY), new Date(NOW.getTime() - DAY));

    expect((await getUsage(tenantId, { now: NOW })).aiAssessmentsPerMonth).toEqual({
      used: 0,
      limit: 0,
      extraRemaining: 30,
      extraTotal: 100,
    });
  });
});
