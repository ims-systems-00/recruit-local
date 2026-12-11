'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
} from 'lucide-react';
import type { InvoiceDto } from '@rl/types';
import { cn, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatPence, useInvoices } from '@/services/billing';
import { InvoicesTableSkeleton } from './upgrade-plan-skeletons';
import InvoiceDetailDialog from './invoice-detail-dialog';
import InvoiceStatusBadge from './invoice-status-badge';

const PAGE_SIZE = 7;

function InvoiceActions({
  invoice,
  onView,
}: {
  invoice: InvoiceDto;
  onView: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Invoice actions"
          className="p-1 rounded-md text-fg-gray-tertiary hover:text-text-gray-primary hover:bg-bg-gray-soft-secondary cursor-pointer"
        >
          <MoreVertical className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="bg-bg-white border-border-gray-secondary"
      >
        <DropdownMenuItem className="cursor-pointer" onClick={onView}>
          View Invoice
        </DropdownMenuItem>
        <DropdownMenuItem
          asChild
          disabled={!invoice.pdfUrl}
          className="cursor-pointer"
        >
          <a
            href={invoice.pdfUrl ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
          >
            Download PDF
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function InvoicesTable({ canManage }: { canManage: boolean }) {
  const { invoices, isLoading, isError, error } = useInvoices();
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(
    null,
  );

  const sortedInvoices = useMemo(
    () => (sortAsc ? [...invoices].reverse() : invoices),
    [invoices, sortAsc],
  );
  const totalPages = Math.max(1, Math.ceil(sortedInvoices.length / PAGE_SIZE));
  const paginatedInvoices = sortedInvoices.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  if (isLoading) return <InvoicesTableSkeleton />;

  if (isError) {
    return (
      <p className="text-body-sm text-text-gray-tertiary">
        {error?.message || "We couldn't load your invoices."}
      </p>
    );
  }

  if (invoices.length === 0) {
    return (
      <div className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-4xl text-center shadow-xs">
        <p className="text-body-sm text-text-gray-tertiary">No invoices yet.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border-gray-secondary bg-bg-white overflow-hidden shadow-xs">
      <Table>
        <TableHeader>
          <TableRow className="bg-bg-gray-soft-secondary border-b border-border-gray-secondary hover:bg-bg-gray-soft-secondary">
            <TableHead className="w-[62%] py-spacing-xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-secondary">
              <button
                type="button"
                onClick={() => {
                  setSortAsc((prev) => !prev);
                  setCurrentPage(1);
                }}
                className="inline-flex items-center gap-spacing-xs cursor-pointer hover:text-text-gray-primary"
              >
                <span>Date</span>
                {sortAsc ? (
                  <ArrowUp className="size-3.5 text-fg-gray-tertiary" />
                ) : (
                  <ArrowDown className="size-3.5 text-fg-gray-tertiary" />
                )}
              </button>
            </TableHead>
            <TableHead className="py-spacing-xl px-spacing-2xl text-label-sm font-label-sm-strong! text-text-gray-secondary">
              <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                Status
              </span>
            </TableHead>
            <TableHead className="py-spacing-xl px-spacing-2xl text-label-sm font-label-sm-strong! text-text-gray-secondary">
              <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                Total
              </span>
            </TableHead>
            <TableHead className="w-12 py-spacing-xl px-spacing-2xl" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {paginatedInvoices.map((invoice) => {
            const isOpen = invoice.status === 'open';
            return (
              <TableRow
                key={invoice.id}
                className="border-b border-border-gray-secondary last:border-b-0 hover:bg-bg-gray-soft-secondary/30"
              >
                <TableCell
                  onClick={() => setSelectedInvoiceId(invoice.id)}
                  className="py-spacing-2xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-primary cursor-pointer"
                >
                  {formatDate(invoice.createdAt)}
                  {invoice.number && (
                    <span className="ml-spacing-md text-label-xs text-text-gray-quaternary">
                      {invoice.number}
                    </span>
                  )}
                </TableCell>
                <TableCell className="py-spacing-2xl px-spacing-2xl">
                  <div className="pl-spacing-xl">
                    <InvoiceStatusBadge status={invoice.status} />
                  </div>
                </TableCell>
                <TableCell className="py-spacing-2xl px-spacing-2xl">
                  <div className="pl-spacing-xl flex items-center gap-spacing-lg">
                    <span className="text-label-sm text-text-gray-tertiary">
                      {formatPence(invoice.grossAmount, {
                        currency: invoice.currency,
                        fixed: true,
                      })}
                    </span>
                    {isOpen && canManage && invoice.hostedInvoiceUrl && (
                      <a
                        href={invoice.hostedInvoiceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline"
                      >
                        Pay Now
                      </a>
                    )}
                  </div>
                </TableCell>
                <TableCell className="py-spacing-2xl px-spacing-2xl text-right">
                  <InvoiceActions
                    invoice={invoice}
                    onView={() => setSelectedInvoiceId(invoice.id)}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {/* Pagination Footer */}
      <div className="flex items-center justify-between border-t border-border-gray-secondary px-spacing-3xl py-spacing-2xl">
        <Button
          type="button"
          variant="outline"
          disabled={currentPage <= 1}
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          className="h-9 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-xs font-label-xs-strong! cursor-pointer"
        >
          <ChevronLeft className="size-4" />
          <span>Previous</span>
        </Button>

        <div className="flex items-center gap-spacing-xs">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map(
            (pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => setCurrentPage(pageNum)}
                className={cn(
                  'size-8 rounded-md text-label-xs font-label-xs-strong! transition-colors cursor-pointer',
                  currentPage === pageNum
                    ? 'bg-bg-gray-soft-secondary text-text-gray-primary'
                    : 'text-text-gray-quaternary hover:bg-bg-gray-soft-secondary/60',
                )}
              >
                {pageNum}
              </button>
            ),
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={currentPage >= totalPages}
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          className="h-9 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-xs font-label-xs-strong! cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="size-4" />
        </Button>
      </div>

      <InvoiceDetailDialog
        invoiceId={selectedInvoiceId}
        onClose={() => setSelectedInvoiceId(null)}
      />
    </div>
  );
}
