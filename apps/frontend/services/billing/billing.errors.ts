import { BILLING_ERROR_CODE, type PlanLimitErrorData } from '@rl/types';

/** The upgrade prompt's numbers when a request failed on a plan limit, otherwise null. */
export function planLimitFrom(response: {
  success: boolean;
  code?: string;
  data?: unknown;
}): PlanLimitErrorData | null {
  if (response.success || response.code !== BILLING_ERROR_CODE.PLAN_LIMIT_REACHED) {
    return null;
  }
  return response.data as PlanLimitErrorData;
}
