'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import UpgradePlanBreadcrumb from '../components/upgrade-plan-breadcrumb';
import PaymentDueCard from '../components/payment-due-card';
import QuantityStepper from '../components/quantity-stepper';
import { useUpgradePlan } from '../context/upgrade-plan-context';
import { MONTHLY_ADDONS, ONE_OFF_ADDONS } from '../data';
import { AddonItem } from '../types';

export default function CustomisePlanPage() {
  const router = useRouter();
  const {
    selectedPlan,
    billingCycle,
    totalPayableToday,
    addonQuantities,
    incrementAddon,
    decrementAddon,
    clearAddons,
    assessmentTier,
    setAssessmentTier,
  } = useUpgradePlan();

  const handleSkipAddons = () => {
    clearAddons();
    router.push('/recruiter/upgrade-plan/review');
  };

  const handleReviewSummary = () => {
    router.push('/recruiter/upgrade-plan/review');
  };

  const renderAddonTable = (items: AddonItem[]) => (
    <Table>
      <TableHeader>
        <TableRow className="bg-bg-gray-soft-secondary border-t border-b border-border-gray-secondary hover:bg-bg-gray-soft-secondary">
          <TableHead className="w-[54%] min-w-[230px] py-spacing-xl px-spacing-3xl text-label-xs font-label-xs-strong! text-text-gray-secondary">
            Product
          </TableHead>
          <TableHead className="py-spacing-xl px-spacing-2xl text-label-xs font-label-xs-strong! text-text-gray-secondary">
            <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
              Price (excl. VAT)
            </span>
          </TableHead>
          <TableHead className="py-spacing-xl px-spacing-2xl text-label-xs font-label-xs-strong! text-text-gray-secondary">
            <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
              Quantity
            </span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((addon) => {
          const qty = addonQuantities[addon.id] || 0;
          return (
            <TableRow
              key={addon.id}
              className="border-b border-border-gray-secondary last:border-b-0 hover:bg-bg-gray-soft-secondary/30"
            >
              <TableCell className="py-spacing-2xl px-spacing-3xl whitespace-normal">
                <div className="space-y-spacing-3xs">
                  <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                    {addon.name}
                  </p>
                  <p className="text-body-xs text-text-gray-tertiary">
                    {addon.description}
                  </p>
                </div>
              </TableCell>
              <TableCell className="py-spacing-2xl px-spacing-2xl">
                <div className="pl-spacing-xl flex flex-wrap items-center gap-spacing-sm">
                  <span className="text-label-sm font-label-sm-strong! text-text-gray-secondary">
                    {addon.hasTieredAssessments
                      ? assessmentTier === '500'
                        ? '£99'
                        : '£25'
                      : addon.priceLabel}
                  </span>
                  {addon.hasTieredAssessments && (
                    <div className="inline-flex items-center rounded-md border border-border-gray-secondary bg-bg-gray-soft-secondary p-0.5">
                      <button
                        type="button"
                        onClick={() => setAssessmentTier('100')}
                        className={cn(
                          'rounded px-spacing-sm py-0.5 text-label-xs font-label-xs-strong! transition-colors cursor-pointer',
                          assessmentTier === '100'
                            ? 'bg-bg-white text-text-brand-primary shadow-xs'
                            : 'text-text-gray-quaternary',
                        )}
                      >
                        100 (£25)
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssessmentTier('500')}
                        className={cn(
                          'rounded px-spacing-sm py-0.5 text-label-xs font-label-xs-strong! transition-colors cursor-pointer',
                          assessmentTier === '500'
                            ? 'bg-bg-white text-text-brand-primary shadow-xs'
                            : 'text-text-gray-quaternary',
                        )}
                      >
                        500 (£99)
                      </button>
                    </div>
                  )}
                </div>
              </TableCell>
              <TableCell className="py-spacing-2xl px-spacing-2xl">
                <div className="pl-spacing-xl">
                  <QuantityStepper
                    value={qty}
                    onDecrement={() => decrementAddon(addon.id)}
                    onIncrement={() => incrementAddon(addon.id)}
                    ariaLabelPrefix={addon.name}
                  />
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );

  return (
    <div>
      <UpgradePlanBreadcrumb
        segments={[
          { label: 'Upgrade Plan', href: '/recruiter/upgrade-plan' },
          { label: 'Explore more plans', href: '/recruiter/upgrade-plan/plans' },
          { label: 'Customise Your Plan' },
        ]}
      />

      <div className="p-spacing-4xl max-w-[1360px] mx-auto space-y-spacing-4xl">
        {/* Page Heading */}
        <div className="space-y-spacing-2xs">
          <h1 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
            Customise Your Plan
          </h1>
          <p className="text-body-sm text-text-gray-tertiary">
            Enhance your recruitment plan with optional add-ons.
          </p>
        </div>

        {/* 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-spacing-4xl items-start">
          {/* Left Column: Tabbed Add-ons Card */}
          <div className="lg:col-span-8 rounded-2xl border border-border-gray-secondary bg-bg-white shadow-xs overflow-hidden">
            <Tabs defaultValue="monthly" className="w-full gap-0">
              <div className="p-spacing-3xl">
                <TabsList className="bg-bg-gray-soft-secondary border border-border-gray-secondary h-11 p-1 rounded-xl grid grid-cols-2 w-full">
                  <TabsTrigger
                    value="monthly"
                    className="text-label-sm font-label-sm-strong! rounded-lg data-[state=active]:shadow-xs data-[state=active]:bg-bg-white data-[state=active]:text-text-gray-primary text-text-gray-quaternary cursor-pointer"
                  >
                    Monthly add-ons
                  </TabsTrigger>
                  <TabsTrigger
                    value="one-off"
                    className="text-label-sm font-label-sm-strong! rounded-lg data-[state=active]:shadow-xs data-[state=active]:bg-bg-white data-[state=active]:text-text-gray-primary text-text-gray-quaternary cursor-pointer"
                  >
                    One-off add-ons
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="monthly" className="mt-0">
                {renderAddonTable(MONTHLY_ADDONS)}
              </TabsContent>

              <TabsContent value="one-off" className="mt-0">
                {renderAddonTable(ONE_OFF_ADDONS)}
              </TabsContent>
            </Tabs>
          </div>

          {/* Right Column: Payment Due Card */}
          <div className="lg:col-span-4 lg:sticky lg:top-6">
            <PaymentDueCard
              plan={selectedPlan}
              billingCycle={billingCycle}
              totalPayableToday={totalPayableToday}
              primaryLabel="Review order summary"
              onPrimaryClick={handleReviewSummary}
              secondaryLabel="Skip add-ons"
              onSecondaryClick={handleSkipAddons}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
