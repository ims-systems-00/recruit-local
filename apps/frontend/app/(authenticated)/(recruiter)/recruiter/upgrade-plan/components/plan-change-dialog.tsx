'use client';

import React, { useState } from 'react';
import {
  BILLING_PRICE_CODE,
  PLAN_CHANGE_KIND,
  PlanChangePreviewDto,
} from '@rl/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatDate } from '@/lib/utils';
import {
  formatPence,
  useChangePlan,
  useInvoices,
  usePlanChangePreview,
} from '@/services/billing';
import { PlanChangePreviewSkeleton } from './upgrade-plan-skeletons';

export interface PlanChangeTarget {
  name: string;
  priceCode: BILLING_PRICE_CODE;
}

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

function ChangeSummary({
  preview,
  currency,
}: {
  preview: PlanChangePreviewDto;
  currency: string;
}) {
  const money = (pence: number) => formatPence(pence, { currency, fixed: true });

  if (preview.kind === PLAN_CHANGE_KIND.DOWNGRADE) {
    return (
      <p className="text-body-sm text-text-gray-secondary leading-relaxed">
        You stay on {preview.from.name} until{' '}
        <span className="font-body-sm-strong! text-text-gray-primary">
          {formatDate(preview.effectiveAt)}
        </span>
        , then move to {preview.to.name}
        {preview.commitmentEndAt &&
          ` for a minimum term until ${formatDate(preview.commitmentEndAt)}`}
        . Nothing to pay today.
      </p>
    );
  }

  return (
    <div className="space-y-spacing-xl">
      <p className="text-body-sm text-text-gray-secondary leading-relaxed">
        {preview.to.name} starts today with a new 12-month term, renewing on{' '}
        {formatDate(preview.renewsAt)}. The unused part of your{' '}
        {preview.from.name} plan is credited.
      </p>
      <div className="divide-y divide-border-gray-secondary border-y border-border-gray-secondary">
        <PriceLine
          label={`${preview.to.name} plan, 12 months`}
          value={money(preview.netAmount + preview.creditAmount)}
        />
        {preview.creditAmount > 0 && (
          <PriceLine
            label={`Credit for unused ${preview.from.name} time`}
            value={`-${money(preview.creditAmount)}`}
          />
        )}
        <PriceLine label="VAT" value={money(preview.taxAmount)} />
        <PriceLine label="Due today" value={money(preview.amountDue)} strong />
      </div>
    </div>
  );
}

function AwaitingPayment({ fromName }: { fromName: string }) {
  const { invoices, isLoading } = useInvoices();
  const openInvoice = invoices.find(
    (invoice) => invoice.status === 'open' && invoice.hostedInvoiceUrl,
  );

  return (
    <div className="space-y-spacing-2xl">
      <p className="text-body-sm text-text-gray-secondary leading-relaxed">
        We couldn&apos;t take the payment automatically. Pay the invoice to
        finish the upgrade. Until then you stay on {fromName}.
      </p>
      {openInvoice ? (
        <Button
          asChild
          className="w-full h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90"
        >
          <a
            href={openInvoice.hostedInvoiceUrl!}
            target="_blank"
            rel="noopener noreferrer"
          >
            Pay invoice
          </a>
        </Button>
      ) : (
        !isLoading && (
          <p className="text-body-xs text-text-gray-tertiary">
            You&apos;ll find the invoice under Invoices on your plan page.
          </p>
        )
      )}
    </div>
  );
}

export default function PlanChangeDialog({
  target,
  currency,
  onClose,
}: {
  target: PlanChangeTarget | null;
  currency: string;
  onClose: () => void;
}) {
  const { preview, isLoading, isError, error } = usePlanChangePreview(
    target?.priceCode,
  );
  const { changePlan, isPending } = useChangePlan();
  const [termsChecked, setTermsChecked] = useState(false);
  const [awaitingPayment, setAwaitingPayment] = useState(false);

  const termsVersion = preview?.terms.version ?? null;
  const isUpgrade = preview?.kind === PLAN_CHANGE_KIND.UPGRADE;

  const handleOpenChange = (open: boolean) => {
    if (open) return;
    setTermsChecked(false);
    setAwaitingPayment(false);
    onClose();
  };

  const handleConfirm = () => {
    if (!preview || !termsVersion) return;
    changePlan({
      input: {
        priceCode: preview.to.priceCode,
        acceptTerms: true,
        termsVersion,
        prorationDate: preview.prorationDate,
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
    if (isLoading) return <PlanChangePreviewSkeleton />;

    if (isError || !preview) {
      return (
        <p className="text-body-sm text-text-gray-tertiary">
          {error?.message || "We couldn't price this change."}
        </p>
      );
    }

    if (awaitingPayment) return <AwaitingPayment fromName={preview.from.name} />;

    return (
      <div className="space-y-spacing-2xl">
        <ChangeSummary preview={preview} currency={currency} />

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
              )}{' '}
              for this plan.
            </span>
          </label>
        ) : (
          <p className="text-body-sm text-text-gray-tertiary">
            The terms of service aren&apos;t available yet, so plan changes are
            closed for now.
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
            onClick={handleConfirm}
            disabled={!termsVersion || !termsChecked || isPending}
            className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
          >
            {isUpgrade
              ? `Pay ${formatPence(preview.amountDue, { currency, fixed: true })}`
              : 'Schedule change'}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <Dialog open={!!target} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-2xl bg-bg-white border-border-gray-secondary p-spacing-4xl gap-spacing-3xl">
        <DialogHeader className="text-left space-y-spacing-md">
          <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
            {awaitingPayment
              ? 'Payment needed'
              : `Switch to ${target?.name} Plan`}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Review the price of this plan change before you confirm it.
          </DialogDescription>
        </DialogHeader>
        {renderBody()}
      </DialogContent>
    </Dialog>
  );
}
