'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard, FileText } from 'lucide-react';
import type { CheckoutMethod } from '@rl/types';
import { cn, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  formatPence,
  useCanManageBilling,
  useCheckoutQuote,
  useStartCheckout,
} from '@/services/billing';
import UpgradePlanBreadcrumb from '../components/upgrade-plan-breadcrumb';
import { CheckoutBodySkeleton } from '../components/upgrade-plan-skeletons';
import { useSelectedPlan } from '../hooks/use-selected-plan';
import { useUpgradePlan } from '../context/upgrade-plan-context';

const PAYMENT_METHODS: {
  value: CheckoutMethod;
  label: string;
  hint: string;
  icon: React.ElementType;
}[] = [
  {
    value: 'checkout',
    label: 'Pay by card',
    hint: "You'll pay on Stripe's secure page. We never see your card details.",
    icon: CreditCard,
  },
  {
    value: 'invoice',
    label: 'Pay by invoice',
    hint: "We'll email you an invoice to pay by bank transfer. Approved accounts only.",
    icon: FileText,
  },
];

export default function CheckoutPage() {
  const router = useRouter();
  const canManage = useCanManageBilling();
  const { acceptedTermsVersion } = useUpgradePlan();
  const {
    plan,
    isSinglePass,
    currency,
    taxName,
    isLoading: isPlanLoading,
  } = useSelectedPlan();
  const {
    quote,
    isLoading: isQuoteLoading,
    isError: isQuoteError,
    error: quoteError,
  } = useCheckoutQuote(plan?.purchasable ? plan.priceCode : null);
  const { startCheckout, isPending } = useStartCheckout();
  const [paymentMethod, setPaymentMethod] =
    useState<CheckoutMethod>('checkout');

  const money = (pence: number) => formatPence(pence, { currency, fixed: true });
  // a Single pass is card only
  const methods = isSinglePass
    ? PAYMENT_METHODS.filter((method) => method.value === 'checkout')
    : PAYMENT_METHODS;
  const activeMethod = PAYMENT_METHODS.find(
    (method) => method.value === paymentMethod,
  )!;

  const handlePay = () => {
    if (!quote || !acceptedTermsVersion) return;
    startCheckout({
      input: {
        priceCode: quote.priceCode,
        acceptTerms: true,
        termsVersion: acceptedTermsVersion,
        paymentMethod,
      },
      onSuccessCallback: ({ subscriptionId }) => {
        if (!subscriptionId) return;
        router.push(
          `/recruiter/upgrade-plan?checkout=success&session_id=${subscriptionId}`,
        );
      },
    });
  };

  const renderBody = () => {
    if (isPlanLoading || isQuoteLoading) {
      return <CheckoutBodySkeleton />;
    }

    if (isQuoteError || !quote) {
      return (
        <p className="text-body-sm text-text-gray-tertiary">
          {quoteError?.message || "We couldn't load this plan."}
        </p>
      );
    }

    if (!acceptedTermsVersion) {
      return (
        <div className="space-y-spacing-xl">
          <p className="text-body-sm text-text-gray-tertiary">
            Accept the terms of service on the review page before you pay.
          </p>
          <Button
            type="button"
            onClick={() => router.push('/recruiter/upgrade-plan/review')}
            className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-3xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
          >
            Back to review
          </Button>
        </div>
      );
    }

    return (
      <>
        {/* Method Selection */}
        <div className="space-y-spacing-xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-2xl">
            {methods.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setPaymentMethod(value)}
                className={cn(
                  'flex items-center gap-spacing-xl rounded-xl border p-spacing-2xl text-left transition-all cursor-pointer',
                  paymentMethod === value
                    ? 'border-border-brand-primary bg-bg-white shadow-xs'
                    : 'border-border-gray-secondary bg-bg-white hover:border-border-gray-primary',
                )}
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-bg-gray-soft-secondary text-text-gray-secondary shrink-0">
                  <Icon className="size-5" />
                </span>
                <span className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                  {label}
                </span>
              </button>
            ))}
          </div>
          <p className="text-body-xs text-text-gray-tertiary">
            {activeMethod.hint}
          </p>
        </div>

        {/* Pricing Lines */}
        <div className="divide-y divide-border-gray-secondary border-t border-border-gray-secondary">
          <div className="flex items-center justify-between py-spacing-xl text-label-sm">
            <span className="text-text-gray-tertiary">
              {isSinglePass
                ? `${quote.name} pass, one live job until ${formatDate(quote.passEndsAt ?? undefined)}`
                : `${quote.name} Plan, billed yearly`}
            </span>
            <span className="font-label-sm-strong! text-text-gray-primary">
              {money(quote.netAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between py-spacing-xl text-label-sm">
            <span className="text-text-gray-tertiary">
              {taxName} ({quote.taxPercentage}%)
              {quote.taxIsEstimate && ', estimated'}
            </span>
            <span className="font-label-sm-strong! text-text-gray-primary">
              {money(quote.taxAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between py-spacing-xl text-label-md">
            <span className="font-label-md-strong! text-text-gray-primary">
              Total
            </span>
            <span className="font-label-md-strong! text-text-gray-primary">
              {money(quote.grossAmount)}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-spacing-xl border-t border-border-gray-secondary pt-spacing-3xl">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push('/recruiter/upgrade-plan/review')}
            className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! px-spacing-2xl cursor-pointer"
          >
            Previous
          </Button>
          <Button
            type="button"
            onClick={handlePay}
            disabled={!canManage || isPending}
            className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-3xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
          >
            {paymentMethod === 'checkout'
              ? `Pay ${money(quote.grossAmount)}`
              : 'Send me the invoice'}
          </Button>
        </div>
      </>
    );
  };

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
          {
            label: 'Review order Summary',
            href: '/recruiter/upgrade-plan/review',
          },
          { label: 'Checkout' },
        ]}
      />

      <div className="p-spacing-4xl max-w-[1360px] mx-auto">
        <div className="max-w-[780px] mx-auto rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-4xl shadow-xs space-y-spacing-4xl">
          <h2 className="text-label-lg font-label-lg-strong! text-text-gray-primary">
            Choose a payment method
          </h2>
          {renderBody()}
        </div>
      </div>
    </div>
  );
}
