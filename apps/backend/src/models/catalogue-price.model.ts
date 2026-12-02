import { Schema, model, Model } from "mongoose";
import { BILLING_INTERVAL, BILLING_PRICE_CODE, BILLING_PRODUCT_CODE, CATALOGUE_PRICE_STATUS, PLAN_TIER } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";
import { penceField } from "./schema/money.schema";

export interface ICataloguePriceInput {
  productCode: BILLING_PRODUCT_CODE;
  priceCode: BILLING_PRICE_CODE;
  /** Null for products that aren't a plan, e.g. the single advert. */
  tier?: PLAN_TIER | null;
  version: number;
  currency: string;
  /** Net of VAT, in pence. */
  unitAmount: number;
  taxCode: string;
  interval: BILLING_INTERVAL;
  minimumTermMonths: number;
  status: CATALOGUE_PRICE_STATUS;
  effectiveFrom?: Date | null;
  effectiveTo?: Date | null;
  stripeProductId?: string | null;
  stripePriceId?: string | null;
}

export interface ICataloguePriceDoc extends ICataloguePriceInput, IBaseDoc {}

export interface ICataloguePriceModel extends Model<ICataloguePriceDoc> {}

/** One document per price version. A price change adds a version; old versions stay for grandfathered subscribers. */
const cataloguePriceSchema = new Schema<ICataloguePriceDoc>(
  {
    productCode: { type: String, enum: Object.values(BILLING_PRODUCT_CODE), required: true },
    priceCode: { type: String, enum: Object.values(BILLING_PRICE_CODE), required: true },
    tier: { type: String, enum: Object.values(PLAN_TIER), default: null },
    version: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, lowercase: true, default: "gbp" },
    unitAmount: penceField(),
    taxCode: { type: String, required: true },
    interval: { type: String, enum: Object.values(BILLING_INTERVAL), required: true },
    minimumTermMonths: { type: Number, required: true, min: 0, default: 0 },
    status: {
      type: String,
      enum: Object.values(CATALOGUE_PRICE_STATUS),
      required: true,
      default: CATALOGUE_PRICE_STATUS.DRAFT,
    },
    effectiveFrom: { type: Date, default: null },
    effectiveTo: { type: Date, default: null },
    stripeProductId: { type: String, default: null },
    stripePriceId: { type: String, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

cataloguePriceSchema.index({ priceCode: 1, version: 1 }, { unique: true });
// only one active version per price code
cataloguePriceSchema.index(
  { priceCode: 1 },
  { unique: true, partialFilterExpression: { status: CATALOGUE_PRICE_STATUS.ACTIVE } }
);
cataloguePriceSchema.index(
  { stripePriceId: 1 },
  { unique: true, partialFilterExpression: { stripePriceId: { $type: "string" } } }
);

export const CataloguePrice = model<ICataloguePriceDoc, ICataloguePriceModel>(
  modelNames.CATALOGUE_PRICE,
  cataloguePriceSchema
);
