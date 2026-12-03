import { Schema, model, Model } from "mongoose";
import { FEATURE_STATUS, PLAN_TIER, PlanLimits } from "@rl/types";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";

/** A plan the feature shows a cell for, with an optional display value such as "30 min". */
export interface IFeaturePlan {
  tier: PLAN_TIER;
  value?: string | null;
  /** False for a cell like "Paid": shown, but not part of the plan. */
  included?: boolean;
}

export interface IFeatureInput {
  key: string;
  label: string;
  description?: string | null;
  category?: string | null;
  status: FEATURE_STATUS;
  /** For features whose per-plan value comes from the plan limits, which then win over plans. */
  limitKey?: keyof PlanLimits | null;
  plans: IFeaturePlan[];
  sortOrder: number;
}

const LIMIT_KEYS: Array<keyof PlanLimits> = [
  "liveJobs",
  "users",
  "locations",
  "aiAssessmentsPerMonth",
  "featuredCreditsPerMonth",
];

export interface IFeatureDoc extends IFeatureInput, IBaseDoc {}

export interface IFeatureModel extends Model<IFeatureDoc> {}

const featurePlanSchema = new Schema<IFeaturePlan>(
  {
    tier: { type: String, enum: Object.values(PLAN_TIER), required: true },
    value: { type: String, default: null },
    included: { type: Boolean, default: true },
  },
  { _id: false }
);

/** Feature registry read by the pricing and comparison APIs. Admins flip status without a release. */
const featureSchema = new Schema<IFeatureDoc>(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true },
    description: { type: String, default: null },
    category: { type: String, default: null },
    status: {
      type: String,
      enum: Object.values(FEATURE_STATUS),
      required: true,
      default: FEATURE_STATUS.COMING_SOON,
    },
    limitKey: { type: String, enum: LIMIT_KEYS, default: null },
    plans: { type: [featurePlanSchema], default: [] },
    sortOrder: { type: Number, required: true, default: 0 },
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

featureSchema.index({ key: 1 }, { unique: true });

export const Feature = model<IFeatureDoc, IFeatureModel>(modelNames.FEATURE, featureSchema);
