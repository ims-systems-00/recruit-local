import { FEATURE_STATUS, PLAN_TIER, PlanFeatureCell, PricingFeatureDto } from "@rl/types";
import { NotFoundException } from "../../../common/helper/errors/api-error";
import { Feature, IFeatureInput } from "../../../models/feature.model";
import { PLAN_LIMITS } from "./billing.config";

type FeatureLike = Pick<IFeatureInput, "key" | "label" | "description" | "category" | "status" | "limitKey" | "plans">;

export const listFeatures = () => Feature.find().sort({ sortOrder: 1, key: 1 }).lean();

export const planCell = (feature: FeatureLike, tier: PLAN_TIER): PlanFeatureCell => {
  if (feature.limitKey) {
    const limit = PLAN_LIMITS[tier][feature.limitKey];
    if (limit === 0) return { included: false, value: null };
    return { included: true, value: limit === null ? "Custom" : limit.toLocaleString("en-GB") };
  }

  const plan = feature.plans.find((p) => p.tier === tier);
  return { included: Boolean(plan), value: plan?.value ?? null };
};

export const toFeatureDto = (feature: FeatureLike): PricingFeatureDto => ({
  key: feature.key,
  label: feature.label,
  description: feature.description ?? null,
  category: feature.category ?? null,
  status: feature.status,
  actionable: feature.status === FEATURE_STATUS.LIVE,
});

export const liveFeatureKeys = async (tier: PLAN_TIER) => {
  const features = await Feature.find({ status: FEATURE_STATUS.LIVE }).sort({ sortOrder: 1, key: 1 }).lean();
  return features.filter((feature) => planCell(feature, tier).included).map((feature) => feature.key);
};

export const setFeatureStatus = async (key: string, status: FEATURE_STATUS) => {
  const feature = await Feature.findOneAndUpdate({ key }, { $set: { status } }, { new: true, runValidators: true });
  if (!feature) throw new NotFoundException(`Feature "${key}" not found.`);
  return feature;
};
