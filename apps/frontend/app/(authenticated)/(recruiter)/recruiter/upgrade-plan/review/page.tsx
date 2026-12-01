'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import UpgradePlanBreadcrumb from '../components/upgrade-plan-breadcrumb';
import SelectedPlanSummaryCard from '../components/selected-plan-summary-card';
import QuantityStepper from '../components/quantity-stepper';
import {
  formatCurrency,
  formatCurrencyFixed,
  SelectedAddonEntry,
  useUpgradePlan,
} from '../context/upgrade-plan-context';

function AddonBreakdownCollapsible({
  title,
  subtotal,
  entries,
  emptyLabel,
  onIncrement,
  onDecrement,
}: {
  title: string;
  subtotal: number;
  entries: SelectedAddonEntry[];
  emptyLabel: string;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs"
    >
      <CollapsibleTrigger className="flex w-full items-start justify-between gap-spacing-xl text-left cursor-pointer">
        <div className="space-y-spacing-xs">
          <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
            {title}
          </h3>
          <p className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
            {formatCurrency(subtotal)}
          </p>
        </div>
        <span className="mt-1 text-fg-gray-tertiary hover:text-text-gray-primary transition-colors">
          {isOpen ? (
            <ChevronUp className="size-5" />
          ) : (
            <ChevronDown className="size-5" />
          )}
        </span>
      </CollapsibleTrigger>

      <CollapsibleContent className="mt-spacing-3xl">
        {entries.length === 0 ? (
          <div className="flex items-center justify-between rounded-lg border border-dashed border-border-gray-primary bg-bg-gray-soft-secondary/50 px-spacing-2xl py-spacing-xl">
            <span className="text-body-sm text-text-gray-tertiary">
              {emptyLabel}
            </span>
            <Link
              href="/recruiter/upgrade-plan/customise"
              className="text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline"
            >
              Add add-ons
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-border-gray-secondary border-t border-border-gray-secondary">
            {entries.map((entry, idx) => (
              <div
                key={entry.addon.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-xl py-spacing-2xl"
              >
                <div className="flex items-start gap-spacing-2xl min-w-0">
                  <span className="text-label-sm text-text-gray-quaternary tabular-nums pt-0.5">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="space-y-spacing-3xs min-w-0">
                    <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                      {entry.addon.name}
                    </p>
                    <p className="text-body-xs text-text-gray-tertiary">
                      {entry.addon.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-spacing-4xl shrink-0 pl-8 sm:pl-0">
                  <span className="text-label-sm font-label-sm-strong! text-text-gray-secondary">
                    {entry.addon.isQuote
                      ? 'Quote'
                      : formatCurrency(entry.unitPrice)}
                  </span>
                  <QuantityStepper
                    value={entry.qty}
                    onDecrement={() => onDecrement(entry.addon.id)}
                    onIncrement={() => onIncrement(entry.addon.id)}
                    ariaLabelPrefix={entry.addon.name}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

export default function ReviewOrderSummaryPage() {
  const router = useRouter();
  const {
    selectedPlan,
    billingCycle,
    selectedMonthlyAddons,
    selectedOneOffAddons,
    monthlyAddonsSubtotal,
    oneOffAddonsSubtotal,
    vatAmount,
    totalPayableToday,
    subsequentRecurringPayment,
    incrementAddon,
    decrementAddon,
  } = useUpgradePlan();

  return (
    <div>
      <UpgradePlanBreadcrumb
        segments={[
          { label: 'Upgrade Plan', href: '/recruiter/upgrade-plan' },
          { label: 'Explore more plans', href: '/recruiter/upgrade-plan/plans' },
          {
            label: 'Customise Your Plan',
            href: '/recruiter/upgrade-plan/customise',
          },
          { label: 'Review order Summary' },
        ]}
      />

      <div className="p-spacing-4xl max-w-[1360px] mx-auto space-y-spacing-4xl">
        {/* Top Header + Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-2xl">
          <div className="space-y-spacing-2xs">
            <h1 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
              Review order Summary
            </h1>
            <p className="text-body-sm text-text-gray-tertiary">
              Enhance your recruitment plan with optional add-ons.
            </p>
          </div>
          <div className="flex items-center gap-spacing-xl">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push('/recruiter/upgrade-plan/customise')}
              className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! px-spacing-2xl cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => router.push('/recruiter/upgrade-plan/checkout')}
              className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-2xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
            >
              Continue &amp; Checkout
            </Button>
          </div>
        </div>

        <h2 className="text-label-lg font-label-lg-strong! text-text-gray-primary">
          Order Breakdown
        </h2>

        {/* 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-spacing-4xl items-start">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-spacing-3xl">
            <SelectedPlanSummaryCard
              plan={selectedPlan}
              billingCycle={billingCycle}
              showAnnualNote={false}
              changePlanPlacement="bottom-right"
            />

            <AddonBreakdownCollapsible
              title="Monthly add-ons"
              subtotal={monthlyAddonsSubtotal}
              entries={selectedMonthlyAddons}
              emptyLabel="No monthly add-ons selected."
              onIncrement={incrementAddon}
              onDecrement={decrementAddon}
            />

            <AddonBreakdownCollapsible
              title="One-off add-ons"
              subtotal={oneOffAddonsSubtotal}
              entries={selectedOneOffAddons}
              emptyLabel="No one-off add-ons selected."
              onIncrement={incrementAddon}
              onDecrement={decrementAddon}
            />

            {/* VAT Card */}
            <div className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs space-y-spacing-xs">
              <p className="text-label-md font-label-md-strong! text-text-gray-primary">
                VAT (20%)
              </p>
              <p className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
                {formatCurrencyFixed(vatAmount)}
              </p>
            </div>
          </div>

          {/* Right Column: Total Payable today */}
          <div className="lg:col-span-5 lg:sticky lg:top-6">
            <div className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-4xl shadow-xs space-y-spacing-xl">
              <p className="text-label-md font-label-md-strong! text-text-gray-secondary">
                Total Payable today
              </p>
              <p className="text-heading-lg font-heading-lg-strong! text-text-gray-primary">
                {formatCurrencyFixed(totalPayableToday)}
              </p>
              <p className="text-body-xs text-text-gray-tertiary">
                {selectedPlan.isOneTime && monthlyAddonsSubtotal === 0
                  ? 'One-time payment including VAT.'
                  : billingCycle === 'yearly' && !selectedPlan.isOneTime
                    ? `Subsequent annual payment: ${formatCurrencyFixed(subsequentRecurringPayment)} including VAT.`
                    : `Subsequent monthly payment: ${formatCurrencyFixed(subsequentRecurringPayment)} including VAT.`}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
