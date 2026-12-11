'use client';

import {
  BILLING_INTERVAL,
  PLAN_TIER,
  PricingPlanDto,
  PricingSingleAdvertDto,
} from '@rl/types';
import { usePricing } from '@/services/billing';
import { useUpgradePlan } from '../context/upgrade-plan-context';
import { PlanId } from '../types';

export const PLAN_ID_BY_TIER: Partial<Record<PLAN_TIER, PlanId>> = {
  [PLAN_TIER.BRONZE]: 'bronze',
  [PLAN_TIER.SILVER]: 'silver',
  [PLAN_TIER.GOLD]: 'gold',
};

// lets the Single pass go through the same review and checkout pages as a plan
const singlePassAsPlan = (advert: PricingSingleAdvertDto): PricingPlanDto => ({
  tier: PLAN_TIER.PAYG,
  name: advert.name,
  description: advert.description,
  priceCode: advert.priceCode,
  interval: BILLING_INTERVAL.ONE_OFF,
  price: advert.price,
  monthlyEquivalentNet: null,
  minimumTermMonths: 0,
  mostPopular: false,
  contactSales: false,
  purchasable: advert.purchasable,
  keyFeatures: [],
});

/** The plan picked on the pricing page, as the API prices it. */
export function useSelectedPlan() {
  const { selectedPlanId } = useUpgradePlan();
  const { pricing, isLoading, isError, error, refetch } = usePricing();
  const isSinglePass = selectedPlanId === 'single';

  const plan = isSinglePass
    ? pricing?.singleAdvert
      ? singlePassAsPlan(pricing.singleAdvert)
      : null
    : (pricing?.plans.find(
        (item) => PLAN_ID_BY_TIER[item.tier] === selectedPlanId,
      ) ?? null);

  return {
    plan,
    isSinglePass,
    currency: pricing?.currency ?? 'gbp',
    taxName: pricing?.tax.displayName ?? 'VAT',
    isLoading,
    isError,
    error,
    refetch,
  };
}
