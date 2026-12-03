'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import UpgradePlanBreadcrumb from '../components/upgrade-plan-breadcrumb';
import PaymentDueCard from '../components/payment-due-card';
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
      className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs"
    >
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-spacing-xl text-left cursor-pointer">
        <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
          {title}
        </h3>
        <div className="flex items-center gap-spacing-md shrink-0">
          <span className="text-label-lg font-label-lg-strong! text-text-gray-primary">
            {formatCurrency(subtotal)}
          </span>
          <span className="text-fg-gray-tertiary hover:text-text-gray-primary transition-colors">
            {isOpen ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </span>
        </div>
      </CollapsibleTrigger>

      <CollapsibleContent className="mt-spacing-2xl">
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
                  <span className="text-label-sm font-label-sm-strong! text-text-brand-primary tabular-nums pt-0.5">
                    {idx + 1}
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

                <div className="flex items-center justify-between sm:justify-end gap-spacing-3xl shrink-0 pl-6 sm:pl-0">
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
    incrementAddon,
    decrementAddon,
  } = useUpgradePlan();

  const planDisplayPrice = selectedPlan.isOneTime
    ? selectedPlan.monthlyPrice
    : billingCycle === 'yearly'
      ? selectedPlan.yearlyMonthlyPrice
      : selectedPlan.monthlyPrice;

  const planPeriodSuffix = selectedPlan.isOneTime
    ? selectedPlan.priceUnit
    : billingCycle === 'yearly'
      ? 'Per Month (Billed Annually)'
      : selectedPlan.priceUnit;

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
        {/* Page Heading */}
        <div className="space-y-spacing-2xs">
          <h1 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
            Review order Summary
          </h1>
          <p className="text-body-sm text-text-gray-tertiary">
            Enhance your recruitment plan with optional add-ons.
          </p>
        </div>

        {/* 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-spacing-4xl items-start">
          {/* Left Column: Breakdown Cards */}
          <div className="lg:col-span-8 space-y-spacing-3xl">
            {/* Current Plan Card */}
            <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs space-y-spacing-xl">
              <div className="flex items-center justify-between gap-spacing-xl">
                <h2 className="text-label-md font-label-md-strong! text-text-gray-primary">
                  Current Plan : {selectedPlan.name}
                </h2>
                <Link
                  href="/recruiter/upgrade-plan/plans"
                  className="text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline shrink-0"
                >
                  Change Plan
                </Link>
              </div>
              <div className="flex items-baseline gap-spacing-xs">
                <span className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
                  £{planDisplayPrice}
                </span>
                <span className="text-label-xs text-text-gray-quaternary">
                  {planPeriodSuffix}
                </span>
              </div>
            </div>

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

            {/* VAT Horizontal Row Card */}
            <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs flex items-center justify-between gap-spacing-xl">
              <p className="text-label-md font-label-md-strong! text-text-gray-primary">
                VAT (20%)
              </p>
              <p className="text-label-lg font-label-lg-strong! text-text-gray-primary">
                {formatCurrencyFixed(vatAmount)}
              </p>
            </div>
          </div>

          {/* Right Column: Payment Due Card */}
          <div className="lg:col-span-4 lg:sticky lg:top-6">
            <PaymentDueCard
              plan={selectedPlan}
              billingCycle={billingCycle}
              totalPayableToday={totalPayableToday}
              primaryLabel="Continue & Checkout"
              onPrimaryClick={() =>
                router.push('/recruiter/upgrade-plan/checkout')
              }
              secondaryLabel="Cancel"
              onSecondaryClick={() =>
                router.push('/recruiter/upgrade-plan/customise')
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
