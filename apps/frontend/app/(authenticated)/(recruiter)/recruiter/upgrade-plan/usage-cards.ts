import type { PlanLimitUsage } from '@rl/types';
import {
  AllowanceStatus,
  AssessmentsAccess,
  UsageAllowanceItem,
} from './types';

const statusFor = (remaining: number, total: number): AllowanceStatus => {
  if (remaining === 0) return 'none_left';
  if (remaining <= total * 0.1) return 'running_low';
  return 'enough_left';
};

const actionFor = (
  access: AssessmentsAccess,
  buyLabel: string,
  buyHref?: string,
): Pick<UsageAllowanceItem, 'actionLabel' | 'actionHref'> => {
  if (access === 'buy') return { actionLabel: buyLabel, actionHref: buyHref };
  if (access === 'choose_plan') {
    return {
      actionLabel: 'Choose a plan',
      actionHref: '/recruiter/upgrade-plan/plans',
    };
  }
  return { actionLabel: 'Ask your admin' };
};

/** This month's AI assessments, or null when the plan has nothing to measure. */
export const monthlyAssessmentsCard = (
  { used, limit }: PlanLimitUsage,
  access: AssessmentsAccess,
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
    ...actionFor(access, 'Buy more'),
  };
};

/** Bought AI assessments, counted over the packs that still have some left. Pass buyHref where the buy dialog isn't on the page. */
export const extraAssessmentsCard = (
  { extraRemaining = 0, extraTotal = 0 }: PlanLimitUsage,
  access: AssessmentsAccess,
  buyHref?: string,
): UsageAllowanceItem => {
  const bought = extraTotal > 0;
  return {
    id: 'extra-ai-assessments',
    title: 'Extra AI assessments',
    status: bought ? statusFor(extraRemaining, extraTotal) : undefined,
    remaining: extraRemaining,
    remainingUnit: 'Left',
    used: extraTotal - extraRemaining,
    total: extraTotal,
    usedLabel: bought
      ? `${extraTotal - extraRemaining} of ${extraTotal} used`
      : 'None bought yet',
    ...actionFor(access, bought ? 'Buy more' : 'Buy', buyHref),
  };
};
