'use client';

import React, { Suspense, useState } from 'react';
import { useBillingOverview } from '@/services/billing';
import { UpgradePlanOverviewSkeleton } from './components/upgrade-plan-skeletons';
import ExplorePlansView from './components/explore-plans-view';
import SubscriptionDashboardView from './components/subscription-dashboard-view';
import SinglePassDashboardView from './components/single-pass-dashboard-view';
import CheckoutReturnNotice from './components/checkout-return-notice';
import BuyAssessmentsDialog, {
  BuyAssessmentsLinkOpener,
} from './components/buy-assessments-dialog';
import { useAssessmentsAccess } from './hooks/use-assessments-access';

export default function UpgradePlanPage() {
  const { subscription, entitlements, isLoading } = useBillingOverview();
  const assessmentsAccess = useAssessmentsAccess();
  const [buyAssessmentsOpen, setBuyAssessmentsOpen] = useState(false);
  const onBuyAssessments =
    assessmentsAccess === 'buy' ? () => setBuyAssessmentsOpen(true) : undefined;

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
