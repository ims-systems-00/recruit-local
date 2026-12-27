'use client';

import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { AllowanceStatus, UsageAllowanceItem } from '../types';

const STATUS_BADGE_CONFIG: Record<
  AllowanceStatus,
  { label: string; className: string }
> = {
  enough_left: {
    label: 'Enough left',
    className:
      'bg-bg-success-soft-primary border-border-success/20 text-text-success',
  },
  running_low: {
    label: 'Running low',
    className:
      'bg-bg-warning-soft-primary border-border-warning/30 text-text-warning',
  },
  none_left: {
    label: 'None left',
    className:
      'bg-bg-error-soft-primary border-border-error-secondary text-text-error-primary',
  },
};

export function AllowanceStatusBadge({ status }: { status: AllowanceStatus }) {
  const config = STATUS_BADGE_CONFIG[status];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong! whitespace-nowrap shrink-0',
        config.className,
      )}
    >
      {config.label}
    </span>
  );
}

export default function UsageAllowanceCard({
  item,
  onActionClick,
}: {
  item: UsageAllowanceItem;
  onActionClick?: (item: UsageAllowanceItem) => void;
}) {
  const percentage =
    item.total > 0
      ? Math.min(100, Math.max(0, Math.round((item.used / item.total) * 100)))
      : 0;
  const isDepleted = item.status === 'none_left' || item.remaining === 0;

  return (
    <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs flex flex-col justify-between gap-spacing-xl">
      <div className="flex items-center justify-between gap-spacing-md">
        <h3 className="text-label-sm font-label-sm-strong! text-text-gray-primary">
          {item.title}
        </h3>
        {item.status && <AllowanceStatusBadge status={item.status} />}
      </div>

      <div className="flex items-baseline gap-spacing-xs">
        <span className="text-heading-sm font-heading-sm-strong! text-text-gray-primary tabular-nums">
          {item.remaining}
        </span>
        <span className="text-label-xs text-text-gray-tertiary">
          {item.remainingUnit ?? 'Left'}
        </span>
      </div>

      <div className="space-y-spacing-md">
        <div
          role="progressbar"
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${item.title} usage`}
          className="relative h-2 w-full overflow-hidden rounded-full bg-bg-gray-soft-quaternary"
        >
          <div
            className={cn(
              'h-full rounded-full transition-all',
              isDepleted ? 'bg-bg-warning-solid' : 'bg-bg-brand-solid-primary',
            )}
            style={{ width: `${percentage}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-spacing-md">
          <span className="text-label-xs font-label-xs-strong! text-text-gray-primary">
            {item.usedLabel}
          </span>

          {item.actionHref ? (
            <Link
              href={item.actionHref}
              className="text-label-xs font-label-xs-strong! text-text-brand-primary hover:underline shrink-0"
            >
              {item.actionLabel}
            </Link>
          ) : onActionClick ? (
            <button
              type="button"
              onClick={() => onActionClick(item)}
              className="text-label-xs font-label-xs-strong! text-text-brand-primary hover:underline cursor-pointer shrink-0"
            >
              {item.actionLabel}
            </button>
          ) : (
            <span className="text-label-xs text-text-gray-tertiary shrink-0">
              {item.actionLabel}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
