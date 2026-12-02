import express from "express";
import { handleController } from "../../../common/helper";
import { parseBody, validate } from "../../../common/middlewares";
import {
  checkoutBodySchema,
  checkoutQuoteBodySchema,
  checkoutSessionParamsSchema,
  featureKeyParamsSchema,
  updateFeatureBodySchema,
} from "./billing.validation";
import { checkout, checkoutQuote, checkoutStatus, updateFeature } from "./billing.controller";

const router = express.Router();
const validateBody = validate("body");
const validateParams = validate("params");

router.post("/checkout/quote", validateBody(checkoutQuoteBodySchema), handleController(checkoutQuote));
router.post("/checkout", parseBody(checkoutBodySchema), handleController(checkout));
router.get("/checkout/:sessionId", validateParams(checkoutSessionParamsSchema), handleController(checkoutStatus));

router.patch(
  "/features/:key",
  validateParams(featureKeyParamsSchema),
  validateBody(updateFeatureBodySchema),
  handleController(updateFeature)
);

export default router;
