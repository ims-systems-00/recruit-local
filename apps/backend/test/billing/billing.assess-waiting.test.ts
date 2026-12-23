import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AbilityAction,
  ACCOUNT_TYPE_ENUMS,
  APPLICATION_ASSESSMENT_STATUS_ENUMS,
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  ISession,
  JOBS_STATUS_ENUMS,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
  USER_ROLE_ENUMS,
} from "@rl/types";
import { ApplicationAbilityBuilder, ApplicationAuthZEntity } from "@rl/authz";
import { useTestDb } from "../helpers/db";
import { Application } from "../../src/models/application.model";
import { BillingAssessmentPack } from "../../src/models/billing-assessment-pack.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { BillingUsage } from "../../src/models/billing-usage.model";
import { Job } from "../../src/models/job.model";
import { BadRequestException, ConflictException } from "../../src/common/helper/errors/api-error";
import { PlanLimitException } from "../../src/v1/modules/billing/billing.errors";
import { addMonths } from "../../src/v1/modules/billing/billing.utils";
import {
  AssessableJob,
  assessApplication,
  assessWaitingApplications,
  findJobForAssessment,
} from "../../src/v1/modules/application/ranking/assess.service";

const { enqueueApplicationRanking } = vi.hoisted(() => ({
  enqueueApplicationRanking: vi.fn(async (_id: unknown, _options: { charge: boolean; seedRank?: boolean }) => undefined),
}));

vi.mock("../../src/queue/applicationRankingQueue", () => ({ enqueueApplicationRanking }));

const LIMIT_REACHED = APPLICATION_ASSESSMENT_STATUS_ENUMS.LIMIT_REACHED;
const DAY = 24 * 60 * 60 * 1000;
const PERIOD_START = new Date(Date.now() - DAY);

let nextId = 1;

const subscribe = (tenantId: Types.ObjectId) =>
  BillingSubscription.create({
    tenantId,
    tier: PLAN_TIER.BRONZE,
    productCode: BILLING_PRODUCT_CODE.BRONZE,
    priceCode: BILLING_PRICE_CODE.BRONZE_ANNUAL,
    priceVersion: 1,
    interval: BILLING_INTERVAL.YEAR,
    status: SUBSCRIPTION_STATUS.ACTIVE,
    currentPeriodStart: PERIOD_START,
    stripeSubscriptionId: `sub_${new Types.ObjectId()}`,
    stripeCustomerId: "cus_1",
  });

// bronze gives 100 a month
const useAssessments = (tenantId: Types.ObjectId, count: number) =>
  BillingUsage.collection.insertMany(
    Array.from({ length: count }, () => ({
      tenantId,
      key: "aiAssessmentsPerMonth",
      applicationId: new Types.ObjectId(),
      usedAt: new Date(),
    }))
  );

const createJob = async (tenantId: Types.ObjectId, status = JOBS_STATUS_ENUMS.OPEN) => {
  const _id = new Types.ObjectId();
  await Job.collection.insertOne({ _id, ID: nextId++, tenantId, status });
  return (await findJobForAssessment(_id)) as AssessableJob;
};

// raw inserts skip the reference plugin, and ID is unique
const insertApplication = async (job: AssessableJob, fields: Record<string, unknown>) => {
  const _id = new Types.ObjectId();
  await Application.collection.insertOne({
    _id,
    ID: nextId++,
    tenantId: job.tenantId,
    jobId: job._id,
    createdAt: new Date(),
    ...fields,
  });
  return _id;
};

const apply = (job: AssessableJob, extra: Record<string, unknown> = {}) =>
  insertApplication(job, { matchScore: 0, assessmentStatus: LIMIT_REACHED, ...extra });

const applyAssessed = (job: AssessableJob) => insertApplication(job, { matchScore: 640 });

const queuedIds = () => enqueueApplicationRanking.mock.calls.map(([id]) => String(id));

describe("assessing applications skipped for the monthly limit", () => {
  useTestDb();

  let tenantId: Types.ObjectId;

  beforeEach(async () => {
    enqueueApplicationRanking.mockClear();
    tenantId = new Types.ObjectId();
    await subscribe(tenantId);
  });

  describe("assessWaitingApplications", () => {
    it("queues the oldest waiting applications, as many as the allowance has left", async () => {
      await useAssessments(tenantId, 70);
      const job = await createJob(tenantId);
      const ids: Types.ObjectId[] = [];
      for (let i = 0; i < 40; i++) ids.push(await apply(job, { createdAt: new Date(Date.now() - (40 - i) * 1000) }));

      const result = await assessWaitingApplications(job);

      expect(result).toEqual({
        queued: 30,
        stillWaiting: 10,
        resetsAt: addMonths(PERIOD_START, 1).toISOString(),
      });
      expect(queuedIds()).toEqual(ids.slice(0, 30).map(String));
    });

    it("counts bought packs once the month is used up", async () => {
      await useAssessments(tenantId, 100);
      await BillingAssessmentPack.create({
        tenantId,
        checkoutId: new Types.ObjectId(),
        priceCode: BILLING_PRICE_CODE.AI_ASSESSMENTS_100,
        assessments: 100,
        remaining: 3,
        purchasedAt: new Date(),
      });
      const job = await createJob(tenantId);
      for (let i = 0; i < 5; i++) await apply(job);

      const result = await assessWaitingApplications(job);

      expect(result).toMatchObject({ queued: 3, stillWaiting: 2 });
    });

    it("queues them without moving the card and charges each one", async () => {
      const job = await createJob(tenantId);
      await apply(job);

      await assessWaitingApplications(job);

      expect(enqueueApplicationRanking).toHaveBeenCalledWith(expect.anything(), { charge: true, seedRank: false });
    });

    it("leaves out other jobs, assessed and deleted applications", async () => {
      const job = await createJob(tenantId);
      const otherJob = await createJob(tenantId);
      const waiting = await apply(job);
      await apply(otherJob);
      await applyAssessed(job);
      await apply(job, { deleteMarker: { status: true } });

      const result = await assessWaitingApplications(job);

      expect(result).toMatchObject({ queued: 1, stillWaiting: 0 });
      expect(queuedIds()).toEqual([String(waiting)]);
    });

    it("does nothing when nothing is waiting, even with the allowance used up", async () => {
      await useAssessments(tenantId, 100);
      const job = await createJob(tenantId);

      const result = await assessWaitingApplications(job);

      expect(result).toMatchObject({ queued: 0, stillWaiting: 0 });
      expect(enqueueApplicationRanking).not.toHaveBeenCalled();
    });

    it("refuses when applications are waiting and the allowance is used up", async () => {
      await useAssessments(tenantId, 100);
      const job = await createJob(tenantId);
      await apply(job);

      await expect(assessWaitingApplications(job)).rejects.toBeInstanceOf(PlanLimitException);
      expect(enqueueApplicationRanking).not.toHaveBeenCalled();
    });

    it("refuses a job that isn't open", async () => {
      const job = await createJob(tenantId, JOBS_STATUS_ENUMS.CLOSED);
      await apply(job);

      await expect(assessWaitingApplications(job)).rejects.toBeInstanceOf(BadRequestException);
      expect(enqueueApplicationRanking).not.toHaveBeenCalled();
    });
  });

  describe("assessApplication", () => {
    const load = async (id: Types.ObjectId) => (await Application.findById(id).lean())!;

    it("queues the application and says how many are still waiting", async () => {
      const job = await createJob(tenantId);
      const id = await apply(job);
      await apply(job);

      const result = await assessApplication(await load(id));

      expect(result).toMatchObject({ queued: 1, stillWaiting: 1 });
      expect(enqueueApplicationRanking).toHaveBeenCalledWith(id, { charge: true, seedRank: false });
    });

    it("refuses an application that was already assessed", async () => {
      const job = await createJob(tenantId);
      const id = await applyAssessed(job);

      await expect(assessApplication(await load(id))).rejects.toBeInstanceOf(ConflictException);
    });

    it("refuses when the allowance is used up", async () => {
      await useAssessments(tenantId, 100);
      const job = await createJob(tenantId);
      const id = await apply(job);

      await expect(assessApplication(await load(id))).rejects.toBeInstanceOf(PlanLimitException);
      expect(enqueueApplicationRanking).not.toHaveBeenCalled();
    });

    it("refuses an application to a job that isn't open", async () => {
      const job = await createJob(tenantId, JOBS_STATUS_ENUMS.CLOSED);
      const id = await apply(job);

      await expect(assessApplication(await load(id))).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("who can assess", () => {
    const OWN_TENANT = "64b000000000000000000001";
    const session = (type: ACCOUNT_TYPE_ENUMS, role?: USER_ROLE_ENUMS): ISession => ({
      user: { _id: "64a000000000000000000001", type, role },
      tenantId: type === ACCOUNT_TYPE_ENUMS.EMPLOYER ? OWN_TENANT : undefined,
    });
    const canAssess = (s: ISession, tenant: string) =>
      new ApplicationAbilityBuilder(s)
        .getAbility()
        .can(AbilityAction.Update, new ApplicationAuthZEntity({ tenantId: tenant }));

    it("lets any member of the employer's team assess", () => {
      expect(canAssess(session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.MEMBER), OWN_TENANT)).toBe(true);
    });

    it("stops other employers and candidates", () => {
      expect(canAssess(session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.MEMBER), "64b000000000000000000002")).toBe(
        false
      );
      expect(canAssess(session(ACCOUNT_TYPE_ENUMS.CANDIDATE), OWN_TENANT)).toBe(false);
    });
  });
});
