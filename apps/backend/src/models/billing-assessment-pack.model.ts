import { Schema, model, Model, Types } from "mongoose";
import { BILLING_PRICE_CODE } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

export interface IBillingAssessmentPackInput {
  tenantId: Types.ObjectId;
  /** The paid checkout this pack came from; one pack per checkout. */
  checkoutId: Types.ObjectId;
  priceCode: BILLING_PRICE_CODE;
  /** Assessments bought, across every pack in the checkout. */
  assessments: number;
  remaining: number;
  purchasedAt: Date;
  /** Null = never expires. */
  expiresAt: Date | null;
}

export interface IBillingAssessmentPackDoc extends IBillingAssessmentPackInput, IBaseDoc {}

export interface IBillingAssessmentPackModel extends Model<IBillingAssessmentPackDoc> {}

/** Extra AI assessments a tenant bought, used once the monthly allowance runs out. */
const billingAssessmentPackSchema = new Schema<IBillingAssessmentPackDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: modelNames.TENANT, required: true },
    checkoutId: { type: Schema.Types.ObjectId, ref: modelNames.BILLING_CHECKOUT, required: true },
    priceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), required: true },
    assessments: { type: Number, required: true, min: 1 },
    remaining: { type: Number, required: true, min: 0 },
    purchasedAt: { type: Date, required: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

billingAssessmentPackSchema.index({ checkoutId: 1 }, { unique: true });
// matches the oldest-first sort when a pack is used
billingAssessmentPackSchema.index({ tenantId: 1, purchasedAt: 1, _id: 1 });

export const BillingAssessmentPack = model<IBillingAssessmentPackDoc, IBillingAssessmentPackModel>(
  modelNames.BILLING_ASSESSMENT_PACK,
  billingAssessmentPackSchema
);
