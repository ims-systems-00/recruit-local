import { Schema, model, Model, Types } from "mongoose";
import { BILLING_PRICE_CODE, PLAN_CHANGE_KIND, PLAN_TIER } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

export interface IBillingPlanChangeInput {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  kind: PLAN_CHANGE_KIND;
  fromTier: PLAN_TIER;
  fromPriceCode: BILLING_PRICE_CODE;
  fromPriceVersion: number;
  toTier: PLAN_TIER;
  toPriceCode: BILLING_PRICE_CODE;
  toPriceVersion: number;
  termsVersion: string;
  termsAcceptedAt: Date;
  effectiveAt: Date;
  stripeSubscriptionId: string;
  stripeScheduleId?: string | null;
}

export interface IBillingPlanChangeDoc extends IBillingPlanChangeInput, IBaseDoc {}

export interface IBillingPlanChangeModel extends Model<IBillingPlanChangeDoc> {}

/** Audit trail of plan changes, and where the terms accepted for each change are kept. */
const billingPlanChangeSchema = new Schema<IBillingPlanChangeDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: modelNames.TENANT, required: true },
    userId: { type: Schema.Types.ObjectId, ref: modelNames.USER, required: true },
    kind: { type: String, enum: Object.values(PLAN_CHANGE_KIND), required: true },
    fromTier: { type: String, enum: Object.values(PLAN_TIER), required: true },
    fromPriceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), required: true },
    fromPriceVersion: { type: Number, required: true, min: 1 },
    toTier: { type: String, enum: Object.values(PLAN_TIER), required: true },
    toPriceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), required: true },
    toPriceVersion: { type: Number, required: true, min: 1 },
    termsVersion: { type: String, required: true },
    termsAcceptedAt: { type: Date, required: true },
    effectiveAt: { type: Date, required: true },
    stripeSubscriptionId: { type: String, required: true },
    stripeScheduleId: { type: String, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

billingPlanChangeSchema.index({ tenantId: 1, createdAt: -1 });

export const BillingPlanChange = model<IBillingPlanChangeDoc, IBillingPlanChangeModel>(
  modelNames.BILLING_PLAN_CHANGE,
  billingPlanChangeSchema
);
