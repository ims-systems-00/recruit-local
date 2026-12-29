import { StatusCodes } from "http-status-codes";
import { AbilityAction } from "@rl/types";
import { FeatureAbilityBuilder, FeatureAuthZEntity } from "@rl/authz";
import { ApiResponse } from "../../../common/helper/response/api-response";
import { ControllerParams } from "../../../common/helper/handle-controller";
import { ForbiddenException } from "../../../common/helper/errors/api-error";
import { requireBillingTenant } from "./billing.access";
import * as pricingService from "./pricing.service";
import * as featureService from "./feature.service";
import * as checkoutService from "./checkout.service";
import * as subscriptionService from "./subscription.service";
import * as planChangeService from "./plan-change.service";
import * as addOnService from "./addon.service";
import * as limitsService from "./limits.service";

export const publicPricing = async (_params: ControllerParams) =>
  new ApiResponse({
    message: "Pricing retrieved.",
    statusCode: StatusCodes.OK,
    data: await pricingService.getPricing(),
    fieldName: "pricing",
  });

export const publicFeatureComparison = async (_params: ControllerParams) =>
  new ApiResponse({
    message: "Feature comparison retrieved.",
    statusCode: StatusCodes.OK,
    data: await pricingService.getFeatureComparison(),
    fieldName: "comparison",
  });

export const updateFeature = async ({ req }: ControllerParams) => {
  const ability = new FeatureAbilityBuilder(req.session).getAbility();
  if (!ability.can(AbilityAction.Update, new FeatureAuthZEntity({ key: req.params.key }))) {
    throw new ForbiddenException("Only platform admins can change feature status.");
  }

  const feature = await featureService.setFeatureStatus(req.params.key, req.body.status);

  return new ApiResponse({
    message: "Feature updated.",
    statusCode: StatusCodes.OK,
    data: featureService.toFeatureDto(feature),
    fieldName: "feature",
  });
};

export const checkoutQuote = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Checkout summary.",
    statusCode: StatusCodes.OK,
    data: await checkoutService.getQuote(req.body.priceCode, { tenantId, quantity: req.body.quantity }),
    fieldName: "quote",
  });
};

export const checkout = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Checkout started.",
    statusCode: StatusCodes.CREATED,
    data: await checkoutService.startCheckout({ tenantId, userId: req.session.user._id!, input: req.body }),
    fieldName: "checkout",
  });
};

export const checkoutStatus = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session, AbilityAction.Read);

  return new ApiResponse({
    message: "Checkout status.",
    statusCode: StatusCodes.OK,
    data: await checkoutService.getCheckoutStatus(tenantId, req.params.sessionId),
    fieldName: "checkout",
  });
};

export const billingOverview = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session, AbilityAction.Read);

  return new ApiResponse({
    message: "Billing overview.",
    statusCode: StatusCodes.OK,
    data: await subscriptionService.getOverview(tenantId),
    fieldName: "billing",
  });
};

export const invoices = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session, AbilityAction.Read);

  return new ApiResponse({
    message: "Invoices retrieved.",
    statusCode: StatusCodes.OK,
    data: await subscriptionService.listInvoices(tenantId),
    fieldName: "invoices",
  });
};

export const usage = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session, AbilityAction.Read);

  return new ApiResponse({
    message: "Plan usage retrieved.",
    statusCode: StatusCodes.OK,
    data: await limitsService.getUsage(tenantId),
    fieldName: "usage",
  });
};

export const invoice = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session, AbilityAction.Read);

  return new ApiResponse({
    message: "Invoice retrieved.",
    statusCode: StatusCodes.OK,
    data: await subscriptionService.getInvoice(tenantId, req.params.invoiceId),
    fieldName: "invoice",
  });
};

export const billingPortal = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Billing portal session created.",
    statusCode: StatusCodes.CREATED,
    data: await subscriptionService.createPortalSession(tenantId),
    fieldName: "portal",
  });
};

export const cancelSubscription = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Plan set to cancel.",
    statusCode: StatusCodes.OK,
    data: await subscriptionService.cancelSubscription(tenantId, req.body?.reason || null),
    fieldName: "cancellation",
  });
};

export const planChangePreview = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Plan change preview.",
    statusCode: StatusCodes.OK,
    data: await planChangeService.previewPlanChange(tenantId, req.body.priceCode),
    fieldName: "preview",
  });
};

export const changePlan = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Plan changed.",
    statusCode: StatusCodes.OK,
    data: await planChangeService.changePlan({ tenantId, userId: req.session.user._id!, input: req.body }),
    fieldName: "change",
  });
};

export const cancelPendingChange = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Scheduled plan change cancelled.",
    statusCode: StatusCodes.OK,
    data: await planChangeService.cancelPendingChange(tenantId),
    fieldName: "subscription",
  });
};

export const addOnPreview = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Add-on preview.",
    statusCode: StatusCodes.OK,
    data: await addOnService.previewAddOn(tenantId, req.body),
    fieldName: "preview",
  });
};

export const buyAddOn = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Add-on bought.",
    statusCode: StatusCodes.OK,
    data: await addOnService.buyAddOn({ tenantId, userId: req.session.user._id!, input: req.body }),
    fieldName: "purchase",
  });
};

export const setAddOnRenewal = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Add-on renewal updated.",
    statusCode: StatusCodes.OK,
    data: await addOnService.setAddOnRenewal({ tenantId, userId: req.session.user._id!, input: req.body }),
    fieldName: "subscription",
  });
};

export const keepSubscription = async ({ req }: ControllerParams) => {
  const tenantId = requireBillingTenant(req.session);

  return new ApiResponse({
    message: "Plan kept.",
    statusCode: StatusCodes.OK,
    data: await subscriptionService.keepSubscription(tenantId),
    fieldName: "subscription",
  });
};
