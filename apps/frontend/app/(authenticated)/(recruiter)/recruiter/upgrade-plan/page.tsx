'use client';

import React, { Suspense, useState } from 'react';
import {
  BUY_ASSESSMENTS_PARAM,
  BUY_SLOTS_PARAM,
  useBillingOverview,
  useCanManageBilling,
} from '@/services/billing';
import { UpgradePlanOverviewSkeleton } from './components/upgrade-plan-skeletons';
import ExplorePlansView from './components/explore-plans-view';
import SubscriptionDashboardView from './components/subscription-dashboard-view';
import SinglePassDashboardView from './components/single-pass-dashboard-view';
import CheckoutReturnNotice from './components/checkout-return-notice';
import BuyAssessmentsDialog from './components/buy-assessments-dialog';
import BuyLinkOpener from './components/buy-link-opener';
import BuySlotsDialog from './components/buy-slots-dialog';
import { useAssessmentsAccess } from './hooks/use-assessments-access';

export default function UpgradePlanPage() {
  const { subscription, nextPayment, entitlements, isLoading } =
    useBillingOverview();
  const assessmentsAccess = useAssessmentsAccess();
  const canManage = useCanManageBilling();
  const [buySlotsOpen, setBuySlotsOpen] = useState(false);
  const [buyAssessmentsOpen, setBuyAssessmentsOpen] = useState(false);
  const onBuyAssessments =
    assessmentsAccess === 'buy' ? () => setBuyAssessmentsOpen(true) : undefined;
  // slots go on the plan's subscription, so a Single pass can't have them
  const onBuySlots =
    subscription && canManage ? () => setBuySlotsOpen(true) : undefined;

  const renderView = () => {
    if (isLoading) {
      return <UpgradePlanOverviewSkeleton />;
    }
    if (subscription) {
      return (
        <SubscriptionDashboardView
          subscription={subscription}
          nextPayment={nextPayment}
          entitlements={entitlements}
          onBuyAssessments={onBuyAssessments}
          onBuySlots={onBuySlots}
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
        <BuyLinkOpener
          param={BUY_ASSESSMENTS_PARAM}
          onOpen={onBuyAssessments}
        />
        <BuyLinkOpener param={BUY_SLOTS_PARAM} onOpen={onBuySlots} />
      </Suspense>
      {renderView()}
      <BuyAssessmentsDialog
        open={buyAssessmentsOpen}
        onOpenChange={setBuyAssessmentsOpen}
      />
      <BuySlotsDialog open={buySlotsOpen} onOpenChange={setBuySlotsOpen} />
    </>
  );
}
