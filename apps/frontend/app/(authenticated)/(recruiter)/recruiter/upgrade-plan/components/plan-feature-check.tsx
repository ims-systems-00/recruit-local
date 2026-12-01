'use client';

import React from 'react';
import { CheckCheck } from 'lucide-react';
import { FeatureCellValue } from '../types';

export function PlanFeatureCheck() {
  return (
    <span className="inline-flex size-6 items-center justify-center rounded-full border border-others-brand-light bg-others-brand-brand-zero">
      <CheckCheck className="size-3 text-others-brand-default" />
    </span>
  );
}

export function FeatureCellRenderer({ value }: { value: FeatureCellValue }) {
  if (value === true) {
    return <PlanFeatureCheck />;
  }
  if (value === false) {
    return (
      <span className="inline-flex size-6 items-center justify-center text-others-gray-default">
        -
      </span>
    );
  }
  return (
    <span className="text-label-sm text-text-gray-secondary">{value}</span>
  );
}
