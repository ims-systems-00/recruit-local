'use client';

import React, { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useBillingOverview } from '@/services/billing';
import ExplorePlansView from './components/explore-plans-view';
import SubscriptionDashboardView from './components/subscription-dashboard-view';
import CheckoutReturnNotice from './components/checkout-return-notice';

export default function UpgradePlanPage() {
  const { subscription, entitlements, isLoading } = useBillingOverview();

  const renderView = () => {
    if (isLoading) {
      return (
        <div className="p-spacing-4xl max-w-[1360px] mx-auto space-y-spacing-3xl">
          <Skeleton className="h-10 w-64 rounded-lg" />
          <Skeleton className="h-[220px] rounded-2xl" />
        </div>
      );
    }
    if (subscription) {
      return (
        <SubscriptionDashboardView
          subscription={subscription}
          entitlements={entitlements}
        />
      );
    }
    return <ExplorePlansView />;
  };

  return (
    <>
      <Suspense fallback={null}>
        <CheckoutReturnNotice />
      </Suspense>
      {renderView()}
    </>
  );
}
