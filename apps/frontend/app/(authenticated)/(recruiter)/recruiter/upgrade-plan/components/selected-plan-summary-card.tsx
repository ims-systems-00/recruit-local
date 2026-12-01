'use client';

import React from 'react';
import Link from 'next/link';
import { BillingCycle, PlanOption } from '../types';

export default function SelectedPlanSummaryCard({
  plan,
  billingCycle,
  showAnnualNote = true,
  changePlanPlacement = 'top-right',
}: {
  plan: PlanOption;
  billingCycle: BillingCycle;
  showAnnualNote?: boolean;
  changePlanPlacement?: 'top-right' | 'bottom-right';
}) {
  const displayPrice = plan.isOneTime
    ? plan.monthlyPrice
    : billingCycle === 'yearly'
      ? plan.yearlyMonthlyPrice
      : plan.monthlyPrice;

  const priceSuffix = plan.isOneTime
    ? plan.priceUnit
    : billingCycle === 'yearly'
      ? 'Per Month (Billed Annually)'
      : plan.priceUnit;

  return (
    <div className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs">
      <div className="flex items-start justify-between gap-spacing-xl">
        <div className="space-y-spacing-xs">
          <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
            Selected plan: {plan.name}
          </h3>
          {showAnnualNote && (
            <p className="text-label-sm text-text-gray-tertiary">
              {plan.subtitle}
            </p>
          )}
        </div>
        {changePlanPlacement === 'top-right' && (
          <Link
            href="/recruiter/upgrade-plan/plans"
            className="text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline shrink-0"
          >
            Change Plan
          </Link>
        )}
      </div>

      <div className="mt-spacing-2xl flex items-baseline gap-spacing-xs">
        <span className="text-heading-md font-heading-md-strong! text-text-gray-primary">
          £{displayPrice}
        </span>
        <span className="text-label-sm text-text-gray-quaternary">
          {priceSuffix}
        </span>
      </div>

      {showAnnualNote && plan.annualBillingNote && !plan.isOneTime && (
        <p className="mt-spacing-xl text-label-xs text-text-gray-tertiary">
          {billingCycle === 'yearly'
            ? `£${plan.yearlyMonthlyPrice * 12} billed annually upfront`
            : plan.annualBillingNote}
        </p>
      )}

      {changePlanPlacement === 'bottom-right' && (
        <div className="mt-spacing-xl flex justify-end border-t border-border-gray-secondary pt-spacing-xl">
          <Link
            href="/recruiter/upgrade-plan/plans"
            className="text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline"
          >
            Change Plan
          </Link>
        </div>
      )}
    </div>
  );
}
