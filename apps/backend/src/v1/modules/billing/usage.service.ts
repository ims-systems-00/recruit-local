import { ClientSession, Types } from "mongoose";
import { PlanLimitKey } from "@rl/types";
import { BillingUsage } from "../../../models/billing-usage.model";
import { enforceLimit } from "./limits.service";
import { takeFromPack } from "./assessment-pack.service";

const AI_ASSESSMENTS: PlanLimitKey = "aiAssessmentsPerMonth";

/** Charges one AI assessment per application, monthly allowance first, then packs. Throws PlanLimitException once both are gone. */
export const chargeAiAssessment = async (
  tenantId: string | Types.ObjectId,
  applicationId: string | Types.ObjectId,
  { now = new Date() }: { now?: Date } = {}
) => {
  // a retried ranking was already paid for
  if (await BillingUsage.exists({ key: AI_ASSESSMENTS, applicationId })) return;

  const record = (session: ClientSession, packId: Types.ObjectId | null) =>
    BillingUsage.create([{ tenantId, key: AI_ASSESSMENTS, applicationId, usedAt: now, packId }], { session });

  await enforceLimit(tenantId, AI_ASSESSMENTS, (session) => record(session, null), {
    now,
    overLimit: async (session) => {
      const packId = await takeFromPack(tenantId, now, session);
      return packId ? record(session, packId) : null;
    },
  });
};
