'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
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
      className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs"
    >
      <CollapsibleTrigger className="flex w-full items-start justify-between gap-spacing-xl text-left cursor-pointer">
        <div className="space-y-spacing-xs">
          <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
            {title}
          </h3>
          <p className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
            {formatCurrency(subtotal)}
          </p>
        </div>
        <span className="mt-1 text-fg-gray-tertiary hover:text-text-gray-primary transition-colors">
          {isOpen ? (
            <ChevronUp className="size-5" />
          ) : (
            <ChevronDown className="size-5" />
          )}
        </span>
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
          <div className="divide-y divide-border-gray-secondary border-t border-border-gray-secondary">
            {addons.map((addon, idx) => (
              <div
                key={addon.id}
                className="flex items-center justify-between gap-spacing-xl py-spacing-2xl"
              >
                <div className="flex items-start gap-spacing-2xl min-w-0">
                  <span className="text-label-sm text-text-gray-quaternary tabular-nums pt-0.5">
                    {String(idx + 1).padStart(2, '0')}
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

                <span className="inline-flex items-center rounded-md border border-border-success/20 bg-bg-success-soft-primary px-spacing-md py-spacing-2xs text-label-xs font-label-xs-strong! text-text-success shrink-0">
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
    payUpcomingInvoice,
  } = useUpgradePlan();

  const [activeTab, setActiveTab] = useState<'overview' | 'invoices'>(
    'overview',
  );
  const [turnOffAutoOpen, setTurnOffAutoOpen] = useState(false);
  const [cancelSubOpen, setCancelSubOpen] = useState(false);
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

  const handleConfirmCancelSub = () => {
    cancelSubscription();
    setCancelSubOpen(false);
    toast.success('Your subscription has been cancelled.');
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
              <div className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs flex flex-col justify-between gap-spacing-3xl">
                <div className="flex items-start justify-between gap-spacing-xl">
                  <div className="space-y-spacing-xs">
                    <h2 className="text-label-md font-label-md-strong! text-text-gray-primary">
                      You are in {activeSubscription.planName}
                    </h2>
                    <p className="text-body-xs text-text-gray-tertiary">
                      Renewed Plan {activeSubscription.renewedDate}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCancelSubOpen(true)}
                    className="h-9 rounded-lg border-border-gray-primary text-text-gray-primary text-label-xs font-label-xs-strong! px-spacing-xl cursor-pointer shrink-0"
                  >
                    Cancel Subscription
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-spacing-xl border-t border-border-gray-secondary pt-spacing-2xl">
                  <div className="flex items-center gap-spacing-md">
                    <Switch
                      id="auto-renewal-toggle"
                      checked={activeSubscription.autoRenewal}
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
                    className="text-label-sm font-label-sm-strong! text-text-brand-primary hover:underline"
                  >
                    Explore more plans
                  </Link>
                </div>
              </div>

              {/* Next Renewal Payment Card */}
              <div className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs flex flex-col justify-between gap-spacing-3xl">
                <div className="space-y-spacing-xs">
                  <div className="flex items-baseline gap-spacing-xs">
                    <span className="text-label-xl font-label-xl-strong! text-text-gray-primary">
                      {formatCurrencyFixed(
                        activeSubscription.renewalAmountExclVat,
                      )}
                    </span>
                    <span className="text-body-xs text-text-gray-quaternary">
                      + 20% (VAT)
                    </span>
                  </div>
                  <p className="text-body-xs text-text-gray-tertiary">
                    Next renewal date {activeSubscription.nextRenewalDate}
                  </p>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => router.push('/recruiter/upgrade-plan/checkout')}
                    className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-2xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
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

      {/* Cancel Subscription Confirmation Dialog */}
      <Dialog open={cancelSubOpen} onOpenChange={setCancelSubOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-2xl bg-bg-white border-border-gray-secondary p-spacing-4xl gap-spacing-3xl">
          <DialogHeader className="text-left space-y-spacing-md">
            <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
              Cancel Subscription
            </DialogTitle>
            <DialogDescription className="text-body-sm text-text-gray-tertiary leading-relaxed">
              Are you sure you want to cancel your{' '}
              <span className="font-body-sm-strong! text-text-gray-primary">
                {activeSubscription.planName}
              </span>{' '}
              subscription? You can choose a new plan anytime.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl pt-spacing-xs">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCancelSubOpen(false)}
              className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
            >
              Keep Plan
            </Button>
            <Button
              type="button"
              onClick={handleConfirmCancelSub}
              className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
            >
              Cancel Subscription
            </Button>
          </div>
        </DialogContent>
      </Dialog>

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
