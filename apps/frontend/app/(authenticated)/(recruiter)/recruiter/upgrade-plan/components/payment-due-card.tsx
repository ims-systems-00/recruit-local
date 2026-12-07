'use client';

import React from 'react';
import Link from 'next/link';
import { BILLING_INTERVAL, PricingPlanDto } from '@rl/types';
import { Button } from '@/components/ui/button';
import { formatPence } from '@/services/billing';

export default function PaymentDueCard({
  plan,
  currency,
  taxName,
  primaryLabel,
  onPrimaryClick,
  primaryDisabled = false,
  secondaryLabel,
  onSecondaryClick,
}: {
  plan: PricingPlanDto;
  currency: string;
  taxName: string;
  primaryLabel: string;
  onPrimaryClick: () => void;
  primaryDisabled?: boolean;
  secondaryLabel?: string;
  onSecondaryClick?: () => void;
}) {
  const money = (pence: number, fixed = false) =>
    formatPence(pence, { currency, fixed });
  const isAnnual = plan.interval === BILLING_INTERVAL.YEAR;
  const planPrice =
    plan.monthlyEquivalentNet !== null
      ? `${money(plan.monthlyEquivalentNet)}/month`
      : plan.price && money(plan.price.netAmount);

  return (
    <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs space-y-spacing-3xl">
      <div className="space-y-spacing-lg">
        <p className="text-label-xs font-label-xs-strong! uppercase tracking-wider text-text-gray-tertiary">
          PAYMENT DUE
        </p>

        <div className="flex items-baseline gap-spacing-xs flex-wrap">
          <span className="text-heading-md font-heading-md-strong! text-text-gray-primary">
            {plan.price ? money(plan.price.grossAmount, true) : 'Custom'}
          </span>
          {plan.price && (
            <span className="text-label-xs text-text-gray-quaternary">
              {isAnnual ? 'Per Year' : 'One-off'}
            </span>
          )}
        </div>

        {plan.price && (
          <p className="text-label-xs text-text-gray-tertiary">
            {money(plan.price.netAmount)} + {money(plan.price.taxAmount, true)}{' '}
            {taxName}
            {isAnnual && ', billed annually upfront'}
          </p>
        )}
      </div>

      <div className="border-t border-border-gray-secondary pt-spacing-2xl space-y-spacing-xs">
        <div className="flex items-center justify-between gap-spacing-md">
          <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
            {plan.name}
            {planPrice && ` at ${planPrice}`}
          </p>
          <Link
            href="/recruiter/upgrade-plan/plans"
            className="text-label-xs font-label-xs-strong! text-text-brand-primary hover:underline shrink-0"
          >
            Change Plan
          </Link>
        </div>
        {plan.description && (
          <p className="text-body-xs text-text-gray-tertiary">
            {plan.description}
          </p>
        )}
      </div>

      <div className="space-y-spacing-lg pt-spacing-xs">
        <Button
          type="button"
          onClick={onPrimaryClick}
          disabled={primaryDisabled}
          className="w-full h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
        >
          {primaryLabel}
        </Button>
        {secondaryLabel && onSecondaryClick && (
          <Button
            type="button"
            variant="outline"
            onClick={onSecondaryClick}
            className="w-full h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
          >
            {secondaryLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
