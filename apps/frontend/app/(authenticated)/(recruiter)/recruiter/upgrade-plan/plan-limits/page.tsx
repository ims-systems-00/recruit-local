'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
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
import {
  BUY_ASSESSMENTS_HREF,
  BUY_SLOTS_HREF,
  useBillingOverview,
  useCanManageBilling,
  useUsage,
} from '@/services/billing';
import UpgradePlanBreadcrumb from '../components/upgrade-plan-breadcrumb';
import QuantityStepper from '../components/quantity-stepper';
import UsageAllowanceCard from '../components/usage-allowance-card';
import UsageEmptyStateCard from '../components/usage-empty-state-card';
import {
  MONTHLY_ADDONS,
  ONE_OFF_AVAILABLE_EXTRAS,
  OTHER_PLAN_LIMITS_MONTHLY,
  OTHER_PLAN_LIMITS_ONE_OFF,
} from '../data';
import { AddonItem, AllowanceStatus, UsageAllowanceItem } from '../types';
import {
  buyAction,
  extraAssessmentsCard,
  extraSlotsCard,
  slotCount,
} from '../usage-cards';
import { useAssessmentsAccess } from '../hooks/use-assessments-access';

type StatusFilter = 'all' | AllowanceStatus;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'enough_left', label: 'Enough left' },
  { value: 'running_low', label: 'Running low' },
  { value: 'none_left', label: 'None left' },
];

export default function SeeOtherPlanLimitsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'monthly' | 'one-off'>('monthly');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const { usage } = useUsage();
  const assessmentsAccess = useAssessmentsAccess();
  const assessments = usage?.aiAssessmentsPerMonth;
  const { subscription, isLoading: isPlanLoading } = useBillingOverview();
  const canManage = useCanManageBilling();
  const buyOrChoose = subscription ? 'buy' : 'choose_plan';
  const slotsAccess = canManage ? buyOrChoose : 'ask_admin';
  const slotsCard =
    usage?.liveJobs && !isPlanLoading
      ? extraSlotsCard(
          usage.liveJobs,
          slotCount(subscription?.addOns),
          slotsAccess,
          BUY_SLOTS_HREF,
        )
      : null;
  const monthlyLimits = slotsCard
    ? [slotsCard, ...OTHER_PLAN_LIMITS_MONTHLY]
    : OTHER_PLAN_LIMITS_MONTHLY;
  const oneOffLimits =
    assessments?.extraRemaining === undefined || assessmentsAccess === null
      ? OTHER_PLAN_LIMITS_ONE_OFF
      : [
          extraAssessmentsCard(
            assessments,
            assessmentsAccess,
            BUY_ASSESSMENTS_HREF,
          ),
          ...OTHER_PLAN_LIMITS_ONE_OFF,
        ];

  const totalSelected = useMemo(
    () => Object.values(quantities).reduce((sum, qty) => sum + qty, 0),
    [quantities],
  );

  const handleQuantityChange = (addonId: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, Math.min(99, (prev[addonId] ?? 0) + delta));
      return { ...prev, [addonId]: next };
    });
  };

  const renderSlotAction = () => {
    if (isPlanLoading) return null;
    const { actionLabel, actionHref } = buyAction(
      slotsAccess,
      'Buy',
      BUY_SLOTS_HREF,
    );
    return actionHref ? (
      <Link
        href={actionHref}
        className="text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline"
      >
        {actionLabel}
      </Link>
    ) : (
      <span className="text-body-xs text-text-gray-tertiary">
        {actionLabel}
      </span>
    );
  };

  const filterItems = (items: UsageAllowanceItem[]) => {
    if (statusFilter === 'all') return items;
    return items.filter((item) => item.status === statusFilter);
  };

  const renderAllowancesGrid = (
    items: UsageAllowanceItem[],
    emptyTitle: string,
  ) => {
    const filtered = filterItems(items);

    if (filtered.length === 0) {
      return (
        <UsageEmptyStateCard
          title={
            items.length === 0 ? emptyTitle : 'No matching add-ons found'
          }
          description="Add smaller extras like social promotion or job board distribution without changing your plan. You can remove them any time."
        />
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-spacing-2xl">
        {filtered.map((item) => (
          <UsageAllowanceCard key={item.id} item={item} />
        ))}
      </div>
    );
  };

  const renderExtrasTable = (heading: string, items: AddonItem[]) => (
    <section className="space-y-spacing-2xl">
      <h2 className="text-label-lg font-label-lg-strong! text-text-gray-primary">
        {heading}
      </h2>

      <div className="rounded-xl border border-border-gray-secondary bg-bg-white overflow-hidden shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="bg-bg-gray-soft-secondary border-b border-border-gray-secondary hover:bg-bg-gray-soft-secondary">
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
                    <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                      {addon.name}
                    </p>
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
                    {addon.id === 'extra-live-slot' ? (
                      renderSlotAction()
                    ) : (
                      <QuantityStepper
                        value={quantities[addon.id] ?? 0}
                        onDecrement={() => handleQuantityChange(addon.id, -1)}
                        onIncrement={() => handleQuantityChange(addon.id, 1)}
                        ariaLabelPrefix={addon.name}
                      />
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );

  return (
    <div>
      <UpgradePlanBreadcrumb
        segments={[
          { label: 'Upgrade Plan', href: '/recruiter/upgrade-plan' },
          { label: 'See other plan limits' },
        ]}
      />

      <div className="p-spacing-4xl max-w-[1360px] mx-auto space-y-spacing-3xl">
        {/* Page Heading */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-xl">
          <div className="space-y-spacing-2xs">
            <h1 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
              See other plan limits
            </h1>
            <p className="text-body-sm text-text-gray-tertiary">
              Enhance your recruitment plan with optional add-ons.
            </p>
          </div>

          <Button
            type="button"
            disabled={totalSelected === 0}
            onClick={() => router.push('/recruiter/upgrade-plan/review')}
            className="h-9 rounded-lg bg-bg-brand-solid-primary px-spacing-2xl text-text-white text-label-xs font-label-xs-strong! hover:bg-bg-brand-solid-primary/90 disabled:bg-bg-brand-soft-secondary disabled:text-text-brand-primary/60 disabled:opacity-100 cursor-pointer shrink-0 w-fit"
          >
            Review Summary
          </Button>
        </div>

        {/* Add-on Type Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as 'monthly' | 'one-off')}
          className="w-full gap-spacing-2xl"
        >
          <TabsList className="bg-bg-gray-soft-secondary border border-border-gray-secondary h-11 p-1 rounded-xl w-fit justify-start">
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

          {/* Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-spacing-sm">
            {STATUS_FILTERS.map((filter) => {
              const isActive = statusFilter === filter.value;
              return (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => setStatusFilter(filter.value)}
                  className={cn(
                    'h-7 rounded-full border px-spacing-lg text-label-xs font-label-xs-strong! transition-colors cursor-pointer',
                    isActive
                      ? 'bg-bg-brand-solid-primary border-border-brand-primary text-text-white'
                      : 'bg-bg-white border-border-gray-primary text-text-gray-secondary hover:bg-bg-gray-soft-secondary',
                  )}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>

          <TabsContent value="monthly" className="space-y-spacing-4xl mt-0">
            {renderAllowancesGrid(
              monthlyLimits,
              'You have no monthly add-ons yet',
            )}
            {renderExtrasTable('Extras you can add', MONTHLY_ADDONS)}
          </TabsContent>

          <TabsContent value="one-off" className="space-y-spacing-4xl mt-0">
            {renderAllowancesGrid(
              oneOffLimits,
              'You have no one-off add-ons yet',
            )}
            {renderExtrasTable(
              'Add Available Other extras features',
              ONE_OFF_AVAILABLE_EXTRAS,
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
