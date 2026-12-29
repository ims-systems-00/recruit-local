'use client';

import { useBillingOverview, useCanManageBilling } from '@/services/billing';
import { BuyAccess } from '../types';

/** Packs need a plan or a Single pass, and only the admin pays. Null while billing loads. */
export function useAssessmentsAccess(): BuyAccess | null {
  const { subscription, entitlements, isLoading } = useBillingOverview();
  const canManage = useCanManageBilling();
  if (isLoading) return null;
  if (!canManage) return 'ask_admin';
  return subscription || entitlements?.singlePassEndsAt ? 'buy' : 'choose_plan';
}
