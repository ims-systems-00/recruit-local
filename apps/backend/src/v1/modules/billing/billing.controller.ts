import { StatusCodes } from "http-status-codes";
import { AbilityAction } from "@rl/types";
import { FeatureAbilityBuilder, FeatureAuthZEntity } from "@rl/authz";
import { ApiResponse } from "../../../common/helper/response/api-response";
import { ControllerParams } from "../../../common/helper/handle-controller";
import { ForbiddenException } from "../../../common/helper/errors/api-error";
import { getFeatureComparison, getPricing } from "./billing.pricing";
import { setFeatureStatus, toFeatureDto } from "./billing.features";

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
