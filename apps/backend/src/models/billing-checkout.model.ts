import { Schema, model, Model, Types } from "mongoose";
import { BILLING_PRICE_CODE, CHECKOUT_STATUS } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

export interface IBillingCheckoutInput {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  priceCode: BILLING_PRICE_CODE;
  priceVersion: number;
  cataloguePriceId: Types.ObjectId;
  termsVersion: string;
  termsAcceptedAt: Date;
  status: CHECKOUT_STATUS;
  /** Checkout session id, or the subscription id when billed by invoice. */
  stripeSessionId: string;
  /** How many of the price were bought, e.g. 3 packs of 100. */
  quantity?: number;
  /** Where this purchase took the Single pass; set once, when it's paid. */
  passEndsAt?: Date | null;
}

export interface IBillingCheckoutDoc extends IBillingCheckoutInput, IBaseDoc {}

export interface IBillingCheckoutModel extends Model<IBillingCheckoutDoc> {}

/** Records who started a checkout and which terms version they accepted. */
const billingCheckoutSchema = new Schema<IBillingCheckoutDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: modelNames.TENANT, required: true },
    userId: { type: Schema.Types.ObjectId, ref: modelNames.USER, required: true },
    priceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), required: true },
    priceVersion: { type: Number, required: true, min: 1 },
    cataloguePriceId: { type: Schema.Types.ObjectId, ref: modelNames.CATALOGUE_PRICE, required: true },
    termsVersion: { type: String, required: true },
    termsAcceptedAt: { type: Date, required: true },
    status: { type: String, enum: Object.values(CHECKOUT_STATUS), required: true, default: CHECKOUT_STATUS.OPEN },
    stripeSessionId: { type: String, required: true },
    quantity: { type: Number, default: 1, min: 1 },
    passEndsAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

billingCheckoutSchema.index({ stripeSessionId: 1 }, { unique: true });
billingCheckoutSchema.index({ tenantId: 1, createdAt: -1 });

export const BillingCheckout = model<IBillingCheckoutDoc, IBillingCheckoutModel>(
  modelNames.BILLING_CHECKOUT,
  billingCheckoutSchema
);
