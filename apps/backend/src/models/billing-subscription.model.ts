import { Schema, model, Model, Types } from "mongoose";
import { BILLING_INTERVAL, BILLING_PRICE_CODE, BILLING_PRODUCT_CODE, PLAN_TIER, SUBSCRIPTION_STATUS } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

/** A downgrade waiting for the next renewal. */
export interface IPendingPlanChange {
  tier: PLAN_TIER;
  priceCode: BILLING_PRICE_CODE;
  priceVersion: number;
  effectiveAt: Date;
  stripeScheduleId?: string | null;
}

/** An add-on billed on the same Stripe subscription as the plan. */
export interface ISubscriptionAddOn {
  priceCode: BILLING_PRICE_CODE;
  priceVersion: number;
  quantity: number;
}

/** What's left of the add-ons from the next renewal. */
export interface IPendingAddOns {
  effectiveAt: Date;
  addOns: ISubscriptionAddOn[];
}

/** The renewal that was planned before an upgrade that isn't paid yet. */
export interface IHeldRenewal {
  /** The plan price it was planned on; it no longer applies once the plan has changed. */
  fromPriceId: string;
  planPriceId: string;
  addOns: Array<{ priceId: string; quantity: number }>;
  effectiveAt: Date;
}

export interface IBillingSubscriptionInput {
  tenantId: Types.ObjectId;
  tier: PLAN_TIER;
  productCode: BILLING_PRODUCT_CODE;
  priceCode: BILLING_PRICE_CODE;
  priceVersion: number;
  cataloguePriceId?: Types.ObjectId | null;
  interval: BILLING_INTERVAL;
  addOns?: ISubscriptionAddOn[];
  status: SUBSCRIPTION_STATUS;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  commitmentEndAt?: Date | null;
  cancelAtPeriodEnd?: boolean;
  /** When a cancelled plan actually ends; later than the period end if a commitment runs longer. */
  cancelAt?: Date | null;
  canceledAt?: Date | null;
  endedAt?: Date | null;
  pendingChange?: IPendingPlanChange | null;
  pendingAddOns?: IPendingAddOns | null;
  heldRenewal?: IHeldRenewal | null;
  pastDueAt?: Date | null;
  graceEndsAt?: Date | null;
  /** Grace-period days already emailed about, so the hourly sweep never repeats one. */
  graceRemindersSent?: number[];
  gracePausedNotifiedAt?: Date | null;
  stripeSubscriptionId: string;
  stripeCustomerId: string;
  stripePriceId?: string | null;
  /** When we last read this subscription from Stripe; older reads are never written over newer ones. */
  stripeSyncedAt?: Date | null;
}

export interface IBillingSubscriptionDoc extends IBillingSubscriptionInput, IBaseDoc {}

export interface IBillingSubscriptionModel extends Model<IBillingSubscriptionDoc> {}

const pendingChangeSchema = new Schema<IPendingPlanChange>(
  {
    tier: { type: String, enum: Object.values(PLAN_TIER), required: true },
    priceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), required: true },
    priceVersion: { type: Number, required: true, min: 1 },
    effectiveAt: { type: Date, required: true },
    stripeScheduleId: { type: String, default: null },
  },
  { _id: false }
);

const addOnSchema = new Schema<ISubscriptionAddOn>(
  {
    priceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), required: true },
    priceVersion: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const pendingAddOnsSchema = new Schema<IPendingAddOns>(
  {
    effectiveAt: { type: Date, required: true },
    addOns: { type: [addOnSchema], default: [] },
  },
  { _id: false }
);

const heldAddOnSchema = new Schema<IHeldRenewal["addOns"][number]>(
  {
    priceId: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const heldRenewalSchema = new Schema<IHeldRenewal>(
  {
    fromPriceId: { type: String, required: true },
    planPriceId: { type: String, required: true },
    addOns: { type: [heldAddOnSchema], default: [] },
    effectiveAt: { type: Date, required: true },
  },
  { _id: false }
);

/** Local mirror of a Stripe subscription. Only webhook handlers write to it. */
const billingSubscriptionSchema = new Schema<IBillingSubscriptionDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: modelNames.TENANT, required: true },
    tier: { type: String, enum: Object.values(PLAN_TIER), required: true },
    productCode: { type: String, enum: Object.values(BILLING_PRODUCT_CODE), required: true },
    priceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), required: true },
    priceVersion: { type: Number, required: true, min: 1 },
    cataloguePriceId: { type: Schema.Types.ObjectId, ref: modelNames.CATALOGUE_PRICE, default: null },
    interval: { type: String, enum: Object.values(BILLING_INTERVAL), required: true },
    addOns: { type: [addOnSchema], default: [] },
    status: { type: String, enum: Object.values(SUBSCRIPTION_STATUS), required: true },
    currentPeriodStart: { type: Date, default: null },
    currentPeriodEnd: { type: Date, default: null },
    commitmentEndAt: { type: Date, default: null },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    cancelAt: { type: Date, default: null },
    canceledAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    pendingChange: { type: pendingChangeSchema, default: null },
    pendingAddOns: { type: pendingAddOnsSchema, default: null },
    heldRenewal: { type: heldRenewalSchema, default: null },
    pastDueAt: { type: Date, default: null },
    graceEndsAt: { type: Date, default: null },
    graceRemindersSent: { type: [Number], default: [] },
    gracePausedNotifiedAt: { type: Date, default: null },
    stripeSubscriptionId: { type: String, required: true },
    stripeCustomerId: { type: String, required: true },
    stripePriceId: { type: String, default: null },
    stripeSyncedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

billingSubscriptionSchema.index({ stripeSubscriptionId: 1 }, { unique: true });
billingSubscriptionSchema.index({ tenantId: 1, status: 1 });
// grace-period sweep
billingSubscriptionSchema.index({ status: 1, graceEndsAt: 1 });

export const BillingSubscription = model<IBillingSubscriptionDoc, IBillingSubscriptionModel>(
  modelNames.BILLING_SUBSCRIPTION,
  billingSubscriptionSchema
);
