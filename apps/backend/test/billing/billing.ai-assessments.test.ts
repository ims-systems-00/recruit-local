import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";
import {
  APPLICATION_ASSESSMENT_STATUS_ENUMS,
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { Application } from "../../src/models/application.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { BillingUsage } from "../../src/models/billing-usage.model";
import { Job } from "../../src/models/job.model";
import { JobProfile } from "../../src/models/job-profile.model";
import { rankApplication } from "../../src/v1/modules/application/ranking/ranking.service";

// scoring itself isn't under test here, only who pays for it
const { SCORED } = vi.hoisted(() => ({
  SCORED: {
    score: 640,
    scale: 1000,
    signals: [],
    mustHaves: { missingSkills: [], failedKnockouts: [], factor: 1 },
  },
}));

vi.mock("../../src/v1/modules/job/match/profile.service", () => ({
  loadMatchProfile: vi.fn(async () => ({ values: [], valueScores: [] })),
}));

vi.mock("../../src/v1/modules/application/ranking/matching/value-category", () => ({
  matchValueCategories: vi.fn(() => []),
}));

vi.mock("../../src/v1/modules/application/ranking/pipeline", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/v1/modules/application/ranking/pipeline")>()),
  runRankingPipeline: vi.fn(() => SCORED),
}));

let nextJobNumber = 1;

const subscribe = (tenantId: Types.ObjectId) =>
  BillingSubscription.create({
    tenantId,
    tier: PLAN_TIER.BRONZE,
    productCode: BILLING_PRODUCT_CODE.BRONZE,
    priceCode: BILLING_PRICE_CODE.BRONZE_ANNUAL,
    priceVersion: 1,
    interval: BILLING_INTERVAL.YEAR,
    status: SUBSCRIPTION_STATUS.ACTIVE,
    currentPeriodStart: new Date(Date.now() - 24 * 60 * 60 * 1000),
    stripeSubscriptionId: `sub_${new Types.ObjectId()}`,
    stripeCustomerId: "cus_1",
  });

// raw inserts: ranking only reads the ids that link them
const apply = async (tenantId: Types.ObjectId, extra: Record<string, unknown> = {}) => {
  const jobId = new Types.ObjectId();
  const jobProfileId = new Types.ObjectId();
  const applicationId = new Types.ObjectId();
  await Job.collection.insertOne({ _id: jobId, ID: nextJobNumber++, tenantId });
  await JobProfile.collection.insertOne({ _id: jobProfileId });
  await Application.collection.insertOne({
    _id: applicationId,
    tenantId,
    jobId,
    jobProfileId,
    answers: [],
    matchScore: 0,
    rank: 0,
    ...extra,
  });
  return String(applicationId);
};

const fillAllowance = (tenantId: Types.ObjectId) =>
  BillingUsage.collection.insertMany(
    Array.from({ length: 100 }, () => ({
      tenantId,
      key: "aiAssessmentsPerMonth",
      applicationId: new Types.ObjectId(),
      usedAt: new Date(),
    }))
  );

const used = (tenantId: Types.ObjectId) => BillingUsage.countDocuments({ tenantId });
const stored = (applicationId: string) => Application.findById(applicationId).lean();

describe("rankApplication with AI assessment charging", () => {
  useTestDb();

  it("charges one assessment and ranks the application", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId);
    const applicationId = await apply(tenantId);

    await rankApplication(applicationId, { seedRank: true, charge: true });

    expect(await used(tenantId)).toBe(1);
    expect(await stored(applicationId)).toMatchObject({ matchScore: 640, rank: 640 });
  });

  it("charges a retried ranking only once", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId);
    const applicationId = await apply(tenantId);

    await rankApplication(applicationId, { seedRank: true, charge: true });
    await rankApplication(applicationId, { seedRank: true, charge: true });

    expect(await used(tenantId)).toBe(1);
  });

  it("leaves the application unranked and flagged once the month's allowance is used", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId);
    await fillAllowance(tenantId);
    const applicationId = await apply(tenantId);

    const outcome = await rankApplication(applicationId, { seedRank: true, charge: true });

    expect(outcome).toEqual({ skipped: "monthly AI assessment limit reached" });
    expect(await used(tenantId)).toBe(100);
    const application = await stored(applicationId);
    expect(application).toMatchObject({
      matchScore: 0,
      rank: 0,
      assessmentStatus: APPLICATION_ASSESSMENT_STATUS_ENUMS.LIMIT_REACHED,
    });
    expect(application?.matchBreakdown).toBeUndefined();
  });

  it("gives a tenant with no plan no assessment", async () => {
    const tenantId = new Types.ObjectId();
    const applicationId = await apply(tenantId);

    await rankApplication(applicationId, { seedRank: true, charge: true });

    expect(await stored(applicationId)).toMatchObject({
      matchScore: 0,
      assessmentStatus: APPLICATION_ASSESSMENT_STATUS_ENUMS.LIMIT_REACHED,
    });
  });

  it("clears the flag once the application is ranked", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId);
    const applicationId = await apply(tenantId, {
      assessmentStatus: APPLICATION_ASSESSMENT_STATUS_ENUMS.LIMIT_REACHED,
    });

    await rankApplication(applicationId, { seedRank: true, charge: true });

    const application = await stored(applicationId);
    expect(application?.matchScore).toBe(640);
    expect(application?.assessmentStatus).toBeUndefined();
  });

  it("doesn't charge when ranking is skipped", async () => {
    const tenantId = new Types.ObjectId();
    await subscribe(tenantId);
    const applicationId = await apply(tenantId, { jobProfileId: null });

    const outcome = await rankApplication(applicationId, { seedRank: true, charge: true });

    expect(outcome).toEqual({ skipped: "application is missing jobId or jobProfileId" });
    expect(await used(tenantId)).toBe(0);
  });

  it("doesn't charge rankings that aren't asked to", async () => {
    const tenantId = new Types.ObjectId();
    const applicationId = await apply(tenantId);

    await rankApplication(applicationId, { seedRank: false });

    expect(await used(tenantId)).toBe(0);
    expect(await stored(applicationId)).toMatchObject({ matchScore: 640, rank: 0 });
  });
});
