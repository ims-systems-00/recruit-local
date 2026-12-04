import { ReasonPhrases, StatusCodes } from "http-status-codes";
import { BILLING_ERROR_CODE, PlanLimitErrorData } from "@rl/types";
import { ApiError } from "../../../common/helper/errors/api-error";

// the frontend turns this into an upgrade prompt
export class PlanLimitException extends ApiError {
  constructor(message: string, data: PlanLimitErrorData) {
    super(message, {
      httpStatusCode: StatusCodes.FORBIDDEN,
      httpReasonPhrase: ReasonPhrases.FORBIDDEN,
      errorCode: BILLING_ERROR_CODE.PLAN_LIMIT_REACHED,
      errorData: data,
    });
  }
}
