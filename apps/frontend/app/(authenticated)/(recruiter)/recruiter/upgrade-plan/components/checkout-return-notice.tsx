'use client';

import React, { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { CHECKOUT_STATUS, SUBSCRIPTION_STATUS } from '@rl/types';
import { formatDate } from '@/lib/utils';
import { isAssessmentPack, useCheckoutStatus } from '@/services/billing';

const UPGRADE_PLAN_PATH = '/recruiter/upgrade-plan';

/** Handles the ?checkout=success|cancelled return from Stripe. */
export default function CheckoutReturnNotice() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const outcome = searchParams.get('checkout');
  const sessionId =
    outcome === 'success' ? searchParams.get('session_id') : null;
  const { checkout, isSettled, isTimedOut, isError, error } =
    useCheckoutStatus(sessionId);
  // strict mode runs effects twice, one toast is enough
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current || outcome !== 'cancelled') return;
    handled.current = true;
    toast.info("Checkout cancelled. You haven't been charged.");
    router.replace(UPGRADE_PLAN_PATH);
  }, [outcome, router]);

  useEffect(() => {
    if (handled.current || !sessionId) return;
    if (!isSettled && !isTimedOut && !isError) return;
    handled.current = true;

    if (checkout?.status === CHECKOUT_STATUS.EXPIRED) {
      toast.error('This checkout expired before it was paid. Please try again.');
    } else if (checkout?.assessments) {
      toast.success(
        `${checkout.assessments} AI assessments added. Use "Assess waiting" on a job to assess applications that were skipped.`,
      );
    } else if (checkout && isAssessmentPack(checkout.priceCode)) {
      toast.info(
        'Your payment is processing. Your AI assessments are added once it clears.',
      );
    } else if (checkout?.passEndsAt) {
      toast.success(
        `Your Single pass is active until ${formatDate(checkout.passEndsAt)}. You can post your job now.`,
      );
    } else if (
      checkout?.subscription?.status === SUBSCRIPTION_STATUS.INCOMPLETE
    ) {
      toast.info(
        'Your payment is processing. Your plan starts once it clears.',
      );
    } else if (isSettled) {
      toast.success('Your plan is active.');
    } else {
      toast.info(
        error?.message ||
          "We're still confirming your payment. Check back in a minute.",
      );
    }
    router.replace(UPGRADE_PLAN_PATH);
  }, [sessionId, isSettled, isTimedOut, isError, checkout, error, router]);

  if (!sessionId || isSettled || isTimedOut || isError) return null;

  return (
    <div className="px-spacing-4xl pt-spacing-4xl max-w-[1360px] mx-auto">
      <div className="rounded-xl border border-border-gray-secondary bg-bg-white px-spacing-3xl py-spacing-2xl shadow-xs flex items-center gap-spacing-lg">
        <Loader2 className="size-4 animate-spin text-text-brand-primary shrink-0" />
        <p className="text-body-sm text-text-gray-secondary">
          Confirming your payment. This usually takes a few seconds.
        </p>
      </div>
    </div>
  );
}
