import {
  BILLING_PRICE_CODE,
  type PlanLimitUsage,
  type SubscriptionDto,
} from '@rl/types';
import {
  AllowanceStatus,
  BuyAccess,
  UsageAllowanceItem,
} from './types';

const statusFor = (remaining: number, total: number): AllowanceStatus => {
  if (remaining === 0) return 'none_left';
  if (remaining <= total * 0.1) return 'running_low';
  return 'enough_left';
};

export const buyAction = (
  access: BuyAccess,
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
  access: BuyAccess,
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
    ...buyAction(access, 'Buy more'),
  };
};

/** Bought AI assessments, counted over the packs that still have some left. Pass buyHref where the buy dialog isn't on the page. */
export const extraAssessmentsCard = (
  { extraRemaining = 0, extraTotal = 0 }: PlanLimitUsage,
  access: BuyAccess,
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
    ...buyAction(access, bought ? 'Buy more' : 'Buy', buyHref),
  };
};

export const SLOT_PRICE_CODE = BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL;

export const slotCount = (addOns: SubscriptionDto['addOns'] = []) =>
  addOns.find(({ priceCode }) => priceCode === SLOT_PRICE_CODE)?.quantity ?? 0;

/** Live vacancies against the whole limit, or null when there's nothing to measure. */
export const liveVacanciesCard = (
  { used, limit }: PlanLimitUsage,
  slots: number,
): UsageAllowanceItem | null => {
  if (!limit) return null;
  const remaining = Math.max(0, limit - used);
  return {
    id: 'live-vacancies',
    title: 'Live vacancies',
    status: statusFor(remaining, limit),
    remaining,
    remainingUnit: 'Left',
    used,
    total: limit,
    usedLabel: slots
      ? `${used} of ${limit} used, extra slots included`
      : `${used} of ${limit} used`,
    actionLabel: 'Post Job',
    actionHref: '/recruiter/jobs',
  };
};

/** Bought slots, which fill up after the plan's own. Null when the plan has no cap. */
export const extraSlotsCard = (
  { used, limit }: PlanLimitUsage,
  slots: number,
  access: BuyAccess,
  buyHref?: string,
): UsageAllowanceItem | null => {
  if (limit === null) return null;
  const remaining = Math.min(slots, Math.max(0, limit - used));
  return {
    id: 'extra-live-slot',
    title: 'Extra Live slots',
    status: slots ? statusFor(remaining, slots) : undefined,
    remaining,
    remainingUnit: 'Left',
    used: slots - remaining,
    total: slots,
    usedLabel: slots
      ? `${slots - remaining} of ${slots} used`
      : 'None bought yet',
    ...buyAction(access, slots ? 'Buy more' : 'Buy', buyHref),
  };
};
