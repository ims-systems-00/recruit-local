import { Schema, model, Model, Types } from "mongoose";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

export interface IBillingAccountInput {
  tenantId: Types.ObjectId;
  stripeCustomerId?: string | null;
  // TODO(TBD-13): who approves invoice/bank-transfer billing, and how
  invoiceBillingApproved?: boolean;
}

export interface IBillingAccountDoc extends IBillingAccountInput, IBaseDoc {}

export interface IBillingAccountModel extends Model<IBillingAccountDoc> {}

const billingAccountSchema = new Schema<IBillingAccountDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: modelNames.TENANT, required: true },
    stripeCustomerId: { type: String, default: null },
    invoiceBillingApproved: { type: Boolean, default: false },
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

billingAccountSchema.index({ tenantId: 1 }, { unique: true });
billingAccountSchema.index(
  { stripeCustomerId: 1 },
  { unique: true, partialFilterExpression: { stripeCustomerId: { $type: "string" } } }
);

export const BillingAccount = model<IBillingAccountDoc, IBillingAccountModel>(
  modelNames.BILLING_ACCOUNT,
  billingAccountSchema
);
