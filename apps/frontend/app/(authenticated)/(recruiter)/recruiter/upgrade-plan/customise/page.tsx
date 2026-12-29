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
import { useCanManageBilling } from '@/services/billing';
import { PaymentDueCardSkeleton } from '../components/upgrade-plan-skeletons';
import UpgradePlanBreadcrumb from '../components/upgrade-plan-breadcrumb';
import PaymentDueCard from '../components/payment-due-card';
import QuantityStepper from '../components/quantity-stepper';
import { useSelectedPlan } from '../hooks/use-selected-plan';
import { MONTHLY_ADDONS, ONE_OFF_ADDONS } from '../data';
import { AddonItem } from '../types';

export default function CustomisePlanPage() {
  const router = useRouter();
  const canManage = useCanManageBilling();
  const { plan, currency, taxName, isLoading, isError, error } =
    useSelectedPlan();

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
        {items.map((addon) => (
          <TableRow
            key={addon.id}
            className="border-b border-border-gray-secondary last:border-b-0 hover:bg-bg-gray-soft-secondary/30"
          >
            <TableCell className="py-spacing-2xl px-spacing-3xl whitespace-normal">
              <div className="space-y-spacing-3xs">
                <div className="flex items-center gap-spacing-sm flex-wrap">
                  <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                    {addon.name}
                  </p>
                  <span className="inline-flex items-center rounded-md border border-border-gray-secondary bg-bg-gray-soft-secondary px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong! text-text-gray-tertiary">
                    Coming soon
                  </span>
                </div>
                <p className="text-body-xs text-text-gray-tertiary">
                  {addon.description}
                </p>
              </div>
            </TableCell>
            <TableCell className="py-spacing-2xl px-spacing-2xl">
              <div className="pl-spacing-xl">
                <span className="text-label-sm font-label-sm-strong! text-text-gray-secondary">
                  {addon.priceLabel}
                </span>
                {addon.priceNote && (
                  <p className="text-body-xs text-text-gray-tertiary">
                    {addon.priceNote}
                  </p>
                )}
              </div>
            </TableCell>
            <TableCell className="py-spacing-2xl px-spacing-2xl">
              <div className="pl-spacing-xl">
                <QuantityStepper
                  value={0}
                  disabled
                  onDecrement={() => undefined}
                  onIncrement={() => undefined}
                  ariaLabelPrefix={addon.name}
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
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
            Add-ons are coming soon. For now, continue to review your plan.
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
            {isLoading && <PaymentDueCardSkeleton />}

            {isError && (
              <p className="text-body-sm text-text-gray-tertiary">
                {error?.message || "We couldn't load this plan."}
              </p>
            )}

            {plan && (
              <PaymentDueCard
                plan={plan}
                currency={currency}
                taxName={taxName}
                primaryLabel="Review order summary"
                primaryDisabled={!canManage || !plan.purchasable}
                onPrimaryClick={handleReviewSummary}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
