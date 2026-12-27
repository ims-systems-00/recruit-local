import type { PlanLimitUsage } from '@rl/types';
import { AllowanceStatus, UsageAllowanceItem } from './types';

const statusFor = (remaining: number, total: number): AllowanceStatus => {
  if (remaining === 0) return 'none_left';
  if (remaining <= total * 0.1) return 'running_low';
  return 'enough_left';
};

const buyLabel = (canBuy: boolean) => (canBuy ? 'Buy more' : 'Ask your admin');

/** This month's AI assessments, or null when the plan has nothing to measure. */
export const monthlyAssessmentsCard = (
  { used, limit }: PlanLimitUsage,
  canBuy: boolean,
): UsageAllowanceItem | null => {
  // null is no cap, 0 is no plan
  if (!limit) return null;
  const remaining = Math.max(0, limit - used);
  return {
    id: 'ai-assessments',
    title: 'AI assessments',
    status: statusFor(remaining, limit),
    remaining,
    remainingUnit: 'Left',
    used,
    total: limit,
    usedLabel: `${used} of ${limit} used`,
    actionLabel: buyLabel(canBuy),
  };
};

/** Bought AI assessments, counted over the packs that still have some left. Pass buyHref where the buy dialog isn't on the page. */
export const extraAssessmentsCard = (
  { extraRemaining = 0, extraTotal = 0 }: PlanLimitUsage,
  canBuy: boolean,
  buyHref?: string,
): UsageAllowanceItem => ({
  id: 'extra-ai-assessments',
  title: 'Extra AI assessments',
  status: statusFor(extraRemaining, extraTotal),
  remaining: extraRemaining,
  remainingUnit: 'Left',
  used: extraTotal - extraRemaining,
  total: extraTotal,
  usedLabel:
    extraTotal > 0
      ? `${extraTotal - extraRemaining} of ${extraTotal} used`
      : 'None bought yet',
  actionLabel: buyLabel(canBuy),
  actionHref: canBuy ? buyHref : undefined,
});
