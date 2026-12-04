import type { NextFunction, Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BILLING_ERROR_CODE, PLAN_TIER, PlanLimitErrorData } from "@rl/types";
import { ForbiddenException } from "../../src/common/helper/errors/api-error";
import { globalErrorHandler } from "../../src/common/helper/errors/global-error-handler";
import { PlanLimitException } from "../../src/v1/modules/billing/billing.errors";

const LIMIT: PlanLimitErrorData = { key: "liveJobs", tier: PLAN_TIER.BRONZE, used: 3, limit: 3 };

const respond = (error: Error) => {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  globalErrorHandler(error, {} as Request, res as unknown as Response, vi.fn() as NextFunction);
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
};

describe("globalErrorHandler", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["production", "development"])("sends a plan limit's code and data in %s", (env) => {
    vi.stubEnv("NODE_ENV", env);

    const { status, body } = respond(new PlanLimitException("Your Bronze plan allows 3 live vacancies.", LIMIT));

    expect(status).toBe(403);
    expect(body).toMatchObject({
      message: "Your Bronze plan allows 3 live vacancies.",
      code: BILLING_ERROR_CODE.PLAN_LIMIT_REACHED,
      data: LIMIT,
    });
  });

  it("sends no code or data for an ordinary error", () => {
    vi.stubEnv("NODE_ENV", "production");

    const { status, body } = respond(new ForbiddenException("Nope."));

    expect(status).toBe(403);
    expect(body).toEqual({ status: "error", message: "Nope." });
  });
});
