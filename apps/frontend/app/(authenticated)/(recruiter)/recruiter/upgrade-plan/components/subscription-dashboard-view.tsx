'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type {
  Entitlements,
  PricingAmountDto,
  SubscriptionDto,
} from '@rl/types';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import {
  addOnsAtRenewal,
  addOnsLabel,
  formatPence,
  useBillingPortal,
  useCancelSubscription,
  useCanManageBilling,
  useKeepSubscription,
  usePricing,
} from '@/services/billing';
import UpgradePlanBreadcrumb from './upgrade-plan-breadcrumb';
import CancelSubscriptionDialog from './cancel-subscription-dialog';
import AddonsComingSoonCard from './addons-coming-soon-card';
import BillingStatusBanner from './billing-status-banner';
import PendingChangeBanner from './pending-change-banner';
import InvoicesTable from './invoices-table';
import DashboardTabsList from './dashboard-tabs-list';
import OwnedSlotsCard from './owned-slots-card';
import UsageTabView from './usage-tab-view';
import { MONTHLY_ADDONS, ONE_OFF_ADDONS } from '../data';

const laterDate = (a: string | null, b: string | null) =>
  a && b ? (new Date(a) > new Date(b) ? a : b) : (a ?? b);

/** The onBuy callbacks are left out for people who can't buy. */
export default function SubscriptionDashboardView({
  subscription,
  nextPayment,
  entitlements,
  onBuyAssessments,
  onBuySlots,
}: {
  subscription: SubscriptionDto;
  nextPayment: PricingAmountDto | null;
  entitlements?: Entitlements;
  onBuyAssessments?: () => void;
  onBuySlots?: () => void;
}) {
  const canManage = useCanManageBilling();
  const { pricing } = usePricing();
  const { cancelSubscription, isPending: isCancelling } =
    useCancelSubscription();
  const { keepSubscription, isPending: isKeeping } = useKeepSubscription();
  const { openBillingPortal, isPending: isOpeningPortal } = useBillingPortal();

  const [activeTab, setActiveTab] = useState<'overview' | 'invoices' | 'usage'>(
    'overview',
  );
  const [cancelFlowOpen, setCancelFlowOpen] = useState(false);

  const currency = pricing?.currency ?? 'gbp';
  const currentPlan = pricing?.plans.find(
    (plan) => plan.priceCode === subscription.priceCode,
  );
  const renewingAddOns = addOnsAtRenewal(subscription);
  const renewalName = [
    subscription.pendingChange?.name ?? subscription.name,
    ...(renewingAddOns.length ? [addOnsLabel(renewingAddOns)] : []),
  ].join(' + ');
  const renewalDate =
    subscription.pendingChange?.effectiveAt ?? subscription.renewsAt;
  const cancelEndDate =
    subscription.endsAt ??
    laterDate(subscription.commitmentEndAt, subscription.currentPeriodEnd);
  const lostFeatures = [
    ...(currentPlan?.keyFeatures ?? [])
      .filter((feature) => feature.included)
      .map((feature) =>
        feature.value ? `${feature.label}: ${feature.value}` : feature.label,
      ),
    ...subscription.addOns.map((addOn) => addOnsLabel([addOn])),
  ];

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

        {/* Tabs: Overview | Invoices | Usage */}
        <Tabs
          value={activeTab}
          onValueChange={(val) =>
            setActiveTab(val as 'overview' | 'invoices' | 'usage')
          }
          className="w-full gap-spacing-3xl"
        >
          <DashboardTabsList
            tabs={[
              { value: 'overview', label: 'Overview' },
              { value: 'invoices', label: 'Invoices' },
              { value: 'usage', label: 'Usage' },
            ]}
          />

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
                      {nextPayment && (
                        <div className="flex items-baseline gap-spacing-xs flex-wrap">
                          <span className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
                            {formatPence(nextPayment.grossAmount, {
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
                        {renewalName}{' '}
                        {renewingAddOns.length ? 'renew' : 'renews'} on{' '}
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

            <OwnedSlotsCard subscription={subscription} />
            <AddonsComingSoonCard
              title="Monthly add-ons"
              addons={MONTHLY_ADDONS}
              defaultOpen={false}
              onBuy={onBuySlots}
            />
            <AddonsComingSoonCard
              title="One-off add-ons"
              addons={ONE_OFF_ADDONS}
              defaultOpen={false}
              onBuy={onBuyAssessments}
            />
          </TabsContent>

          {/* INVOICES TAB */}
          <TabsContent value="invoices">
            <InvoicesTable canManage={canManage} />
          </TabsContent>

          {/* USAGE TAB */}
          <TabsContent value="usage">
            <UsageTabView
              subscription={subscription}
              onBuyAssessments={onBuyAssessments}
              onBuySlots={onBuySlots}
            />
          </TabsContent>
        </Tabs>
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
