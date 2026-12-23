'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { BILLING_PRICE_CODE } from '@rl/types';
import { cn } from '@/lib/utils';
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
  BUY_ASSESSMENTS_PARAM,
  formatPence,
  MAX_PACKS_PER_CHECKOUT,
  useCheckoutQuote,
  usePricing,
  useStartCheckout,
} from '@/services/billing';
import QuantityStepper from './quantity-stepper';
import { PlanChangePreviewSkeleton } from './upgrade-plan-skeletons';

function PriceLine({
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

/** Opens the dialog for links from elsewhere, then drops the param so a refresh doesn't reopen it. */
export function BuyAssessmentsLinkOpener({ onOpen }: { onOpen?: () => void }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get('buy') === BUY_ASSESSMENTS_PARAM;

  useEffect(() => {
    if (!requested || !onOpen) return;
    onOpen();
    router.replace('/recruiter/upgrade-plan');
  }, [requested, onOpen, router]);

  return null;
}

/** Picks an AI assessment pack and quantity, then sends the admin to Stripe. */
export default function BuyAssessmentsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { pricing, isLoading: isPricingLoading } = usePricing();
  const packs = pricing?.assessmentPacks.filter((pack) => pack.purchasable) ?? [];
  const [selected, setSelected] = useState<BILLING_PRICE_CODE | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [termsChecked, setTermsChecked] = useState(false);

  const priceCode = selected ?? packs[0]?.priceCode ?? null;
  const {
    quote,
    isLoading: isQuoteLoading,
    isPlaceholderData,
    isError,
    error,
  } = useCheckoutQuote(open ? priceCode : null, quantity);
  const { startCheckout, isPending } = useStartCheckout();

  const currency = pricing?.currency ?? 'gbp';
  const money = (pence: number) => formatPence(pence, { currency, fixed: true });
  const termsVersion = quote?.terms.version ?? null;

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setSelected(null);
      setQuantity(1);
      setTermsChecked(false);
    }
    onOpenChange(next);
  };

  const handlePay = () => {
    if (!quote || !termsVersion) return;
    startCheckout({
      input: {
        priceCode: quote.priceCode,
        quantity: quote.quantity,
        acceptTerms: true,
        termsVersion,
        paymentMethod: 'checkout',
      },
    });
  };

  const renderBody = () => {
    if (isPricingLoading || isQuoteLoading) return <PlanChangePreviewSkeleton />;

    if (!packs.length) {
      return (
        <p className="text-body-sm text-text-gray-tertiary">
          Extra AI assessments aren&apos;t on sale yet.
        </p>
      );
    }

    if (isError || !quote) {
      return (
        <p className="text-body-sm text-text-gray-tertiary">
          {error?.message || "We couldn't price this pack."}
        </p>
      );
    }

    return (
      <div className="space-y-spacing-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl">
          {packs.map((pack) => (
            <button
              key={pack.priceCode}
              type="button"
              onClick={() => setSelected(pack.priceCode)}
              className={cn(
                'flex flex-col items-start gap-spacing-3xs rounded-xl border p-spacing-2xl text-left transition-all cursor-pointer',
                pack.priceCode === priceCode
                  ? 'border-border-brand-primary bg-bg-white shadow-xs'
                  : 'border-border-gray-secondary bg-bg-white hover:border-border-gray-primary',
              )}
            >
              <span className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                {pack.assessments} assessments
              </span>
              <span className="text-body-xs text-text-gray-tertiary">
                {formatPence(pack.price.netAmount, { currency })} +{' '}
                {pricing?.tax.displayName}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <span className="text-label-sm text-text-gray-secondary">Packs</span>
          <QuantityStepper
            value={quantity}
            min={1}
            max={MAX_PACKS_PER_CHECKOUT}
            ariaLabelPrefix="packs"
            onDecrement={() => setQuantity((value) => value - 1)}
            onIncrement={() => setQuantity((value) => value + 1)}
          />
        </div>

        <div className="divide-y divide-border-gray-secondary border-y border-border-gray-secondary">
          <PriceLine
            label={`${quote.quantity} × ${quote.name}`}
            value={money(quote.netAmount)}
          />
          <PriceLine
            label={`${pricing?.tax.displayName ?? 'VAT'} (${quote.taxPercentage}%)${quote.taxIsEstimate ? ', estimated' : ''}`}
            value={money(quote.taxAmount)}
          />
          <PriceLine label="Total" value={money(quote.grossAmount)} strong />
        </div>

        <p className="text-body-xs text-text-gray-tertiary">
          Adds {quote.assessments} AI assessments, used once your monthly
          allowance runs out.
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
              {quote.terms.url ? (
                <a
                  href={quote.terms.url}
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
              !termsVersion || !termsChecked || isPlaceholderData || isPending
            }
            className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
          >
            Pay {money(quote.grossAmount)}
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
            Buy extra AI assessments
          </DialogTitle>
          <DialogDescription className="sr-only">
            Choose a pack of AI assessments and how many, then pay on Stripe.
          </DialogDescription>
        </DialogHeader>
        {renderBody()}
      </DialogContent>
    </Dialog>
  );
}
