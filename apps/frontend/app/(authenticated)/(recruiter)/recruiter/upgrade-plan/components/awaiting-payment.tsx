'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { useInvoices } from '@/services/billing';

/** Shown when a change only applies once its invoice is paid. */
export default function AwaitingPayment({ message }: { message: string }) {
  const { invoices, isLoading } = useInvoices();
  const openInvoice = invoices.find(
    (invoice) => invoice.status === 'open' && invoice.hostedInvoiceUrl,
  );

  return (
    <div className="space-y-spacing-2xl">
      <p className="text-body-sm text-text-gray-secondary leading-relaxed">
        We couldn&apos;t take the payment automatically. {message}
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
