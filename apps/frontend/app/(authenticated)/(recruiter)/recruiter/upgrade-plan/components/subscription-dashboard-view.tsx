'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
} from 'lucide-react';
import type { Entitlements, InvoiceDto, SubscriptionDto } from '@rl/types';
import { cn, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import {
  formatPence,
  useBillingPortal,
  useCancelSubscription,
  useCanManageBilling,
  useInvoices,
  useKeepSubscription,
  usePricing,
} from '@/services/billing';
import UpgradePlanBreadcrumb from './upgrade-plan-breadcrumb';
import CancelSubscriptionDialog from './cancel-subscription-dialog';
import AddonsComingSoonCard from './addons-coming-soon-card';
import BillingStatusBanner from './billing-status-banner';
import PendingChangeBanner from './pending-change-banner';
import InvoiceDetailDialog from './invoice-detail-dialog';
import InvoiceStatusBadge from './invoice-status-badge';
import { MONTHLY_ADDONS, ONE_OFF_ADDONS } from '../data';

const PAGE_SIZE = 7;

const laterDate = (a: string | null, b: string | null) =>
  a && b ? (new Date(a) > new Date(b) ? a : b) : (a ?? b);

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

function InvoicesTable({ canManage }: { canManage: boolean }) {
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

  if (isLoading) return <Skeleton className="h-[320px] rounded-xl" />;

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

export default function SubscriptionDashboardView({
  subscription,
  entitlements,
}: {
  subscription: SubscriptionDto;
  entitlements?: Entitlements;
}) {
  const canManage = useCanManageBilling();
  const { pricing } = usePricing();
  const { cancelSubscription, isPending: isCancelling } =
    useCancelSubscription();
  const { keepSubscription, isPending: isKeeping } = useKeepSubscription();
  const { openBillingPortal, isPending: isOpeningPortal } = useBillingPortal();

  const [activeTab, setActiveTab] = useState<'overview' | 'invoices'>(
    'overview',
  );
  const [cancelFlowOpen, setCancelFlowOpen] = useState(false);

  const currency = pricing?.currency ?? 'gbp';
  const currentPlan = pricing?.plans.find(
    (plan) => plan.priceCode === subscription.priceCode,
  );
  const renewalPlan = subscription.pendingChange
    ? pricing?.plans.find(
        (plan) => plan.priceCode === subscription.pendingChange!.priceCode,
      )
    : currentPlan;
  const renewalDate =
    subscription.pendingChange?.effectiveAt ?? subscription.renewsAt;
  const cancelEndDate =
    subscription.endsAt ??
    laterDate(subscription.commitmentEndAt, subscription.currentPeriodEnd);
  const lostFeatures = (currentPlan?.keyFeatures ?? [])
    .filter((feature) => feature.included)
    .map((feature) =>
      feature.value ? `${feature.label}: ${feature.value}` : feature.label,
    );

  const handleConfirmCancel = (
    reason: string | undefined,
    onSuccess: () => void,
  ) => {
    cancelSubscription({ input: { reason }, onSuccessCallback: onSuccess });
  };

  return (
    <div>
      <UpgradePlanBreadcrumb segments={[{ label: 'Upgrade Plan' }]} />

      <div className="p-spacing-4xl max-w-[1360px] mx-auto space-y-spacing-4xl">
        {/* Heading */}
        <div className="space-y-spacing-2xs">
          <h1 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
            {activeTab === 'invoices' ? 'Billing' : 'Upgrade Plan'}
          </h1>
          <p className="text-body-sm text-text-gray-tertiary">
            Start simple and unlock powerful tools, insights, and resources as
            you grow.
          </p>
        </div>

        <BillingStatusBanner
          subscription={subscription}
          entitlements={entitlements}
        />
        <PendingChangeBanner subscription={subscription} />

        {/* Tabs: Overview | Invoices */}
        <Tabs
          value={activeTab}
          onValueChange={(val) =>
            setActiveTab(val as 'overview' | 'invoices')
          }
          className="w-full gap-spacing-3xl"
        >
          <TabsList className="bg-bg-gray-soft-secondary border border-border-gray-secondary h-11 p-1 rounded-xl w-fit justify-start">
            <TabsTrigger
              value="overview"
              className="px-spacing-2xl text-label-sm font-label-sm-strong! flex-0 rounded-lg data-[state=active]:shadow-xs data-[state=active]:bg-bg-white data-[state=active]:text-text-gray-primary text-text-gray-quaternary cursor-pointer"
            >
              Overview
            </TabsTrigger>
            <TabsTrigger
              value="invoices"
              className="px-spacing-2xl text-label-sm font-label-sm-strong! flex-0 rounded-lg data-[state=active]:shadow-xs data-[state=active]:bg-bg-white data-[state=active]:text-text-gray-primary text-text-gray-quaternary cursor-pointer"
            >
              Invoices
            </TabsTrigger>
          </TabsList>

          {/* OVERVIEW TAB */}
          <TabsContent value="overview" className="space-y-spacing-3xl">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-spacing-3xl">
              {/* Current Plan Card */}
              <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs flex flex-col justify-between gap-spacing-3xl">
                <div className="flex items-start justify-between gap-spacing-xl">
                  <div className="space-y-spacing-xs">
                    <p className="text-label-xs font-label-xs-strong! uppercase tracking-wider text-text-gray-tertiary">
                      CURRENT PLAN
                    </p>
                    <div className="flex items-center gap-spacing-sm flex-wrap">
                      <h2 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
                        {subscription.name}
                      </h2>
                      {subscription.cancelAtPeriodEnd && (
                        <span className="inline-flex items-center rounded-md bg-bg-error-soft-primary border border-border-error-secondary px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong! text-text-error-primary">
                          Cancelled
                        </span>
                      )}
                    </div>
                    <p className="text-body-xs text-text-gray-tertiary">
                      {subscription.cancelAtPeriodEnd
                        ? `Active until ${formatDate(subscription.endsAt ?? undefined)}`
                        : `Renews ${formatDate(subscription.renewsAt ?? undefined)}`}
                    </p>
                    {subscription.commitmentEndAt &&
                      !subscription.cancelAtPeriodEnd && (
                        <p className="text-body-xs text-text-gray-tertiary">
                          Minimum term until{' '}
                          {formatDate(subscription.commitmentEndAt)}
                        </p>
                      )}
                  </div>

                  {canManage &&
                    (subscription.cancelAtPeriodEnd ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isKeeping}
                        onClick={() => keepSubscription()}
                        className="h-9 rounded-lg border-border-brand-primary text-text-brand-primary text-label-xs font-label-xs-strong! px-spacing-xl cursor-pointer shrink-0 hover:bg-bg-brand-soft-primary"
                      >
                        Keep my plan
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setCancelFlowOpen(true)}
                        className="h-9 rounded-lg border-border-gray-primary text-text-gray-primary text-label-xs font-label-xs-strong! px-spacing-xl cursor-pointer shrink-0"
                      >
                        Cancel Subscription
                      </Button>
                    ))}
                </div>

                <div className="flex items-center justify-end gap-spacing-xl border-t border-border-gray-secondary pt-spacing-2xl">
                  <Link
                    href="/recruiter/upgrade-plan/plans"
                    className="inline-flex items-center gap-spacing-xs text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline"
                  >
                    <span>Explore more plans</span>
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              </div>

              {/* Next Payment Card */}
              <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs flex flex-col justify-between gap-spacing-3xl">
                <div className="space-y-spacing-xs">
                  <p className="text-label-xs font-label-xs-strong! uppercase tracking-wider text-text-gray-tertiary">
                    NEXT PAYMENT
                  </p>
                  {subscription.cancelAtPeriodEnd ? (
                    <p className="text-body-sm text-text-gray-secondary">
                      No further payments. Your plan ends on{' '}
                      {formatDate(subscription.endsAt ?? undefined)}.
                    </p>
                  ) : (
                    <>
                      {renewalPlan?.price && (
                        <div className="flex items-baseline gap-spacing-xs flex-wrap">
                          <span className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
                            {formatPence(renewalPlan.price.grossAmount, {
                              currency,
                              fixed: true,
                            })}
                          </span>
                          <span className="text-body-xs text-text-gray-quaternary">
                            incl. {pricing?.tax.displayName ?? 'VAT'}
                          </span>
                        </div>
                      )}
                      <p className="text-body-xs text-text-gray-tertiary">
                        {renewalPlan?.name ?? subscription.name} renews on{' '}
                        {formatDate(renewalDate ?? undefined)}
                      </p>
                    </>
                  )}
                </div>

                {canManage && (
                  <div className="border-t border-border-gray-secondary pt-spacing-2xl">
                    <Button
                      type="button"
                      disabled={isOpeningPortal}
                      onClick={() => openBillingPortal()}
                      className="w-full h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
                    >
                      Manage payment method
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <AddonsComingSoonCard
              title="Monthly add-ons"
              addons={MONTHLY_ADDONS}
              defaultOpen={false}
            />
            <AddonsComingSoonCard
              title="One-off add-ons"
              addons={ONE_OFF_ADDONS}
              defaultOpen={false}
            />
          </TabsContent>

          {/* INVOICES TAB */}
          <TabsContent value="invoices">
            <InvoicesTable canManage={canManage} />
          </TabsContent>
        </Tabs>

        {/* Bottom Footer Links */}
        <div className="flex items-center justify-end gap-spacing-xl pt-spacing-xs text-label-xs">
          <Link
            href="/recruiter/upgrade-plan/plans"
            className="font-label-xs-strong! text-text-brand-primary hover:underline"
          >
            Learn More
          </Link>
          <Link
            href="/recruiter/upgrade-plan/plans"
            className="font-label-xs-strong! text-text-gray-primary hover:underline"
          >
            About Product and Features
          </Link>
        </div>
      </div>

      {/* 3-Step Cancel Subscription Dialog */}
      <CancelSubscriptionDialog
        open={cancelFlowOpen}
        onOpenChange={setCancelFlowOpen}
        planName={subscription.name}
        validUntilDate={formatDate(cancelEndDate ?? undefined)}
        lostFeatures={lostFeatures}
        isPending={isCancelling}
        onConfirmCancel={handleConfirmCancel}
      />
    </div>
  );
}
