import React from 'react';

/** One row of a price summary, label on the left and amount on the right. */
export default function PriceLine({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-spacing-lg text-label-sm">
      <span
        className={
          strong
            ? 'font-label-sm-strong! text-text-gray-primary'
            : 'text-text-gray-tertiary'
        }
      >
        {label}
      </span>
      <span className="font-label-sm-strong! text-text-gray-primary">
        {value}
      </span>
    </div>
  );
}
