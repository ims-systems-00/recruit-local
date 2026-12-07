'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function QuantityStepper({
  value,
  onDecrement,
  onIncrement,
  min = 0,
  max = 99,
  ariaLabelPrefix = 'Quantity',
  disabled = false,
}: {
  value: number;
  onDecrement: () => void;
  onIncrement: () => void;
  min?: number;
  max?: number;
  ariaLabelPrefix?: string;
  disabled?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-spacing-lg">
      <button
        type="button"
        onClick={onDecrement}
        disabled={disabled || value <= min}
        aria-label={`Decrease ${ariaLabelPrefix}`}
        className={cn(
          'flex size-7 items-center justify-center rounded-full border border-border-gray-primary bg-bg-white text-text-gray-secondary transition-colors cursor-pointer hover:bg-bg-gray-soft-secondary disabled:opacity-40 disabled:cursor-not-allowed',
        )}
      >
        <Minus className="size-3.5" />
      </button>
      <span className="min-w-5 text-center text-label-sm font-label-sm-strong! text-text-gray-primary tabular-nums">
        {value}
      </span>
      <button
        type="button"
        onClick={onIncrement}
        disabled={disabled || value >= max}
        aria-label={`Increase ${ariaLabelPrefix}`}
        className={cn(
          'flex size-7 items-center justify-center rounded-full border border-border-gray-primary bg-bg-white text-text-gray-secondary transition-colors cursor-pointer hover:bg-bg-gray-soft-secondary disabled:opacity-40 disabled:cursor-not-allowed',
        )}
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
