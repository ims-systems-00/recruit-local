import { Schema, model, Model, Types } from "mongoose";
import { PlanLimitKey } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

export interface IBillingUsageInput {
  tenantId: Types.ObjectId;
  key: PlanLimitKey;
  applicationId: Types.ObjectId;
  usedAt: Date;
  /** The bought pack that paid for it; null when the monthly allowance did. */
  packId?: Types.ObjectId | null;
}

export interface IBillingUsageDoc extends IBillingUsageInput, IBaseDoc {}

export interface IBillingUsageModel extends Model<IBillingUsageDoc> {}

// one row per unit of a monthly allowance used, e.g. one AI assessment
const billingUsageSchema = new Schema<IBillingUsageDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: modelNames.TENANT, required: true },
    key: { type: String, required: true },
    applicationId: { type: Schema.Types.ObjectId, ref: modelNames.APPLICATION, required: true },
    usedAt: { type: Date, required: true },
    packId: { type: Schema.Types.ObjectId, ref: modelNames.BILLING_ASSESSMENT_PACK, default: null },
  },
  { timestamps: true }
);

// an application is only ever charged once, even when the worker retries
billingUsageSchema.index({ key: 1, applicationId: 1 }, { unique: true });
billingUsageSchema.index({ tenantId: 1, key: 1, usedAt: 1 });

export const BillingUsage = model<IBillingUsageDoc, IBillingUsageModel>(modelNames.BILLING_USAGE, billingUsageSchema);
