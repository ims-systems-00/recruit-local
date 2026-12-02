import { StatusCodes } from "http-status-codes";
import { AbilityAction } from "@rl/types";
import { FeatureAbilityBuilder, FeatureAuthZEntity } from "@rl/authz";
import { ApiResponse } from "../../../common/helper/response/api-response";
import { ControllerParams } from "../../../common/helper/handle-controller";
import { ForbiddenException } from "../../../common/helper/errors/api-error";
import { getFeatureComparison, getPricing } from "./billing.pricing";
import { setFeatureStatus, toFeatureDto } from "./billing.features";
import { getCheckoutStatus, getQuote, startCheckout } from "./billing.checkout";

export const checkoutQuote = async ({ req }: ControllerParams) =>
  new ApiResponse({
    message: "Checkout summary.",
    statusCode: StatusCodes.OK,
    data: await getQuote(req.session, req.body.priceCode),
    fieldName: "quote",
  });

export const checkout = async ({ req }: ControllerParams) =>
  new ApiResponse({
    message: "Checkout started.",
    statusCode: StatusCodes.CREATED,
    data: await startCheckout(req.session, req.body),
    fieldName: "checkout",
  });

export const checkoutStatus = async ({ req }: ControllerParams) =>
  new ApiResponse({
    message: "Checkout status.",
    statusCode: StatusCodes.OK,
    data: await getCheckoutStatus(req.session, req.params.sessionId),
    fieldName: "checkout",
  });

export const publicPricing = async (_params: ControllerParams) =>
  new ApiResponse({
    message: "Pricing retrieved.",
    statusCode: StatusCodes.OK,
    data: await getPricing(),
    fieldName: "pricing",
  });

export const publicFeatureComparison = async (_params: ControllerParams) =>
  new ApiResponse({
    message: "Feature comparison retrieved.",
    statusCode: StatusCodes.OK,
    data: await getFeatureComparison(),
    fieldName: "comparison",
  });

export const updateFeature = async ({ req }: ControllerParams) => {
  const ability = new FeatureAbilityBuilder(req.session).getAbility();
  if (!ability.can(AbilityAction.Update, new FeatureAuthZEntity({ key: req.params.key }))) {
    throw new ForbiddenException("Only platform admins can change feature status.");
  }

  const feature = await setFeatureStatus(req.params.key, req.body.status);

  return new ApiResponse({
    message: "Feature updated.",
    statusCode: StatusCodes.OK,
    data: toFeatureDto(feature),
    fieldName: "feature",
  });
};
