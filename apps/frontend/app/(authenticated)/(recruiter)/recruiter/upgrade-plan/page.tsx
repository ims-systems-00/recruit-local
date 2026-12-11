'use client';

import React, { Suspense } from 'react';
import { useBillingOverview } from '@/services/billing';
import { UpgradePlanOverviewSkeleton } from './components/upgrade-plan-skeletons';
import ExplorePlansView from './components/explore-plans-view';
import SubscriptionDashboardView from './components/subscription-dashboard-view';
import SinglePassDashboardView from './components/single-pass-dashboard-view';
import CheckoutReturnNotice from './components/checkout-return-notice';

export default function UpgradePlanPage() {
  const { subscription, entitlements, isLoading } = useBillingOverview();

  const renderView = () => {
    if (isLoading) {
      return <UpgradePlanOverviewSkeleton />;
    }
    if (subscription) {
      return (
        <SubscriptionDashboardView
          subscription={subscription}
          entitlements={entitlements}
        />
      );
    }
    if (entitlements?.singlePassEndsAt) {
      return (
        <SinglePassDashboardView passEndsAt={entitlements.singlePassEndsAt} />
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
