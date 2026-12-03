'use client';

import React from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import type { InvoiceDetailDto, InvoicePartyDto } from '@rl/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/utils';
import { formatPence, useInvoice } from '@/services/billing';
import InvoiceStatusBadge from './invoice-status-badge';

const capitalise = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

function paymentMethodLabel(method: InvoiceDetailDto['paymentMethod']) {
  if (!method) return '-';
  const name = method.brand
    ? capitalise(method.brand)
    : method.type === 'bacs_debit'
      ? 'Bacs Direct Debit'
      : capitalise(method.type.replace(/_/g, ' '));
  return method.last4 ? `${name} •••• ${method.last4}` : name;
}

function DetailTile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-2xs min-w-0">
      <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
        {label}
      </p>
      <div className="text-body-xs text-text-gray-tertiary truncate">
        {value}
      </div>
    </div>
  );
}

function PartyCard({ title, party }: { title: string; party: InvoicePartyDto }) {
  return (
    <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-3xs text-body-xs">
      <p className="font-label-xs-strong! text-text-gray-primary mb-spacing-xs">
        {title}
      </p>
      {party.name && (
        <p className="font-label-sm-strong! text-text-gray-primary">
          {party.name}
        </p>
      )}
      {party.address.map((line) => (
        <p key={line} className="text-text-gray-tertiary">
          {line}
        </p>
      ))}
      {party.email && (
        <p className="text-text-gray-tertiary underline">{party.email}</p>
      )}
    </div>
  );
}

function InvoiceBody({ invoice }: { invoice: InvoiceDetailDto }) {
  const money = (pence: number) =>
    formatPence(pence, { currency: invoice.currency, fixed: true });

  return (
    <>
      {/* Invoice Banner */}
      <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl flex items-center justify-between gap-spacing-xl">
        <div className="flex items-center gap-spacing-xl">
          <div className="flex size-10 items-center justify-center rounded-lg border border-border-gray-secondary bg-bg-gray-soft-secondary text-text-gray-secondary shrink-0">
            <FileText className="size-4" />
          </div>
          <div className="space-y-0.5">
            <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
              {invoice.lines[0]?.description ?? 'Invoice'}
            </p>
            <p className="text-body-xs text-text-gray-tertiary">
              Issued {formatDate(invoice.createdAt)}
            </p>
          </div>
        </div>
        {invoice.hostedInvoiceUrl && (
          <a
            href={invoice.hostedInvoiceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-spacing-2xs text-label-xs font-label-xs-strong! text-text-brand-primary hover:underline shrink-0"
          >
            {invoice.status === 'open' ? 'Pay online' : 'Open in Stripe'}
            <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>

      {/* Invoice Details */}
      <div className="rounded-xl border border-border-gray-secondary p-spacing-3xl space-y-spacing-2xl">
        <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
          Invoice Details
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-spacing-xl">
          <DetailTile label="Invoice Number" value={invoice.number ?? '-'} />
          <DetailTile
            label="Payment Status"
            value={<InvoiceStatusBadge status={invoice.status} />}
          />
          <DetailTile
            label="Payment Via"
            value={paymentMethodLabel(invoice.paymentMethod)}
          />
          <DetailTile
            label="Transaction ID"
            value={invoice.paymentReference ?? '-'}
          />
          <DetailTile label="Issued date" value={formatDate(invoice.createdAt)} />
          <DetailTile
            label="Payment Date"
            value={invoice.paidAt ? formatDate(invoice.paidAt) : '-'}
          />
        </div>
      </div>

      {/* Billing Information */}
      <div className="rounded-xl border border-border-gray-secondary p-spacing-3xl space-y-spacing-2xl">
        <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
          Billing Information
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl">
          <PartyCard title="From" party={invoice.issuer} />
          <PartyCard title="Billed To" party={invoice.billedTo} />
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
              {invoice.lines.map((line) => (
                <tr key={line.id}>
                  <td className="py-spacing-xl pr-spacing-xl">
                    <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                      {line.description ?? '-'}
                    </p>
                    {line.periodStart && line.periodEnd && (
                      <p className="text-body-xs text-text-gray-tertiary">
                        {formatDate(line.periodStart)} -{' '}
                        {formatDate(line.periodEnd)}
                      </p>
                    )}
                  </td>
                  <td className="py-spacing-xl px-spacing-xl text-center text-body-xs text-text-gray-secondary">
                    {line.quantity}
                  </td>
                  <td className="py-spacing-xl px-spacing-xl text-right text-body-xs text-text-gray-secondary">
                    {line.unitAmount === null ? '-' : money(line.unitAmount)}
                  </td>
                  <td className="py-spacing-xl px-spacing-xl text-right text-body-xs text-text-gray-secondary">
                    {money(line.taxAmount)}
                  </td>
                  <td className="py-spacing-xl pl-spacing-xl text-right text-body-xs text-text-gray-secondary">
                    {money(line.netAmount + line.taxAmount)}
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
            <span>Total excluding tax</span>
            <span>{money(invoice.netAmount)}</span>
          </div>
          <div className="flex items-center justify-between text-text-gray-secondary">
            <span>VAT</span>
            <span>{money(invoice.taxAmount)}</span>
          </div>
          <div className="flex items-center justify-between text-text-gray-secondary">
            <span>Total</span>
            <span>{money(invoice.grossAmount)}</span>
          </div>
          <div className="flex items-center justify-between text-text-gray-primary font-label-sm-strong!">
            <span>Amount Paid</span>
            <span>{money(invoice.amountPaid)}</span>
          </div>
        </div>
      </div>
    </>
  );
}

export default function InvoiceDetailDialog({
  invoiceId,
  onClose,
}: {
  invoiceId: string | null;
  onClose: () => void;
}) {
  const { invoice, isLoading, isError, error } = useInvoice(invoiceId);

  return (
    <Dialog
      open={!!invoiceId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto rounded-2xl bg-bg-white border-border-gray-secondary p-spacing-4xl gap-spacing-3xl">
        <DialogHeader className="text-left space-y-spacing-2xs">
          <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
            Invoice {invoice?.number ?? ''}
          </DialogTitle>
          <DialogDescription className="text-body-xs text-text-gray-tertiary">
            The PDF is the official copy for your records.
          </DialogDescription>
        </DialogHeader>

        {isLoading && <Skeleton className="h-[420px] rounded-xl" />}

        {isError && (
          <p className="text-body-sm text-text-gray-tertiary">
            {error?.message || "We couldn't load this invoice."}
          </p>
        )}

        {invoice && <InvoiceBody invoice={invoice} />}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-spacing-xl pt-spacing-sm">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! px-spacing-2xl cursor-pointer"
          >
            Close
          </Button>
          {invoice?.pdfUrl && (
            <Button
              asChild
              className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-2xl hover:bg-bg-brand-solid-primary/90"
            >
              <a href={invoice.pdfUrl} target="_blank" rel="noopener noreferrer">
                <span>Download PDF</span>
                <Download className="size-4" />
              </a>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
