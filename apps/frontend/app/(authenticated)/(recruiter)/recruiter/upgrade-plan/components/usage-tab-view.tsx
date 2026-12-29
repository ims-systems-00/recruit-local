'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { SubscriptionDto } from '@rl/types';
import { cn, formatDate } from '@/lib/utils';
import { useUsage } from '@/services/billing';
import { BOUGHT_CREDITS, MONTHLY_ALLOWANCES, PLAN_LIMITS } from '../data';
import { UsageAllowanceItem } from '../types';
import {
  extraAssessmentsCard,
  extraSlotsCard,
  liveVacanciesCard,
  monthlyAssessmentsCard,
  slotCount,
} from '../usage-cards';
import UsageAllowanceCard from './usage-allowance-card';
import UsageEmptyStateCard from './usage-empty-state-card';

function getCardGridClass(count: number) {
  if (count <= 1) return 'grid grid-cols-1 gap-spacing-2xl';
  if (count === 2) return 'grid grid-cols-1 md:grid-cols-2 gap-spacing-2xl';
  return 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-spacing-2xl';
}

function AllowanceSectionGrid({
  items,
  emptyTitle,
  emptyDescription,
  emptyActionLabel,
  emptyActionHref,
  onActionClick,
}: {
  items: UsageAllowanceItem[];
  emptyTitle: string;
  emptyDescription: string;
  emptyActionLabel: string;
  emptyActionHref: string;
  onActionClick?: (item: UsageAllowanceItem) => void;
}) {
  if (items.length === 0) {
    return (
      <UsageEmptyStateCard
        title={emptyTitle}
        description={emptyDescription}
        actionLabel={emptyActionLabel}
        actionHref={emptyActionHref}
      />
    );
  }

  return (
    <div className={getCardGridClass(items.length)}>
      {items.map((item) => (
        <UsageAllowanceCard
          key={item.id}
          item={item}
          onActionClick={onActionClick}
        />
      ))}
    </div>
  );
}

/** The onBuy callbacks are left out for people who can't buy. */
export default function UsageTabView({
  subscription,
  onBuyAssessments,
  onBuySlots,
}: {
  subscription: SubscriptionDto;
  onBuyAssessments?: () => void;
  onBuySlots?: () => void;
}) {
  const { usage } = useUsage();
  const access = onBuyAssessments ? 'buy' : 'ask_admin';
  const assessments = usage?.aiAssessmentsPerMonth;
  const monthlyCard = assessments
    ? monthlyAssessmentsCard(assessments, access)
    : null;
  const monthlyAllowances = monthlyCard
    ? [monthlyCard, ...MONTHLY_ALLOWANCES]
    : MONTHLY_ALLOWANCES;
  const boughtCredits =
    assessments?.extraRemaining === undefined
      ? BOUGHT_CREDITS
      : [extraAssessmentsCard(assessments, access), ...BOUGHT_CREDITS];

  const liveJobs = usage?.liveJobs;
  const slots = slotCount(subscription.addOns);
  const planLimits = [
    liveJobs ? liveVacanciesCard(liveJobs, slots) : null,
    liveJobs
      ? extraSlotsCard(liveJobs, slots, onBuySlots ? 'buy' : 'ask_admin')
      : null,
    ...PLAN_LIMITS,
  ].filter((item) => item !== null);

  const planDisplayName = subscription.name.toLowerCase().includes('plan')
    ? subscription.name
    : `${subscription.name} plan`;

  const periodLabel =
    subscription.currentPeriodStart && subscription.currentPeriodEnd
      ? `${formatDate(subscription.currentPeriodStart)} - ${formatDate(subscription.currentPeriodEnd)}`
      : '13 Apr, 2026 - 12 May, 2026';

  const nextPaymentLabel = subscription.renewsAt
    ? formatDate(subscription.renewsAt)
    : '13 May, 2026';

  const resetDateShort = subscription.currentPeriodEnd
    ? formatDate(subscription.currentPeriodEnd)
    : '13 May';

  return (
    <div className="space-y-spacing-4xl">
      {/* Plan Title + Compare Plans */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-xl">
        <div className="flex items-center gap-spacing-md flex-wrap">
          <h2 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
            {planDisplayName}
          </h2>
          <span className="inline-flex items-center rounded-md border border-border-brand-primary/40 bg-bg-brand-soft-primary px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong! text-text-brand-primary">
            Current Plan
          </span>
        </div>

        <Link
          href="/recruiter/upgrade-plan/plans"
          className="inline-flex items-center justify-center gap-spacing-xs h-9 rounded-lg bg-bg-brand-solid-primary px-spacing-xl text-text-white text-label-xs font-label-xs-strong! hover:bg-bg-brand-solid-primary/90 transition-colors shrink-0 w-fit"
        >
          <span>Compare plans</span>
          <ArrowUpRight className="size-4" />
        </Link>
      </div>

      {/* Period / Reset / Next Payment Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-spacing-2xl">
        <div className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-2xl shadow-xs space-y-spacing-2xs">
          <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
            {periodLabel}
          </p>
          <p className="text-body-xs text-text-gray-tertiary">Period</p>
        </div>

        <div className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-2xl shadow-xs space-y-spacing-2xs">
          <p className="text-label-sm font-label-sm-strong! text-text-brand-primary">
            9 days
          </p>
          <p className="text-body-xs text-text-gray-tertiary">
            Monthly allowances reset in
          </p>
        </div>

        <div className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-2xl shadow-xs space-y-spacing-2xs">
          <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
            {nextPaymentLabel}
          </p>
          <p className="text-body-xs text-text-gray-tertiary">
            Next Payment Date
          </p>
        </div>
      </div>

      {/* Monthly allowances */}
      <section className="space-y-spacing-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-lg">
          <div className="space-y-spacing-3xs">
            <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
              Monthly allowances
            </h3>
            <p className="text-body-xs text-text-gray-tertiary">
              These refresh on {resetDateShort}. Anything you do not use does
              not carry over.
            </p>
          </div>

          <Link
            href="/recruiter/upgrade-plan/plan-limits"
            className={cn(
              'inline-flex items-center justify-center h-9 rounded-lg bg-bg-brand-solid-primary px-spacing-xl text-text-white text-label-xs font-label-xs-strong! hover:bg-bg-brand-solid-primary/90 transition-colors shrink-0 w-fit',
            )}
          >
            See All plans limits
          </Link>
        </div>

        <AllowanceSectionGrid
          items={monthlyAllowances}
          onActionClick={onBuyAssessments}
          emptyTitle="You have no one time add-ons yet"
          emptyDescription="Add smaller extras like social promotion or job board distribution without changing your plan. You can remove them any time."
          emptyActionLabel="Browse Features"
          emptyActionHref="/recruiter/upgrade-plan/plan-limits"
        />
      </section>

      {/* Plan limits */}
      <section className="space-y-spacing-2xl">
        <div className="space-y-spacing-3xs">
          <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
            Plan limits
          </h3>
          <p className="text-body-xs text-text-gray-tertiary">
            How much your {subscription.name} plan allows at any one time. These
            don&apos;t reset.
          </p>
        </div>

        <AllowanceSectionGrid
          items={planLimits}
          onActionClick={onBuySlots}
          emptyTitle="You have no monthly add-ons yet"
          emptyDescription="Add smaller extras like social promotion or job board distribution without changing your plan. You can remove them any time."
          emptyActionLabel="Browse Features"
          emptyActionHref="/recruiter/upgrade-plan/plan-limits"
        />
      </section>

      {/* Bought credits */}
      <section className="space-y-spacing-2xl">
        <div className="space-y-spacing-3xs">
          <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
            Bought credits
          </h3>
          <p className="text-body-xs text-text-gray-tertiary">
            Kept separate from your monthly featured credits.
          </p>
        </div>

        <AllowanceSectionGrid
          items={boughtCredits}
          onActionClick={onBuyAssessments}
          emptyTitle="You have no Bought credits yet"
          emptyDescription="Add smaller extras like social promotion or job board distribution without changing your plan. You can remove them any time."
          emptyActionLabel="Browse Credits"
          emptyActionHref="/recruiter/upgrade-plan/plan-limits"
        />
      </section>

      {/* Footer note */}
      <p className="text-center text-body-xs text-text-gray-tertiary pt-spacing-md">
        Unlimited features, such as Talent pool, Events and Candidate search,
        aren&apos;t counted here.{' '}
        <Link
          href="/recruiter/upgrade-plan/plans"
          className="font-label-xs-strong! text-text-brand-primary hover:underline"
        >
          See what&apos;s included in {subscription.name}
        </Link>
      </p>
    </div>
  );
}
