'use client';

import React from 'react';
import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<string, string> = {
  paid: 'bg-bg-success-soft-primary border-border-success/20 text-text-success',
  open: 'bg-bg-error-soft-primary border-border-error-secondary text-text-error-primary',
};

export default function InvoiceStatusBadge({
  status,
}: {
  status: string | null;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-spacing-md py-spacing-3xs text-label-xs font-label-xs-strong! capitalize',
        STATUS_STYLES[status ?? ''] ??
          'bg-bg-gray-soft-secondary border-border-gray-secondary text-text-gray-secondary',
      )}
    >
      {status ?? 'Unknown'}
    </span>
  );
}
