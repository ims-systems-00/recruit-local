'use client';

import React from 'react';
import { CalendarClock } from 'lucide-react';
import type { SubscriptionDto } from '@rl/types';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import {
  useCancelPendingChange,
  useCanManageBilling,
} from '@/services/billing';

export default function PendingChangeBanner({
  subscription,
}: {
  subscription: SubscriptionDto;
}) {
  const canManage = useCanManageBilling();
  const { cancelPendingChange, isPending } = useCancelPendingChange();
  const { pendingChange } = subscription;

  if (!pendingChange) return null;

  return (
    <div className="rounded-2xl border border-border-gray-secondary bg-bg-white px-spacing-4xl py-spacing-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-xl">
      <div className="flex items-start gap-spacing-lg">
        <CalendarClock className="size-5 text-text-brand-primary shrink-0 mt-0.5" />
        <p className="text-body-sm text-text-gray-secondary">
          Your plan changes from {subscription.name} to{' '}
          <span className="font-body-sm-strong! text-text-gray-primary">
            {pendingChange.name}
          </span>{' '}
          on {formatDate(pendingChange.effectiveAt)}.
        </p>
      </div>
      {canManage && (
        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={() => cancelPendingChange()}
          className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! px-spacing-2xl cursor-pointer shrink-0"
        >
          Keep {subscription.name}
        </Button>
      )}
    </div>
  );
}
