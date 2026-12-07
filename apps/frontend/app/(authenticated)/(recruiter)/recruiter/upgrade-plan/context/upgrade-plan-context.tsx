'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { PlanId } from '../types';

interface UpgradePlanContextValue {
  selectedPlanId: PlanId;
  setSelectedPlanId: (planId: PlanId) => void;
  acceptedTermsVersion: string | null;
  setAcceptedTermsVersion: (version: string | null) => void;
}

const UpgradePlanContext = createContext<UpgradePlanContextValue | null>(null);

export function UpgradePlanProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [selectedPlanId, setPlanId] = useState<PlanId>('silver');
  const [acceptedTermsVersion, setAcceptedTermsVersion] = useState<
    string | null
  >(null);

  const setSelectedPlanId = useCallback((planId: PlanId) => {
    // a different plan needs its terms accepted again
    setPlanId(planId);
    setAcceptedTermsVersion(null);
  }, []);

  const value = useMemo<UpgradePlanContextValue>(
    () => ({
      selectedPlanId,
      setSelectedPlanId,
      acceptedTermsVersion,
      setAcceptedTermsVersion,
    }),
    [selectedPlanId, setSelectedPlanId, acceptedTermsVersion],
  );

  return (
    <UpgradePlanContext.Provider value={value}>
      {children}
    </UpgradePlanContext.Provider>
  );
}

export function useUpgradePlan() {
  const ctx = useContext(UpgradePlanContext);
  if (!ctx) {
    throw new Error('useUpgradePlan must be used within UpgradePlanProvider');
  }
  return ctx;
}
