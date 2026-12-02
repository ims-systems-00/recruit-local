import Joi from "joi";
import { FEATURE_STATUS } from "@rl/types";

export const featureKeyParamsSchema = Joi.object({
  key: Joi.string()
    .pattern(/^[a-z0-9_]+$/)
    .max(60)
    .required()
    .label("Feature key"),
});

export const updateFeatureBodySchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(FEATURE_STATUS))
    .required()
    .label("Status"),
});
