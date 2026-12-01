'use client';

import React from 'react';
import Link from 'next/link';
import { FileText, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { formatCurrencyFixed } from '../context/upgrade-plan-context';
import { InvoiceRecord } from '../types';

export default function InvoiceDetailDialog({
  invoice,
  open,
  onOpenChange,
  onDownloadPdf,
}: {
  invoice: InvoiceRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDownloadPdf: (invoice: InvoiceRecord) => void;
}) {
  if (!invoice) return null;

  const isPaid = invoice.paymentStatus === 'Paid';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto rounded-2xl bg-bg-white border-border-gray-secondary p-spacing-4xl gap-spacing-3xl">
        <DialogHeader className="text-left space-y-spacing-2xs">
          <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
            Invoice
          </DialogTitle>
          <DialogDescription className="text-body-xs text-text-gray-tertiary">
            Explore the latest updates and features. Stay tuned for exciting
            releases coming soon!
          </DialogDescription>
        </DialogHeader>

        {/* Active Plan Banner */}
        <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl flex items-center justify-between gap-spacing-xl">
          <div className="flex items-center gap-spacing-xl">
            <div className="flex size-10 items-center justify-center rounded-lg border border-border-gray-secondary bg-bg-gray-soft-secondary text-text-gray-secondary shrink-0">
              <FileText className="size-4" />
            </div>
            <div className="space-y-0.5">
              <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                {invoice.planName} plan is Active
              </p>
              <p className="text-body-xs text-text-gray-tertiary">
                Issued date {invoice.validFrom}
              </p>
            </div>
          </div>
          <Link
            href="/recruiter/upgrade-plan/plans"
            onClick={() => onOpenChange(false)}
            className="text-label-xs font-label-xs-strong! text-text-brand-primary hover:underline shrink-0"
          >
            Explore more plans
          </Link>
        </div>

        {/* Invoice Details */}
        <div className="rounded-xl border border-border-gray-secondary p-spacing-3xl space-y-spacing-2xl">
          <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
            Invoice Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-spacing-xl">
            <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-2xs">
              <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
                Invoice Number
              </p>
              <p className="text-body-xs text-text-gray-tertiary">
                {invoice.invoiceNo}
              </p>
            </div>

            <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-2xs">
              <p className="text-label-xs font-label-xs-strong! text-text-gray-tertiary">
                Payment Status
              </p>
              <span
                className={cn(
                  'inline-flex items-center rounded-md border px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong!',
                  isPaid
                    ? 'bg-bg-success-soft-primary border-border-success/20 text-text-success'
                    : 'bg-bg-gray-soft-secondary border-border-gray-secondary text-text-gray-secondary',
                )}
              >
                {invoice.paymentStatus}
              </span>
            </div>

            <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-2xs">
              <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
                Payment Via
              </p>
              <div className="flex items-center justify-between gap-spacing-sm">
                <p className="text-body-xs text-text-gray-tertiary truncate">
                  {invoice.paymentVia}
                </p>
                {invoice.paymentVia.toLowerCase().includes('visa') && (
                  <span className="inline-flex items-center rounded border border-border-gray-secondary px-1.5 py-0.5 text-[10px] font-bold text-[#1A1F71]">
                    VISA
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-2xs">
              <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
                Transaction ID
              </p>
              <p className="text-body-xs text-text-gray-tertiary">
                {invoice.transactionId}
              </p>
            </div>

            <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-2xs">
              <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
                Issued date
              </p>
              <p className="text-body-xs text-text-gray-tertiary">
                {invoice.issuedDate}
              </p>
            </div>

            <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-2xs">
              <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
                Payment Date
              </p>
              <p className="text-body-xs text-text-gray-tertiary">
                {invoice.paymentDate}
              </p>
            </div>
          </div>
        </div>

        {/* Billing Information */}
        <div className="rounded-xl border border-border-gray-secondary p-spacing-3xl space-y-spacing-2xl">
          <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
            Billing Information
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl">
            <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-3xs text-body-xs">
              <p className="font-label-xs-strong! text-text-gray-primary mb-spacing-xs">
                From
              </p>
              <p className="font-label-sm-strong! text-text-gray-primary">
                Recruit Local
              </p>
              <p className="text-text-gray-tertiary">
                Oldham, Great Manchester UK
              </p>
              <p className="text-text-gray-tertiary italic underline">
                Recruitlocal@support.com
              </p>
              <p className="text-text-gray-tertiary underline">
                www.Recruitlocal.com
              </p>
            </div>

            <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-3xs text-body-xs">
              <p className="font-label-xs-strong! text-text-gray-primary mb-spacing-xs">
                Billed To
              </p>
              <p className="font-label-sm-strong! text-text-gray-primary">
                {invoice.billedToName}
              </p>
              <p className="text-text-gray-tertiary underline">
                {invoice.billedToEmail}
              </p>
              <p className="text-text-gray-tertiary">{invoice.billedToOrg}</p>
            </div>
          </div>
        </div>

        {/* Items & Summary */}
        <div className="space-y-spacing-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-gray-secondary">
                  <th className="py-spacing-md pr-spacing-xl text-label-sm font-label-sm-strong! text-text-gray-primary">
                    Description
                  </th>
                  <th className="py-spacing-md px-spacing-xl text-center text-label-xs font-label-xs-base! text-text-gray-secondary">
                    Qty.
                  </th>
                  <th className="py-spacing-md px-spacing-xl text-right text-label-xs font-label-xs-base! text-text-gray-secondary">
                    Unit Price
                  </th>
                  <th className="py-spacing-md px-spacing-xl text-right text-label-xs font-label-xs-base! text-text-gray-secondary">
                    Tax
                  </th>
                  <th className="py-spacing-md pl-spacing-xl text-right text-label-xs font-label-xs-base! text-text-gray-secondary">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-gray-secondary border-b border-border-gray-secondary">
                {invoice.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-spacing-xl pr-spacing-xl text-label-sm font-label-sm-strong! text-text-gray-primary">
                      {item.description}
                    </td>
                    <td className="py-spacing-xl px-spacing-xl text-center text-body-xs text-text-gray-secondary">
                      {item.qty}
                    </td>
                    <td className="py-spacing-xl px-spacing-xl text-right text-body-xs text-text-gray-secondary">
                      {item.isQuote
                        ? 'Quote'
                        : formatCurrencyFixed(item.unitPrice)}
                    </td>
                    <td className="py-spacing-xl px-spacing-xl text-right text-body-xs text-text-gray-secondary">
                      {item.isQuote ? '-' : formatCurrencyFixed(item.tax)}
                    </td>
                    <td className="py-spacing-xl pl-spacing-xl text-right text-body-xs text-text-gray-secondary">
                      {item.isQuote
                        ? 'Quote'
                        : formatCurrencyFixed(item.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-spacing-md text-body-xs">
            <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
              Summary
            </p>
            <div className="flex items-center justify-between text-text-gray-secondary">
              <span>Sub total</span>
              <span>{formatCurrencyFixed(invoice.subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-text-gray-secondary">
              <span>Total Excluding tax</span>
              <span>{formatCurrencyFixed(invoice.subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-text-gray-secondary">
              <span>Sales Tax</span>
              <span>{formatCurrencyFixed(invoice.vat)}</span>
            </div>
            <div className="flex items-center justify-between text-text-gray-primary font-label-sm-strong!">
              <span>Amount Paid</span>
              <span>{formatCurrencyFixed(invoice.totalPaid)}</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-spacing-xl pt-spacing-sm">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! px-spacing-2xl cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => onDownloadPdf(invoice)}
            className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-2xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
          >
            <span>Download PDF</span>
            <Download className="size-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
