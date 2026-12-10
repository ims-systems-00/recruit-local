import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import {
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  CHECKOUT_STATUS,
  JOBS_STATUS_ENUMS,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingCheckout } from "../../src/models/billing-checkout.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { Job } from "../../src/models/job.model";
import { runInTransaction } from "../../src/v1/modules/billing/billing.utils";
import { closeExpiredSinglePasses, grantSinglePass } from "../../src/v1/modules/billing/single-pass.service";

const NOW = new Date("2027-03-01T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const ENDED = new Date(NOW.getTime() - DAY);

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

const jobsIn = (tenantId: Types.ObjectId, status: JOBS_STATUS_ENUMS) => Job.countDocuments({ tenantId, status });

const passEnding = async (singlePassEndsAt: Date) => {
  const tenantId = new Types.ObjectId();
  await BillingAccount.create({ tenantId, singlePassEndsAt });
  return tenantId;
};

describe("closeExpiredSinglePasses", () => {
  useTestDb();

  it("closes the live jobs once the pass has ended", async () => {
    const tenantId = await passEnding(ENDED);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 1);
    await addJobs(tenantId, JOBS_STATUS_ENUMS.DRAFT, 2);

    const result = await closeExpiredSinglePasses({ now: NOW });

    expect(result).toEqual({ closedJobs: 1 });
    expect(await jobsIn(tenantId, JOBS_STATUS_ENUMS.CLOSED)).toBe(1);
    expect(await jobsIn(tenantId, JOBS_STATUS_ENUMS.DRAFT)).toBe(2);
  });

  it("leaves jobs alone while the pass is running", async () => {
    const tenantId = await passEnding(new Date(NOW.getTime() + DAY));
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 1);

    await closeExpiredSinglePasses({ now: NOW });

    expect(await jobsIn(tenantId, JOBS_STATUS_ENUMS.OPEN)).toBe(1);
  });

  it("leaves a tenant on a plan alone", async () => {
    const tenantId = await passEnding(ENDED);
    await BillingSubscription.create({
      tenantId,
      tier: PLAN_TIER.BRONZE,
      productCode: BILLING_PRODUCT_CODE.BRONZE,
      priceCode: BILLING_PRICE_CODE.BRONZE_ANNUAL,
      priceVersion: 1,
      interval: BILLING_INTERVAL.YEAR,
      status: SUBSCRIPTION_STATUS.ACTIVE,
      stripeSubscriptionId: "sub_1",
      stripeCustomerId: "cus_1",
    });
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 2);

    await closeExpiredSinglePasses({ now: NOW });

    expect(await jobsIn(tenantId, JOBS_STATUS_ENUMS.OPEN)).toBe(2);
  });

  it("doesn't touch deleted jobs or other tenants", async () => {
    const tenantId = await passEnding(ENDED);
    const other = new Types.ObjectId();
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 1, true);
    await addJobs(other, JOBS_STATUS_ENUMS.OPEN, 1);

    await closeExpiredSinglePasses({ now: NOW });

    expect(await jobsIn(tenantId, JOBS_STATUS_ENUMS.OPEN)).toBe(1);
    expect(await jobsIn(other, JOBS_STATUS_ENUMS.OPEN)).toBe(1);
  });

  it("handles each ended pass once", async () => {
    const tenantId = await passEnding(ENDED);
    await closeExpiredSinglePasses({ now: NOW });
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 1);

    const second = await closeExpiredSinglePasses({ now: new Date(NOW.getTime() + DAY) });

    expect(second).toEqual({ closedJobs: 0 });
    expect(await jobsIn(tenantId, JOBS_STATUS_ENUMS.OPEN)).toBe(1);
  });

  it("closes jobs again when a pass bought after the last one ends", async () => {
    const tenantId = await passEnding(ENDED);
    await closeExpiredSinglePasses({ now: NOW });
    await BillingCheckout.create({
      tenantId,
      userId: new Types.ObjectId(),
      priceCode: BILLING_PRICE_CODE.ADVERT,
      priceVersion: 1,
      cataloguePriceId: new Types.ObjectId(),
      termsVersion: "2026-12-01",
      termsAcceptedAt: NOW,
      stripeSessionId: "cs_single_2",
      status: CHECKOUT_STATUS.OPEN,
    });
    await runInTransaction((session) => grantSinglePass("cs_single_2", NOW, session));
    await addJobs(tenantId, JOBS_STATUS_ENUMS.OPEN, 1);

    const result = await closeExpiredSinglePasses({ now: new Date(NOW.getTime() + 31 * DAY) });

    expect(result).toEqual({ closedJobs: 1 });
  });
});
