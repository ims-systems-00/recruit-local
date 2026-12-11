import { Types } from "mongoose";
import { PlanLimitKey } from "@rl/types";
import { BillingUsage } from "../../../models/billing-usage.model";
import { enforceLimit } from "./limits.service";

const AI_ASSESSMENTS: PlanLimitKey = "aiAssessmentsPerMonth";

/** Charges one AI assessment per application. Throws PlanLimitException when the month's allowance is used up. */
export const chargeAiAssessment = async (
  tenantId: string | Types.ObjectId,
  applicationId: string | Types.ObjectId,
  { now = new Date() }: { now?: Date } = {}
) => {
  // a retried ranking was already paid for
  if (await BillingUsage.exists({ key: AI_ASSESSMENTS, applicationId })) return;

  await enforceLimit(
    tenantId,
    AI_ASSESSMENTS,
    (session) => BillingUsage.create([{ tenantId, key: AI_ASSESSMENTS, applicationId, usedAt: now }], { session }),
    { now }
  );
};
