'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatDate } from '@/lib/utils';
import { useSetAddOnRenewal } from '@/services/billing';
import { SLOT_PRICE_CODE } from '../usage-cards';
import QuantityStepper from './quantity-stepper';

interface RemoveSlotsProps {
  total: number;
  /** How many are already set to end. */
  ending: number;
  endsAt: string | null;
}

// mounted each time the dialog opens, so the number starts fresh
function RemoveSlotsForm({
  total,
  ending,
  endsAt,
  onClose,
}: RemoveSlotsProps & { onClose: () => void }) {
  const [quantity, setQuantity] = useState(ending || 1);
  const { setAddOnRenewal, isPending } = useSetAddOnRenewal();
  const endDate = formatDate(endsAt ?? undefined);

  const handleConfirm = () =>
    setAddOnRenewal({
      input: { priceCode: SLOT_PRICE_CODE, quantity: total - quantity },
      onSuccessCallback: onClose,
    });

  return (
    <div className="space-y-spacing-2xl">
      <div className="flex items-center justify-between">
        <span className="text-label-sm text-text-gray-secondary">
          Slots to remove (you have {total})
        </span>
        <QuantityStepper
          value={quantity}
          min={1}
          max={total}
          ariaLabelPrefix="slots to remove"
          disabled={isPending}
          onDecrement={() => setQuantity((value) => value - 1)}
          onIncrement={() => setQuantity((value) => value + 1)}
        />
      </div>

      <p className="text-body-sm text-text-gray-secondary leading-relaxed">
        You can use them until{' '}
        <span className="font-body-sm-strong! text-text-gray-primary">
          {endDate}
        </span>
        , and they won&apos;t be charged again. There&apos;s no refund for the
        rest of this year.
      </p>
      <p className="text-body-xs text-text-gray-tertiary">
        Vacancies that are live on that day stay live. If you&apos;re over your
        new limit, you&apos;ll need to close some before publishing another.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl pt-spacing-xs">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
        >
          Go back
        </Button>
        <Button
          type="button"
          onClick={handleConfirm}
          disabled={isPending || quantity === ending}
          className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
        >
          Remove {quantity} {quantity === 1 ? 'slot' : 'slots'}
        </Button>
      </div>
    </div>
  );
}

export default function RemoveSlotsDialog({
  open,
  onOpenChange,
  ...form
}: RemoveSlotsProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-2xl bg-bg-white border-border-gray-secondary p-spacing-4xl gap-spacing-3xl">
        <DialogHeader className="text-left space-y-spacing-md">
          <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
            Remove Extra Live slots
          </DialogTitle>
          <DialogDescription className="sr-only">
            Choose how many slots stop when your plan renews.
          </DialogDescription>
        </DialogHeader>
        <RemoveSlotsForm {...form} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
