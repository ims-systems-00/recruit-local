import express from "express";
import { handleController } from "../../../common/helper";
import { validate } from "../../../common/middlewares";
import { featureKeyParamsSchema, updateFeatureBodySchema } from "./billing.validation";
import { updateFeature } from "./billing.controller";

const router = express.Router();
const validateBody = validate("body");
const validateParams = validate("params");

router.patch(
  "/features/:key",
  validateParams(featureKeyParamsSchema),
  validateBody(updateFeatureBodySchema),
  handleController(updateFeature)
);

export default router;
