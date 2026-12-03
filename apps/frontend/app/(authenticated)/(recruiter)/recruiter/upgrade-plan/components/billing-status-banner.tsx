'use client';

import React from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import {
  ENTITLEMENT_ACCESS,
  Entitlements,
  SUBSCRIPTION_STATUS,
  SubscriptionDto,
} from '@rl/types';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import { useBillingPortal, useCanManageBilling } from '@/services/billing';

export default function BillingStatusBanner({
  subscription,
  entitlements,
}: {
  subscription: SubscriptionDto;
  entitlements?: Entitlements;
}) {
  const canManage = useCanManageBilling();
  const { openBillingPortal, isPending } = useBillingPortal();

  if (subscription.status === SUBSCRIPTION_STATUS.INCOMPLETE) {
    return (
      <div className="rounded-2xl border border-border-gray-secondary bg-bg-white px-spacing-4xl py-spacing-2xl shadow-xs flex items-center gap-spacing-lg">
        <Loader2 className="size-5 animate-spin text-text-brand-primary shrink-0" />
        <p className="text-body-sm text-text-gray-secondary">
          Your first payment is still processing. Your plan starts once it
          clears.
        </p>
      </div>
    );
  }

  if (subscription.status !== SUBSCRIPTION_STATUS.PAST_DUE) return null;

  const isBlocked = entitlements?.access === ENTITLEMENT_ACCESS.BLOCKED;
  const graceEndsAt = subscription.graceEndsAt ?? entitlements?.graceEndsAt;

  return (
    <div className="rounded-2xl border border-border-error-secondary bg-bg-error-soft-primary px-spacing-4xl py-spacing-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-xl">
      <div className="flex items-start gap-spacing-lg">
        <AlertTriangle className="size-5 text-text-error-primary shrink-0 mt-0.5" />
        <p className="text-body-sm text-text-gray-primary">
          {isBlocked
            ? 'Your payment is overdue, so paid features are paused until the invoice is paid.'
            : `Your last payment failed. Update your payment method${
                graceEndsAt ? ` by ${formatDate(graceEndsAt)}` : ''
              } to keep your plan's features.`}
        </p>
      </div>
      {canManage && (
        <Button
          type="button"
          disabled={isPending}
          onClick={() => openBillingPortal()}
          className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-2xl hover:bg-bg-brand-solid-primary/90 cursor-pointer shrink-0"
        >
          Update payment method
        </Button>
      )}
    </div>
  );
}
