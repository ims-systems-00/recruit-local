'use client';

import React, { Suspense, useState } from 'react';
import { useBillingOverview, useCanManageBilling } from '@/services/billing';
import { UpgradePlanOverviewSkeleton } from './components/upgrade-plan-skeletons';
import ExplorePlansView from './components/explore-plans-view';
import SubscriptionDashboardView from './components/subscription-dashboard-view';
import SinglePassDashboardView from './components/single-pass-dashboard-view';
import CheckoutReturnNotice from './components/checkout-return-notice';
import BuyAssessmentsDialog, {
  BuyAssessmentsLinkOpener,
} from './components/buy-assessments-dialog';

export default function UpgradePlanPage() {
  const { subscription, entitlements, isLoading } = useBillingOverview();
  const canManage = useCanManageBilling();
  const [buyAssessmentsOpen, setBuyAssessmentsOpen] = useState(false);
  // packs need a plan or a Single pass, and only the admin pays
  const onBuyAssessments =
    canManage && (subscription || entitlements?.singlePassEndsAt)
      ? () => setBuyAssessmentsOpen(true)
      : undefined;

  const renderView = () => {
    if (isLoading) {
      return <UpgradePlanOverviewSkeleton />;
    }
    if (subscription) {
      return (
        <SubscriptionDashboardView
          subscription={subscription}
          entitlements={entitlements}
          onBuyAssessments={onBuyAssessments}
        />
      );
    }
    if (entitlements?.singlePassEndsAt) {
      return (
        <SinglePassDashboardView
          passEndsAt={entitlements.singlePassEndsAt}
          onBuyAssessments={onBuyAssessments}
        />
      );
    }
    return <ExplorePlansView />;
  };

  return (
    <>
      <Suspense fallback={null}>
        <CheckoutReturnNotice />
        <BuyAssessmentsLinkOpener onOpen={onBuyAssessments} />
      </Suspense>
      {renderView()}
      <BuyAssessmentsDialog
        open={buyAssessmentsOpen}
        onOpenChange={setBuyAssessmentsOpen}
      />
    </>
  );
}
