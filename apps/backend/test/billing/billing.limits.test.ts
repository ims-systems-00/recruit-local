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
import { Job } from "../../src/models/job.model";
import { enforceLimit, getUsage, withLimitGuard } from "../../src/v1/modules/billing/limits.service";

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
      message: "Your Bronze plan allows 3 live vacancies and you have 3. Upgrade your plan or close a live vacancy first.",
      errorCode: BILLING_ERROR_CODE.PLAN_LIMIT_REACHED,
      errorData: { key: "liveJobs", tier: PLAN_TIER.BRONZE, used: 3, limit: 3 },
    });
    expect(await openJobs(tenantId)).toBe(3);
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

    expect(await Job.countDocuments({ tenantId, status: JOBS_STATUS_ENUMS.OPEN, "deleteMarker.status": false })).toBe(3);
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

describe("getUsage", () => {
  useTestDb();

  it("reports live vacancies against the plan", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId, PLAN_TIER.GOLD);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 2);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 3);

    expect(await getUsage(tenantId, { now: NOW })).toEqual({ liveJobs: { used: 2, limit: 30 } });
  });

  it("gives a tenant with no plan no room", async () => {
    expect(await getUsage(new Types.ObjectId(), { now: NOW })).toEqual({ liveJobs: { used: 0, limit: 0 } });
  });

  it("gives a Single pass room for one", async () => {
    const tenantId = new Types.ObjectId();
    await buySinglePass(tenantId);

    expect(await getUsage(tenantId, { now: NOW })).toEqual({ liveJobs: { used: 0, limit: 1 } });
  });
});
