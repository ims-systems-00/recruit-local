'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  MoreVertical,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import UpgradePlanBreadcrumb from './upgrade-plan-breadcrumb';
import InvoiceDetailDialog from './invoice-detail-dialog';
import CancelSubscriptionDialog from './cancel-subscription-dialog';
import {
  formatCurrency,
  formatCurrencyFixed,
  useUpgradePlan,
} from '../context/upgrade-plan-context';
import { InvoiceRecord, SubscriptionAddonSummary } from '../types';

const PAGE_SIZE = 7;

function ActiveAddonCollapsible({
  title,
  subtotal,
  addons,
  defaultOpen = false,
  emptyLabel,
}: {
  title: string;
  subtotal: number;
  addons: SubscriptionAddonSummary[];
  defaultOpen?: boolean;
  emptyLabel: string;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs"
    >
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-spacing-xl text-left cursor-pointer">
        <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
          {title}
        </h3>
        <div className="flex items-center gap-spacing-md shrink-0">
          <span className="text-label-lg font-label-lg-strong! text-text-gray-primary">
            {formatCurrency(subtotal)}
          </span>
          <span className="text-fg-gray-tertiary hover:text-text-gray-primary transition-colors">
            {isOpen ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </span>
        </div>
      </CollapsibleTrigger>

      <CollapsibleContent className="mt-spacing-3xl">
        {addons.length === 0 ? (
          <div className="flex items-center justify-between rounded-lg border border-dashed border-border-gray-primary bg-bg-gray-soft-secondary/50 px-spacing-2xl py-spacing-xl">
            <span className="text-body-sm text-text-gray-tertiary">
              {emptyLabel}
            </span>
            <Link
              href="/recruiter/upgrade-plan/customise"
              className="text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline"
            >
              Add add-ons
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-spacing-xl">
            {addons.map((addon, idx) => (
              <div
                key={addon.id}
                className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-2xl flex items-start justify-between gap-spacing-lg"
              >
                <div className="flex items-start gap-spacing-xl min-w-0">
                  <span className="text-label-sm font-label-sm-strong! text-text-brand-primary tabular-nums pt-0.5">
                    {idx + 1}
                  </span>
                  <div className="space-y-spacing-3xs min-w-0">
                    <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                      {addon.name}
                      {addon.qty > 1 ? ` (×${addon.qty})` : ''}
                    </p>
                    <p className="text-body-xs text-text-gray-tertiary">
                      {addon.description}
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center rounded-md border border-border-success/20 bg-bg-success-soft-primary px-spacing-md py-spacing-3xs text-label-xs font-label-xs-strong! text-text-success shrink-0">
                  {addon.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

export default function SubscriptionDashboardView() {
  const router = useRouter();
  const {
    activeSubscription,
    setAutoRenewal,
    cancelSubscription,
    reactivateSubscription,
    payUpcomingInvoice,
  } = useUpgradePlan();

  const [activeTab, setActiveTab] = useState<'overview' | 'invoices'>(
    'overview',
  );
  const [turnOffAutoOpen, setTurnOffAutoOpen] = useState(false);
  const [cancelFlowOpen, setCancelFlowOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(
    null,
  );
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const sortedInvoices = useMemo(() => {
    const list = activeSubscription?.invoices || [];
    if (!sortAsc) return list;
    return [...list].reverse();
  }, [activeSubscription?.invoices, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sortedInvoices.length / PAGE_SIZE));
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return sortedInvoices.slice(start, start + PAGE_SIZE);
  }, [sortedInvoices, currentPage]);

  if (!activeSubscription) return null;

  const handleAutoRenewalChange = (checked: boolean) => {
    if (!checked) {
      setTurnOffAutoOpen(true);
    } else {
      setAutoRenewal(true);
      toast.success('Auto-renewal enabled.');
    }
  };

  const handleConfirmTurnOff = () => {
    setAutoRenewal(false);
    setTurnOffAutoOpen(false);
    toast.success('Auto-renewal has been turned off.');
  };

  const handleReactivate = () => {
    reactivateSubscription();
    toast.success(`${activeSubscription.planName} subscription reactivated.`);
  };

  const handleDownloadInvoicePdf = () => {
    setSelectedInvoice(null);
    router.push('/recruiter/upgrade-plan/invoice');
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
                        {activeSubscription.planName}
                      </h2>
                      {activeSubscription.isCancelled && (
                        <span className="inline-flex items-center rounded-md bg-bg-error-soft-primary border border-border-error-secondary px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong! text-text-error-primary">
                          Cancelled
                        </span>
                      )}
                    </div>
                    <p className="text-body-xs text-text-gray-tertiary">
                      {activeSubscription.isCancelled
                        ? `Active until ${activeSubscription.validUntilDate}`
                        : `Renewed ${activeSubscription.renewedDate}`}
                    </p>
                  </div>

                  {activeSubscription.isCancelled ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleReactivate}
                      className="h-9 rounded-lg border-border-brand-primary text-text-brand-primary text-label-xs font-label-xs-strong! px-spacing-xl cursor-pointer shrink-0 hover:bg-bg-brand-soft-primary"
                    >
                      Reactivate Plan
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
                  )}
                </div>

                <div className="flex items-center justify-between gap-spacing-xl border-t border-border-gray-secondary pt-spacing-2xl">
                  <div className="flex items-center gap-spacing-md">
                    <Switch
                      id="auto-renewal-toggle"
                      checked={activeSubscription.autoRenewal}
                      disabled={activeSubscription.isCancelled}
                      onCheckedChange={handleAutoRenewalChange}
                      className="data-[state=checked]:bg-bg-brand-solid-primary cursor-pointer"
                    />
                    <label
                      htmlFor="auto-renewal-toggle"
                      className="text-label-sm text-text-gray-secondary cursor-pointer"
                    >
                      Auto renewal
                    </label>
                  </div>

                  <Link
                    href="/recruiter/upgrade-plan/plans"
                    className="inline-flex items-center gap-spacing-xs text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline"
                  >
                    <span>Explore more plans</span>
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              </div>

              {/* Payment Due Card */}
              <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs flex flex-col justify-between gap-spacing-3xl">
                <div className="space-y-spacing-xs">
                  <p className="text-label-xs font-label-xs-strong! uppercase tracking-wider text-text-gray-tertiary">
                    PAYMENT DUE
                  </p>
                  <div className="flex items-baseline gap-spacing-xs flex-wrap">
                    <span className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
                      {formatCurrencyFixed(
                        activeSubscription.renewalAmountExclVat,
                      )}
                    </span>
                    <span className="text-body-xs text-text-gray-quaternary">
                      + 20% (VAT) Included
                    </span>
                  </div>
                  <p className="text-body-xs text-text-gray-tertiary">
                    Next renewal {activeSubscription.nextRenewalDate}
                  </p>
                </div>

                <div className="border-t border-border-gray-secondary pt-spacing-2xl">
                  <Button
                    type="button"
                    onClick={() => router.push('/recruiter/upgrade-plan/checkout')}
                    className="w-full h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
                  >
                    Complete Payment Now
                  </Button>
                </div>
              </div>
            </div>

            {/* Active Add-ons Collapsibles */}
            <ActiveAddonCollapsible
              title="Monthly add-ons"
              subtotal={activeSubscription.monthlyAddonsSubtotal}
              addons={activeSubscription.monthlyAddons}
              defaultOpen={false}
              emptyLabel="No active monthly add-ons."
            />

            <ActiveAddonCollapsible
              title="One-off add-ons"
              subtotal={activeSubscription.oneOffAddonsSubtotal}
              addons={activeSubscription.oneOffAddons}
              defaultOpen={activeSubscription.oneOffAddons.length > 0}
              emptyLabel="No active one-off add-ons."
            />
          </TabsContent>

          {/* INVOICES TAB */}
          <TabsContent value="invoices">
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
                        <span>Payment Date</span>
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
                        Total payment
                      </span>
                    </TableHead>
                    <TableHead className="w-12 py-spacing-xl px-spacing-2xl" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedInvoices.map((inv) => {
                    const isUpcoming = inv.paymentStatus === 'Upcoming';
                    return (
                      <TableRow
                        key={inv.invoiceNo}
                        className="border-b border-border-gray-secondary last:border-b-0 hover:bg-bg-gray-soft-secondary/30"
                      >
                        <TableCell
                          onClick={() => setSelectedInvoice(inv)}
                          className="py-spacing-2xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-primary cursor-pointer"
                        >
                          {inv.paymentDate}
                        </TableCell>
                        <TableCell className="py-spacing-2xl px-spacing-2xl">
                          <div className="pl-spacing-xl">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-md border px-spacing-md py-spacing-3xs text-label-xs font-label-xs-strong!',
                                isUpcoming
                                  ? 'bg-bg-gray-soft-secondary border-border-gray-secondary text-text-gray-secondary'
                                  : 'bg-bg-success-soft-primary border-border-success/20 text-text-success',
                              )}
                            >
                              {inv.paymentStatus}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="py-spacing-2xl px-spacing-2xl">
                          <div className="pl-spacing-xl">
                            {isUpcoming ? (
                              <button
                                type="button"
                                onClick={() => {
                                  payUpcomingInvoice(inv.invoiceNo);
                                  toast.success(
                                    'Upcoming invoice paid successfully.',
                                  );
                                }}
                                className="text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline cursor-pointer"
                              >
                                Pay Now
                              </button>
                            ) : (
                              <span className="text-label-sm text-text-gray-tertiary">
                                {formatCurrencyFixed(inv.totalPaid)}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-spacing-2xl px-spacing-2xl text-right">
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
                              <DropdownMenuItem
                                className="cursor-pointer"
                                onClick={() => setSelectedInvoice(inv)}
                              >
                                View Invoice
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="cursor-pointer"
                                onClick={handleDownloadInvoicePdf}
                              >
                                Download PDF
                              </DropdownMenuItem>
                              {isUpcoming && (
                                <DropdownMenuItem
                                  className="cursor-pointer text-text-brand-primary"
                                  onClick={() => {
                                    payUpcomingInvoice(inv.invoiceNo);
                                    toast.success(
                                      'Upcoming invoice paid successfully.',
                                    );
                                  }}
                                >
                                  Pay Now
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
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
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="h-9 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-xs font-label-xs-strong! cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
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

      {/* Turn off Auto-Renewal Confirmation Dialog */}
      <Dialog open={turnOffAutoOpen} onOpenChange={setTurnOffAutoOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-2xl bg-bg-white border-border-gray-secondary p-spacing-4xl gap-spacing-3xl">
          <DialogHeader className="text-left space-y-spacing-md">
            <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
              Turn off Auto-Renewal
            </DialogTitle>
            <DialogDescription className="text-body-sm text-text-gray-tertiary leading-relaxed">
              Your subscription will not renew automatically after this billing
              cycle. You can turn auto-renew back on anytime from your settings.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl pt-spacing-xs">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTurnOffAutoOpen(false)}
              className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmTurnOff}
              className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
            >
              Turn off
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 3-Step Cancel Subscription Dialog */}
      <CancelSubscriptionDialog
        open={cancelFlowOpen}
        onOpenChange={setCancelFlowOpen}
        planName={activeSubscription.planName}
        validUntilDate={activeSubscription.validUntilDate}
        onConfirmCancel={cancelSubscription}
      />

      {/* Invoice Detail Modal */}
      <InvoiceDetailDialog
        invoice={selectedInvoice}
        open={!!selectedInvoice}
        onOpenChange={(open) => {
          if (!open) setSelectedInvoice(null);
        }}
        onDownloadPdf={handleDownloadInvoicePdf}
      />
    </div>
  );
}
