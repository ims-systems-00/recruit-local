'use client';

import React from 'react';
import Link from 'next/link';
import { Coffee } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function UsageEmptyStateCard({
  title,
  description,
  actionLabel,
  actionHref,
  onActionClick,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onActionClick?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border-gray-primary bg-bg-white px-spacing-4xl py-spacing-6xl flex flex-col items-center justify-center text-center gap-spacing-md">
      <div className="flex size-12 items-center justify-center rounded-full bg-bg-brand-soft-primary text-text-brand-primary">
        <Coffee className="size-6" />
      </div>

      <div className="space-y-spacing-2xs max-w-md">
        <h3 className="text-label-sm font-label-sm-strong! text-text-gray-primary">
          {title}
        </h3>
        <p className="text-body-xs text-text-gray-tertiary">{description}</p>
      </div>

      {actionLabel &&
        (actionHref ? (
          <Button
            asChild
            className="mt-spacing-xs h-9 rounded-lg bg-bg-brand-solid-primary px-spacing-2xl text-text-white text-label-xs font-label-xs-strong! hover:bg-bg-brand-solid-primary/90"
          >
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
        ) : (
          <Button
            type="button"
            onClick={onActionClick}
            className="mt-spacing-xs h-9 rounded-lg bg-bg-brand-solid-primary px-spacing-2xl text-text-white text-label-xs font-label-xs-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
          >
            {actionLabel}
          </Button>
        ))}
    </div>
  );
}
