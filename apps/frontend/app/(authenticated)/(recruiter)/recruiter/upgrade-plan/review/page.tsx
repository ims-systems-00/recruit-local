'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Checkbox } from '@/components/ui/checkbox';
import { formatDate } from '@/lib/utils';
import {
  formatPence,
  useCanManageBilling,
  useCheckoutQuote,
} from '@/services/billing';
import UpgradePlanBreadcrumb from '../components/upgrade-plan-breadcrumb';
import PaymentDueCard from '../components/payment-due-card';
import {
  PaymentDueCardSkeleton,
  ReviewSummaryCardsSkeleton,
} from '../components/upgrade-plan-skeletons';
import { useSelectedPlan } from '../hooks/use-selected-plan';
import { useUpgradePlan } from '../context/upgrade-plan-context';

export default function ReviewOrderSummaryPage() {
  const router = useRouter();
  const canManage = useCanManageBilling();
  const { acceptedTermsVersion, setAcceptedTermsVersion } = useUpgradePlan();
  const {
    plan,
    isSinglePass,
    currency,
    taxName,
    isLoading: isPlanLoading,
    isError: isPlanError,
    error: planError,
  } = useSelectedPlan();
  const {
    quote,
    isLoading: isQuoteLoading,
    isError: isQuoteError,
    error: quoteError,
  } = useCheckoutQuote(plan?.purchasable ? plan.priceCode : null);
  const [termsChecked, setTermsChecked] = useState(
    !!acceptedTermsVersion &&
      acceptedTermsVersion === quote?.terms.version,
  );

  const money = (pence: number, fixed = false) =>
    formatPence(pence, { currency, fixed });
  const termsVersion = quote?.terms.version ?? null;
  const canContinue = canManage && !!quote && !!termsVersion && termsChecked;

  const handleContinue = () => {
    if (!canContinue) return;
    setAcceptedTermsVersion(termsVersion);
    router.push('/recruiter/upgrade-plan/checkout');
  };

  const backHref = isSinglePass
    ? '/recruiter/upgrade-plan/plans'
    : '/recruiter/upgrade-plan/customise';
  const isLoading = isPlanLoading || isQuoteLoading;
  const errorMessage = isPlanError
    ? planError?.message
    : isQuoteError
      ? quoteError?.message
      : null;

  return (
    <div>
      <UpgradePlanBreadcrumb
        segments={[
          { label: 'Upgrade Plan', href: '/recruiter/upgrade-plan' },
          { label: 'Explore more plans', href: '/recruiter/upgrade-plan/plans' },
          ...(isSinglePass
            ? []
            : [
                {
                  label: 'Customise Your Plan',
                  href: '/recruiter/upgrade-plan/customise',
                },
              ]),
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
            Check your plan and accept the terms before you pay.
          </p>
        </div>

        {errorMessage && (
          <p className="text-body-sm text-text-gray-tertiary">
            {errorMessage}
          </p>
        )}

        {/* 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-spacing-4xl items-start">
          {/* Left Column: Breakdown Cards */}
          <div className="lg:col-span-8 space-y-spacing-3xl">
            {isLoading && <ReviewSummaryCardsSkeleton />}

            {quote && (
              <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs space-y-spacing-xl">
                <div className="flex items-center justify-between gap-spacing-xl">
                  <h2 className="text-label-md font-label-md-strong! text-text-gray-primary">
                    Plan : {quote.name}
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
                    {money(quote.netAmount)}
                  </span>
                  <span className="text-label-xs text-text-gray-quaternary">
                    {isSinglePass ? 'One-off' : 'Per Year'} (excl.{' '}
                    {taxName})
                  </span>
                </div>
                {isSinglePass ? (
                  <p className="text-body-xs text-text-gray-tertiary">
                    One live job at a time until{' '}
                    {formatDate(quote.passEndsAt ?? undefined)}. Doesn&apos;t
                    renew.
                  </p>
                ) : (
                  <p className="text-body-xs text-text-gray-tertiary">
                    Starts {formatDate(quote.startsAt)} and renews on{' '}
                    {formatDate(quote.renewsAt ?? undefined)}.{' '}
                    {quote.minimumTermMonths}-month minimum term
                    {quote.commitmentEndAt &&
                      `, until ${formatDate(quote.commitmentEndAt)}`}
                    .
                  </p>
                )}
              </div>
            )}

            {quote && (
              <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs space-y-spacing-xs">
                <div className="flex items-center justify-between gap-spacing-xl">
                  <p className="text-label-md font-label-md-strong! text-text-gray-primary">
                    {taxName} ({quote.taxPercentage}%)
                  </p>
                  <p className="text-label-lg font-label-lg-strong! text-text-gray-primary">
                    {money(quote.taxAmount, true)}
                  </p>
                </div>
                {quote.taxIsEstimate && (
                  <p className="text-body-xs text-text-gray-tertiary">
                    Estimated. The final {taxName} is worked out from your
                    billing address at checkout.
                  </p>
                )}
              </div>
            )}

            {quote && (
              <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs">
                {termsVersion ? (
                  <label className="flex items-start gap-spacing-lg cursor-pointer">
                    <Checkbox
                      checked={termsChecked}
                      disabled={!canManage}
                      onCheckedChange={(checked) =>
                        setTermsChecked(checked === true)
                      }
                      className="mt-0.5"
                    />
                    <span className="text-body-sm text-text-gray-secondary">
                      I have read and accept the{' '}
                      {quote.terms.url ? (
                        <a
                          href={quote.terms.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-label-sm-strong! text-text-brand-primary hover:underline"
                        >
                          terms of service
                        </a>
                      ) : (
                        'terms of service'
                      )}{' '}
                      for this plan.
                    </span>
                  </label>
                ) : (
                  <p className="text-body-sm text-text-gray-tertiary">
                    The terms of service aren&apos;t available yet, so checkout
                    is closed for now.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Payment Due Card */}
          <div className="lg:col-span-4 lg:sticky lg:top-6">
            {isPlanLoading && !plan && <PaymentDueCardSkeleton showSecondary />}
            {plan && (
              <PaymentDueCard
                plan={plan}
                currency={currency}
                taxName={taxName}
                primaryLabel="Continue & Checkout"
                primaryDisabled={!canContinue}
                onPrimaryClick={handleContinue}
                secondaryLabel="Cancel"
                onSecondaryClick={() => router.push(backHref)}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
