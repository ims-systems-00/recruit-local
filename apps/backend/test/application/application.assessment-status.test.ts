import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";
import { AbilityAction, ACCOUNT_TYPE_ENUMS, APPLICATION_ASSESSMENT_STATUS_ENUMS, ISession, USER_ROLE_ENUMS } from "@rl/types";
import { ApplicationAbilityBuilder, ApplicationAuthZEntity } from "@rl/authz";
import { useTestDb } from "../helpers/db";
import { Application } from "../../src/models/application.model";
import { buildListQuery } from "../../src/common/query";
import { getOverview } from "../../src/v1/modules/application/application.service";
import { applicationListQuerySpec } from "../../src/v1/modules/application/application.query";
import { listQuerySchema } from "../../src/v1/modules/application/application.validation";

// the service imports the job queues, keep them off redis
vi.mock("../../src/.config/ioredis", () => ({ redisConnection: { options: {} }, redisOptions: {}, REDIS_KEY_PREFIX: "rl:" }));
vi.mock("bullmq", () => {
  class Stub {
    on() {}
    add() {}
  }
  return { Queue: Stub, Worker: Stub, QueueEvents: Stub, Job: Stub };
});

const TENANT = "64b000000000000000000001";
const LIMIT_REACHED = APPLICATION_ASSESSMENT_STATUS_ENUMS.LIMIT_REACHED;

const session = (type: ACCOUNT_TYPE_ENUMS, role?: USER_ROLE_ENUMS): ISession => ({
  user: { _id: "64a000000000000000000001", type, role },
  tenantId: type === ACCOUNT_TYPE_ENUMS.EMPLOYER ? TENANT : undefined,
});

const canReadStatus = (s: ISession) =>
  new ApplicationAbilityBuilder(s).getAbility().can(AbilityAction.Read, ApplicationAuthZEntity, "assessmentStatus");

describe("application assessment status", () => {
  describe("who can read it", () => {
    it("is readable by the employer", () => {
      expect(canReadStatus(session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.MEMBER))).toBe(true);
    });

    it("is hidden from the candidate", () => {
      expect(canReadStatus(session(ACCOUNT_TYPE_ENUMS.CANDIDATE))).toBe(false);
    });
  });

  describe("list filter", () => {
    it("accepts a bare status or an in-list", () => {
      expect(listQuerySchema.validate({ assessmentStatus: LIMIT_REACHED }).error).toBeUndefined();
      expect(listQuerySchema.validate({ assessmentStatus: { in: [LIMIT_REACHED] } }).error).toBeUndefined();
    });

    it("rejects an unknown status", () => {
      expect(listQuerySchema.validate({ assessmentStatus: "nope" }).error).toBeDefined();
    });

    it("filters on the status", () => {
      const { filter } = buildListQuery({ assessmentStatus: { in: [LIMIT_REACHED] } }, applicationListQuerySpec);
      expect(filter).toMatchObject({ assessmentStatus: { $in: [LIMIT_REACHED] } });
    });
  });

  describe("overview count", () => {
    useTestDb();

    const jobId = new Types.ObjectId();
    // raw inserts skip the reference plugin, and ID is unique
    let nextId = 1;

    const insert = (extra: Record<string, unknown> = {}) =>
      Application.collection.insertOne({
        ID: nextId++,
        tenantId: new Types.ObjectId(TENANT),
        jobId,
        matchScore: 0,
        appliedAt: new Date(),
        ...extra,
      });

    const overview = (includeNotAssessed: boolean) =>
      getOverview({
        query: { jobId: String(jobId) },
        jobId: String(jobId),
        range: "week",
        tz: "UTC",
        statusQuery: null,
        includeMatchScore: true,
        includeNotAssessed,
      });

    it("counts the job's applications that weren't assessed", async () => {
      await insert({ assessmentStatus: LIMIT_REACHED });
      await insert({ assessmentStatus: LIMIT_REACHED });
      await insert({ matchScore: 640 });
      await insert({ assessmentStatus: LIMIT_REACHED, jobId: new Types.ObjectId() });
      await insert({ assessmentStatus: LIMIT_REACHED, deleteMarker: { status: true } });

      const { notAssessed, totals } = await overview(true);

      expect(notAssessed).toBe(2);
      expect(totals.total).toBe(3);
    });

    it("keeps applications that weren't assessed out of the match bands", async () => {
      await insert({ assessmentStatus: LIMIT_REACHED });
      await insert({ matchScore: 0 });

      expect((await overview(true)).matchScore).toEqual({ strong: 0, good: 0, weak: 1 });
    });

    it("leaves the count out when the caller can't read the status", async () => {
      await insert({ assessmentStatus: LIMIT_REACHED });

      expect((await overview(false)).notAssessed).toBeNull();
    });
  });
});
