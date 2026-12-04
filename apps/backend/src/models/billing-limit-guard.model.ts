import { Schema, model, Model, Types } from "mongoose";
import { PlanLimitKey } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

export interface IBillingLimitGuardInput {
  tenantId: Types.ObjectId;
  key: PlanLimitKey;
  version: number;
}

export interface IBillingLimitGuardDoc extends IBillingLimitGuardInput, IBaseDoc {}

export interface IBillingLimitGuardModel extends Model<IBillingLimitGuardDoc> {}

// one per tenant and limit, written by every limit check so they don't race
const billingLimitGuardSchema = new Schema<IBillingLimitGuardDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: modelNames.TENANT, required: true },
    key: { type: String, required: true },
    version: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

billingLimitGuardSchema.index({ tenantId: 1, key: 1 }, { unique: true });

export const BillingLimitGuard = model<IBillingLimitGuardDoc, IBillingLimitGuardModel>(
  modelNames.BILLING_LIMIT_GUARD,
  billingLimitGuardSchema
);
