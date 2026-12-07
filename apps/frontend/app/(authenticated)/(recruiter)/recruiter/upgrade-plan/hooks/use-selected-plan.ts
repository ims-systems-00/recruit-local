'use client';

import { PLAN_TIER } from '@rl/types';
import { usePricing } from '@/services/billing';
import { useUpgradePlan } from '../context/upgrade-plan-context';
import { PlanId } from '../types';

export const PLAN_ID_BY_TIER: Partial<Record<PLAN_TIER, PlanId>> = {
  [PLAN_TIER.BRONZE]: 'bronze',
  [PLAN_TIER.SILVER]: 'silver',
  [PLAN_TIER.GOLD]: 'gold',
};

/** The plan picked on the pricing page, as the API prices it. */
export function useSelectedPlan() {
  const { selectedPlanId } = useUpgradePlan();
  const { pricing, isLoading, isError, error, refetch } = usePricing();

  const plan =
    pricing?.plans.find(
      (item) => PLAN_ID_BY_TIER[item.tier] === selectedPlanId,
    ) ?? null;

  return {
    plan,
    currency: pricing?.currency ?? 'gbp',
    taxName: pricing?.tax.displayName ?? 'VAT',
    isLoading,
    isError,
    error,
    refetch,
  };
}
