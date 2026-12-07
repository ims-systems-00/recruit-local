import { Schema, model, Model } from "mongoose";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

export interface IStripeEventInput {
  eventId: string;
  type: string;
  livemode: boolean;
  stripeCreatedAt: Date;
}

export interface IStripeEventDoc extends IStripeEventInput, IBaseDoc {}

export interface IStripeEventModel extends Model<IStripeEventDoc> {}

/** Every webhook event we've processed. Written in the same transaction as the handler, so a duplicate is skipped. */
const stripeEventSchema = new Schema<IStripeEventDoc>(
  {
    eventId: { type: String, required: true },
    type: { type: String, required: true },
    livemode: { type: Boolean, required: true },
    stripeCreatedAt: { type: Date, required: true },
  },
  { timestamps: true }
);

stripeEventSchema.index({ eventId: 1 }, { unique: true });

export const StripeEvent = model<IStripeEventDoc, IStripeEventModel>(modelNames.STRIPE_EVENT, stripeEventSchema);
