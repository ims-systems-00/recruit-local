import express from "express";
import { handleController } from "../../../common/helper";
import { parseBody, validate } from "../../../common/middlewares";
import {
  addOnPreviewBodySchema,
  addOnPurchaseBodySchema,
  addOnRenewalBodySchema,
  cancelSubscriptionBodySchema,
  checkoutBodySchema,
  checkoutQuoteBodySchema,
  checkoutSessionParamsSchema,
  featureKeyParamsSchema,
  invoiceParamsSchema,
  planChangeBodySchema,
  planChangePreviewBodySchema,
  updateFeatureBodySchema,
} from "./billing.validation";
import {
  addOnPreview,
  billingOverview,
  billingPortal,
  buyAddOn,
  cancelPendingChange,
  cancelSubscription,
  changePlan,
  checkout,
  checkoutQuote,
  checkoutStatus,
  invoice,
  invoices,
  keepSubscription,
  planChangePreview,
  setAddOnRenewal,
  updateFeature,
  usage,
} from "./billing.controller";

const router = express.Router();
const validateBody = validate("body");
const validateParams = validate("params");

router.post("/checkout/quote", validateBody(checkoutQuoteBodySchema), handleController(checkoutQuote));
router.post("/checkout", parseBody(checkoutBodySchema), handleController(checkout));
router.get("/checkout/:sessionId", validateParams(checkoutSessionParamsSchema), handleController(checkoutStatus));

router.get("/subscription", handleController(billingOverview));
router.post("/subscription/cancel", parseBody(cancelSubscriptionBodySchema), handleController(cancelSubscription));
router.post("/subscription/keep", handleController(keepSubscription));
router.post(
  "/subscription/change/preview",
  validateBody(planChangePreviewBodySchema),
  handleController(planChangePreview)
);
router.post("/subscription/change", parseBody(planChangeBodySchema), handleController(changePlan));
router.delete("/subscription/pending-change", handleController(cancelPendingChange));
router.post("/subscription/add-ons/preview", validateBody(addOnPreviewBodySchema), handleController(addOnPreview));
router.post("/subscription/add-ons", parseBody(addOnPurchaseBodySchema), handleController(buyAddOn));
router.put("/subscription/add-ons/renewal", parseBody(addOnRenewalBodySchema), handleController(setAddOnRenewal));
router.get("/usage", handleController(usage));
router.get("/invoices", handleController(invoices));
router.get("/invoices/:invoiceId", validateParams(invoiceParamsSchema), handleController(invoice));
router.post("/portal", handleController(billingPortal));

router.patch(
  "/features/:key",
  validateParams(featureKeyParamsSchema),
  validateBody(updateFeatureBodySchema),
  handleController(updateFeature)
);

export default router;
