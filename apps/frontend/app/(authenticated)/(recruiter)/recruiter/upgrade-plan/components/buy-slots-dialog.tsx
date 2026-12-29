'use client';

import React, { useState } from 'react';
import { BILLING_PRICE_CODE } from '@rl/types';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  formatPence,
  MAX_ADDONS_PER_PURCHASE,
  useAddOnPreview,
  useBuyAddOn,
  usePricing,
} from '@/services/billing';
import AwaitingPayment from './awaiting-payment';
import QuantityStepper from './quantity-stepper';
import { PlanChangePreviewSkeleton } from './upgrade-plan-skeletons';
import PriceLine from './price-line';

/** Adds Extra Live slots to the plan, paid with the saved card. */
export default function BuySlotsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const [termsChecked, setTermsChecked] = useState(false);
  const [awaitingPayment, setAwaitingPayment] = useState(false);

  const { pricing } = usePricing();
  const { preview, isLoading, isFetching, isError, error } =
    useAddOnPreview(BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL, quantity, {
      enabled: open && !awaitingPayment,
    });
  const { buyAddOn, isPending } = useBuyAddOn();

  const currency = pricing?.currency ?? 'gbp';
  const taxName = pricing?.tax.displayName ?? 'VAT';
  const money = (pence: number) =>
    formatPence(pence, { currency, fixed: true });
  const termsVersion = preview?.terms.version ?? null;

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setQuantity(1);
      setTermsChecked(false);
      setAwaitingPayment(false);
    }
    onOpenChange(next);
  };

  const handlePay = () => {
    if (!preview || !termsVersion) return;
    buyAddOn({
      input: {
        priceCode: preview.priceCode,
        quantity: preview.quantity,
        currentQuantity: preview.currentQuantity,
        prorationDate: preview.prorationDate,
        acceptTerms: true,
        termsVersion,
      },
      onSuccessCallback: ({ status }) => {
        if (status === 'awaiting_payment') {
          setAwaitingPayment(true);
          return;
        }
        handleOpenChange(false);
      },
    });
  };

  const renderBody = () => {
    if (awaitingPayment) {
      return (
        <AwaitingPayment message="Pay the invoice to add your slots. Until then your limit stays the same." />
      );
    }

    if (isLoading) return <PlanChangePreviewSkeleton />;

    if (isError || !preview) {
      return (
        <p className="text-body-sm text-text-gray-tertiary">
          {error?.message || "We couldn't price this add-on."}
        </p>
      );
    }

    const renewsOn = formatDate(preview.renewsAt ?? undefined);

    return (
      <div className="space-y-spacing-2xl">
        <div className="flex items-center justify-between">
          <span className="text-label-sm text-text-gray-secondary">Slots</span>
          <QuantityStepper
            value={quantity}
            min={1}
            max={MAX_ADDONS_PER_PURCHASE}
            ariaLabelPrefix="slots"
            disabled={isPending}
            onDecrement={() => setQuantity((value) => value - 1)}
            onIncrement={() => setQuantity((value) => value + 1)}
          />
        </div>

        <div className="divide-y divide-border-gray-secondary border-y border-border-gray-secondary">
          <PriceLine
            label={`${preview.quantity} × ${preview.name}, until ${renewsOn}`}
            value={money(preview.netAmount)}
          />
          <PriceLine label={taxName} value={money(preview.taxAmount)} />
          <PriceLine
            label="Due today"
            value={money(preview.amountDue)}
            strong
          />
        </div>

        <p className="text-body-xs text-text-gray-tertiary">
          {preview.newLimit !== null &&
            `Your live vacancy limit goes from ${preview.newLimit - preview.quantity} to ${preview.newLimit}. `}
          You pay today for the rest of your plan&apos;s year. Each slot then
          renews with your plan on {renewsOn} at{' '}
          {formatPence(preview.unitAmount, { currency })} + {taxName} a year.
        </p>

        {termsVersion ? (
          <label className="flex items-start gap-spacing-lg cursor-pointer">
            <Checkbox
              checked={termsChecked}
              onCheckedChange={(checked) => setTermsChecked(checked === true)}
              className="mt-0.5"
            />
            <span className="text-body-sm text-text-gray-secondary">
              I have read and accept the{' '}
              {preview.terms.url ? (
                <a
                  href={preview.terms.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-label-sm-strong! text-text-brand-primary hover:underline"
                >
                  terms of service
                </a>
              ) : (
                'terms of service'
              )}
              .
            </span>
          </label>
        ) : (
          <p className="text-body-sm text-text-gray-tertiary">
            The terms of service aren&apos;t available yet, so buying is closed
            for now.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl pt-spacing-xs">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handlePay}
            disabled={
              !termsVersion || !termsChecked || isFetching || isPending
            }
            className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
          >
            Pay {money(preview.amountDue)}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-2xl bg-bg-white border-border-gray-secondary p-spacing-4xl gap-spacing-3xl">
        <DialogHeader className="text-left space-y-spacing-md">
          <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
            {awaitingPayment ? 'Payment needed' : 'Buy Extra Live slots'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Choose how many live vacancy slots to add, then pay with your saved
            card.
          </DialogDescription>
        </DialogHeader>
        {renderBody()}
      </DialogContent>
    </Dialog>
  );
}
