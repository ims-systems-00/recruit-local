import { Schema, model, Model, Types } from "mongoose";
import { BILLING_PRICE_CODE, PAYMENT_STATUS, PAYMENT_TYPE } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";
import { penceField } from "./schema/money.schema";

export interface IPaymentRefund {
  stripeRefundId: string;
  amount: number;
  reason?: string | null;
  refundedAt: Date;
}

export interface IPaymentInput {
  tenantId: Types.ObjectId;
  type: PAYMENT_TYPE;
  status: PAYMENT_STATUS;
  currency: string;
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
  refundedAmount?: number;
  // TODO(TBD-09): refund policy; refunds are only recorded for now
  refunds?: IPaymentRefund[];
  priceCode?: BILLING_PRICE_CODE | null;
  priceVersion?: number | null;
  subscriptionId?: Types.ObjectId | null;
  paidAt?: Date | null;
  stripeInvoiceId?: string | null;
  stripePaymentIntentId?: string | null;
  stripeChargeId?: string | null;
  stripeCheckoutSessionId?: string | null;
  stripeSubscriptionId?: string | null;
}

export interface IPaymentDoc extends IPaymentInput, IBaseDoc {}

export interface IPaymentModel extends Model<IPaymentDoc> {}

const paymentRefundSchema = new Schema<IPaymentRefund>(
  {
    stripeRefundId: { type: String, required: true },
    amount: penceField(),
    reason: { type: String, default: null },
    refundedAt: { type: Date, required: true },
  },
  { _id: false }
);

/** One row per Stripe invoice, kept for finance reporting. Amounts in pence. */
const paymentSchema = new Schema<IPaymentDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: modelNames.TENANT, required: true },
    type: { type: String, enum: Object.values(PAYMENT_TYPE), required: true },
    status: { type: String, enum: Object.values(PAYMENT_STATUS), required: true },
    currency: { type: String, required: true, lowercase: true },
    netAmount: penceField(),
    taxAmount: penceField(),
    grossAmount: penceField(),
    refundedAmount: { ...penceField(false), default: 0 },
    refunds: { type: [paymentRefundSchema], default: [] },
    priceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), default: null },
    priceVersion: { type: Number, default: null },
    subscriptionId: { type: Schema.Types.ObjectId, ref: modelNames.BILLING_SUBSCRIPTION, default: null },
    paidAt: { type: Date, default: null },
    stripeInvoiceId: { type: String, default: null },
    stripePaymentIntentId: { type: String, default: null },
    stripeChargeId: { type: String, default: null },
    stripeCheckoutSessionId: { type: String, default: null },
    stripeSubscriptionId: { type: String, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

paymentSchema.index(
  { stripeInvoiceId: 1 },
  { unique: true, partialFilterExpression: { stripeInvoiceId: { $type: "string" } } }
);
paymentSchema.index(
  { stripePaymentIntentId: 1 },
  { unique: true, partialFilterExpression: { stripePaymentIntentId: { $type: "string" } } }
);
paymentSchema.index({ stripeChargeId: 1 });
paymentSchema.index({ tenantId: 1, createdAt: -1 });

export const Payment = model<IPaymentDoc, IPaymentModel>(modelNames.PAYMENT, paymentSchema);
