'use client';

import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { formatCurrencyFixed } from '../context/upgrade-plan-context';
import { BillingCycle, PlanOption } from '../types';

export default function PaymentDueCard({
  plan,
  billingCycle,
  totalPayableToday,
  primaryLabel,
  onPrimaryClick,
  secondaryLabel,
  onSecondaryClick,
}: {
  plan: PlanOption;
  billingCycle: BillingCycle;
  totalPayableToday: number;
  primaryLabel: string;
  onPrimaryClick: () => void;
  secondaryLabel: string;
  onSecondaryClick: () => void;
}) {
  const planDisplayPrice = plan.isOneTime
    ? plan.monthlyPrice
    : billingCycle === 'yearly'
      ? plan.yearlyMonthlyPrice
      : plan.monthlyPrice;

  const periodSuffix = plan.isOneTime
    ? plan.priceUnit
    : billingCycle === 'yearly'
      ? 'Per Year'
      : 'Per Month';

  return (
    <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs space-y-spacing-3xl">
      <div className="space-y-spacing-lg">
        <p className="text-label-xs font-label-xs-strong! uppercase tracking-wider text-text-gray-tertiary">
          PAYMENT DUE
        </p>

        <div className="flex items-baseline gap-spacing-xs flex-wrap">
          <span className="text-heading-md font-heading-md-strong! text-text-gray-primary">
            {formatCurrencyFixed(totalPayableToday)}
          </span>
          <span className="text-label-xs text-text-gray-quaternary">
            {periodSuffix}
          </span>
        </div>

        {plan.annualBillingNote && (
          <p className="text-label-xs text-text-gray-tertiary">
            {plan.isOneTime
              ? plan.annualBillingNote
              : billingCycle === 'yearly'
                ? `£${plan.yearlyMonthlyPrice * 12} billed annually upfront`
                : plan.annualBillingNote}
          </p>
        )}
      </div>

      <div className="border-t border-border-gray-secondary pt-spacing-2xl space-y-spacing-xs">
        <div className="flex items-center justify-between gap-spacing-md">
          <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
            {plan.name} at £{planDisplayPrice}
          </p>
          <Link
            href="/recruiter/upgrade-plan/plans"
            className="text-label-xs font-label-xs-strong! text-text-brand-primary hover:underline shrink-0"
          >
            Change Plan
          </Link>
        </div>
        <p className="text-body-xs text-text-gray-tertiary">{plan.subtitle}</p>
      </div>

      <div className="space-y-spacing-lg pt-spacing-xs">
        <Button
          type="button"
          onClick={onPrimaryClick}
          className="w-full h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
        >
          {primaryLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onSecondaryClick}
          className="w-full h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
        >
          {secondaryLabel}
        </Button>
      </div>
    </div>
  );
}
