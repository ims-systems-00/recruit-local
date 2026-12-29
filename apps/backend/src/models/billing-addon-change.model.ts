import { Schema, model, Model, Types } from "mongoose";
import { BILLING_PRICE_CODE } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

export interface IBillingAddOnChangeInput {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  priceCode: BILLING_PRICE_CODE;
  priceVersion: number;
  fromQuantity: number;
  toQuantity: number;
  /** Null for removals, which don't ask for the terms again. */
  termsVersion?: string | null;
  termsAcceptedAt?: Date | null;
  effectiveAt: Date;
  stripeSubscriptionId: string;
}

export interface IBillingAddOnChangeDoc extends IBillingAddOnChangeInput, IBaseDoc {}

export interface IBillingAddOnChangeModel extends Model<IBillingAddOnChangeDoc> {}

/** Audit trail of add-on changes, and where the terms accepted for each one are kept. */
const billingAddOnChangeSchema = new Schema<IBillingAddOnChangeDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: modelNames.TENANT, required: true },
    userId: { type: Schema.Types.ObjectId, ref: modelNames.USER, required: true },
    priceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), required: true },
    priceVersion: { type: Number, required: true, min: 1 },
    fromQuantity: { type: Number, required: true, min: 0 },
    toQuantity: { type: Number, required: true, min: 0 },
    termsVersion: { type: String, default: null },
    termsAcceptedAt: { type: Date, default: null },
    effectiveAt: { type: Date, required: true },
    stripeSubscriptionId: { type: String, required: true },
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

billingAddOnChangeSchema.index({ tenantId: 1, createdAt: -1 });

export const BillingAddOnChange = model<IBillingAddOnChangeDoc, IBillingAddOnChangeModel>(
  modelNames.BILLING_ADDON_CHANGE,
  billingAddOnChangeSchema
);
