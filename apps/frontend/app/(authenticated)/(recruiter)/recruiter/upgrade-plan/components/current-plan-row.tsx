import React from 'react';
import { cn } from '@/lib/utils';

export const planBadgeClass =
  'inline-flex items-center rounded-md px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong!';

interface CurrentPlanRowProps {
  title: React.ReactNode;
  description?: string | null;
  note?: string | null;
  price?: string | null;
  priceUnit?: string;
  action: React.ReactNode;
}

export default function CurrentPlanRow({
  title,
  description,
  note,
  price,
  priceUnit,
  action,
}: CurrentPlanRowProps) {
  return (
    <div className="rounded-2xl border border-border-gray-secondary bg-bg-white px-spacing-4xl py-spacing-3xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-2xl">
      <div className="space-y-spacing-2xs">
        <div className="flex items-center gap-spacing-sm flex-wrap">
          <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
            {title}
          </h3>
          <span
            className={cn(
              planBadgeClass,
              'bg-bg-success-soft-primary border border-border-success/20 text-text-success',
            )}
          >
            Current
          </span>
        </div>
        {description && (
          <p className="text-label-xs text-text-gray-tertiary">{description}</p>
        )}
        {note && (
          <p className="text-label-xs text-text-gray-quaternary">{note}</p>
        )}
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-spacing-3xl shrink-0">
        {price && (
          <div className="flex items-baseline gap-spacing-xs">
            <span className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
              {price}
            </span>
            {priceUnit && (
              <span className="text-label-xs text-text-gray-quaternary">
                {priceUnit}
              </span>
            )}
          </div>
        )}

        {action}
      </div>
    </div>
  );
}
