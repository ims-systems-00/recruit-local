'use client';

import React from 'react';
import { CheckCheck } from 'lucide-react';
import type { PlanFeatureCell } from '@rl/types';

export function PlanFeatureCheck() {
  return (
    <span className="inline-flex size-6 items-center justify-center rounded-full border border-others-brand-light bg-others-brand-brand-zero">
      <CheckCheck className="size-3 text-others-brand-default" />
    </span>
  );
}

export function FeatureCellRenderer({ cell }: { cell?: PlanFeatureCell }) {
  if (cell?.value) {
    return (
      <span className="text-label-sm text-text-gray-secondary">
        {cell.value}
      </span>
    );
  }
  if (cell?.included) {
    return <PlanFeatureCheck />;
  }
  return (
    <span className="inline-flex size-6 items-center justify-center text-others-gray-default">
      -
    </span>
  );
}
