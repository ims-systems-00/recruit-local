'use client';

import { useBillingOverview, useCanManageBilling } from '@/services/billing';

/** Packs need a plan or a Single pass, and only the admin pays. Null while billing loads. */
export function useCanBuyAssessments() {
  const { subscription, entitlements, isLoading } = useBillingOverview();
  const canManage = useCanManageBilling();
  if (isLoading) return null;
  return canManage && !!(subscription || entitlements?.singlePassEndsAt);
}
