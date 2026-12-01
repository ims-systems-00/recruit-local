'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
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
import SelectedPlanSummaryCard from '../components/selected-plan-summary-card';
import QuantityStepper from '../components/quantity-stepper';
import { useUpgradePlan } from '../context/upgrade-plan-context';
import { MONTHLY_ADDONS, ONE_OFF_ADDONS } from '../data';
import { AddonItem } from '../types';

export default function CustomisePlanPage() {
  const router = useRouter();
  const {
    selectedPlan,
    billingCycle,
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
    <div className="rounded-xl border border-border-gray-secondary bg-bg-white overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-bg-gray-soft-secondary border-b border-border-gray-secondary hover:bg-bg-gray-soft-secondary">
            <TableHead className="w-[58%] min-w-[260px] py-spacing-2xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-primary">
              Product
            </TableHead>
            <TableHead className="py-spacing-2xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-primary">
              <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                Price (excl. VAT)
              </span>
            </TableHead>
            <TableHead className="py-spacing-2xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-primary">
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
                <TableCell className="py-spacing-2xl px-spacing-3xl">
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
                <TableCell className="py-spacing-2xl px-spacing-3xl">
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
    </div>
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
        {/* Top Header + Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-2xl">
          <div className="space-y-spacing-2xs">
            <h1 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
              Customise Your Plan
            </h1>
            <p className="text-body-sm text-text-gray-tertiary">
              Enhance your recruitment plan with optional add-ons.
            </p>
          </div>
          <div className="flex items-center gap-spacing-xl">
            <Button
              type="button"
              variant="outline"
              onClick={handleSkipAddons}
              className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! px-spacing-2xl cursor-pointer"
            >
              Skip add-ons
            </Button>
            <Button
              type="button"
              onClick={handleReviewSummary}
              className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-2xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
            >
              Review order summary
            </Button>
          </div>
        </div>

        {/* Selected Plan Card */}
        <SelectedPlanSummaryCard
          plan={selectedPlan}
          billingCycle={billingCycle}
          showAnnualNote={true}
          changePlanPlacement="top-right"
        />

        {/* Add-ons Tabs */}
        <Tabs defaultValue="monthly" className="w-full gap-spacing-3xl">
          <TabsList className="bg-bg-gray-soft-secondary border border-border-gray-secondary h-11 p-1 rounded-xl w-full justify-start">
            <TabsTrigger
              value="monthly"
              className="px-spacing-2xl text-label-sm font-label-sm-strong! flex-0 rounded-lg data-[state=active]:shadow-xs data-[state=active]:bg-bg-white data-[state=active]:text-text-gray-primary text-text-gray-quaternary cursor-pointer"
            >
              Monthly add-ons
            </TabsTrigger>
            <TabsTrigger
              value="one-off"
              className="px-spacing-2xl text-label-sm font-label-sm-strong! flex-0 rounded-lg data-[state=active]:shadow-xs data-[state=active]:bg-bg-white data-[state=active]:text-text-gray-primary text-text-gray-quaternary cursor-pointer"
            >
              One-off add-ons
            </TabsTrigger>
          </TabsList>

          <TabsContent value="monthly">
            {renderAddonTable(MONTHLY_ADDONS)}
          </TabsContent>

          <TabsContent value="one-off">
            {renderAddonTable(ONE_OFF_ADDONS)}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
