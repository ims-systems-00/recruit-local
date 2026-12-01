'use client';

import React from 'react';
import ExplorePlansView from './components/explore-plans-view';
import SubscriptionDashboardView from './components/subscription-dashboard-view';
import { useUpgradePlan } from './context/upgrade-plan-context';

export default function UpgradePlanPage() {
  const { activeSubscription } = useUpgradePlan();

  if (activeSubscription) {
    return <SubscriptionDashboardView />;
  }

  return <ExplorePlansView />;
}
