'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { SubscriptionDto } from '@rl/types';
import { cn, formatDate } from '@/lib/utils';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { useUsage } from '@/services/billing';
import {
  BOUGHT_CREDITS,
  MONTHLY_ALLOWANCES,
  PLAN_LIMITS,
  USAGE_ATTENTION_ITEMS,
} from '../data';
import { UsageAllowanceItem } from '../types';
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

// the pack total isn't tracked here, so the card shows what's left
const extraAssessmentsCard = (
  remaining: number,
  canBuy: boolean,
): UsageAllowanceItem => ({
  id: 'extra-ai-assessments',
  title: 'Extra AI assessments',
  status: remaining === 0 ? 'none_left' : 'enough_left',
  remaining,
  remainingUnit: 'Left',
  used: 0,
  total: 0,
  usedLabel: 'Used after your monthly allowance',
  actionLabel: canBuy ? 'Buy more' : 'Ask your admin',
});

/** onBuyAssessments is left out for people who can't buy. */
export default function UsageTabView({
  subscription,
  onBuyAssessments,
}: {
  subscription: SubscriptionDto;
  onBuyAssessments?: () => void;
}) {
  const [attentionOpen, setAttentionOpen] = useState(true);
  const { usage } = useUsage();
  const extraAssessments = usage?.aiAssessmentsPerMonth?.extraRemaining;
  const boughtCredits =
    extraAssessments === undefined
      ? BOUGHT_CREDITS
      : [
          extraAssessmentsCard(extraAssessments, !!onBuyAssessments),
          ...BOUGHT_CREDITS,
        ];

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

      {/* Collapsible Attention Banner */}
      {USAGE_ATTENTION_ITEMS.length > 0 && (
        <Collapsible
          open={attentionOpen}
          onOpenChange={setAttentionOpen}
          className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-2xl shadow-xs"
        >
          <CollapsibleTrigger className="flex w-full items-center justify-between gap-spacing-xl text-left cursor-pointer">
            <div className="flex items-start gap-spacing-lg">
              <AlertCircle className="size-5 text-fg-warning shrink-0 mt-0.5" />
              <div className="space-y-spacing-3xs">
                <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                  {USAGE_ATTENTION_ITEMS.length} allowances need attention
                </p>
                <p className="text-body-xs text-text-gray-tertiary">
                  2 used up &middot; 1 running low
                </p>
              </div>
            </div>
            <span className="text-fg-gray-tertiary hover:text-text-gray-primary transition-colors">
              {attentionOpen ? (
                <ChevronUp className="size-4" />
              ) : (
                <ChevronDown className="size-4" />
              )}
            </span>
          </CollapsibleTrigger>

          <CollapsibleContent className="mt-spacing-2xl">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-spacing-xl">
              {USAGE_ATTENTION_ITEMS.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-xl flex items-start justify-between gap-spacing-md"
                >
                  <div className="space-y-spacing-3xs min-w-0">
                    <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                      {item.title}
                    </p>
                    <p className="text-body-xs text-text-gray-tertiary">
                      {item.statusText}
                    </p>
                  </div>
                  <Link
                    href={item.actionHref}
                    className="text-label-xs font-label-xs-strong! text-text-brand-primary hover:underline shrink-0"
                  >
                    {item.actionLabel}
                  </Link>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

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
          items={MONTHLY_ALLOWANCES}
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
          items={PLAN_LIMITS}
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

        <div className="rounded-xl border border-border-gray-secondary bg-bg-white px-spacing-2xl py-spacing-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-md">
          <div className="flex items-start sm:items-center gap-spacing-md">
            <AlertCircle className="size-4 text-fg-warning shrink-0 mt-0.5 sm:mt-0" />
            <p className="text-body-xs text-text-gray-tertiary">
              <span className="font-label-xs-strong! text-text-gray-primary">
                Use them by 4 April 2027 (in 11 months).
              </span>{' '}
              Unused credits are lost after that.
            </p>
          </div>
          <Link
            href="/recruiter/upgrade-plan/plan-limits"
            className="text-label-xs font-label-xs-strong! text-text-brand-primary hover:underline shrink-0"
          >
            Buy more credits
          </Link>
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
