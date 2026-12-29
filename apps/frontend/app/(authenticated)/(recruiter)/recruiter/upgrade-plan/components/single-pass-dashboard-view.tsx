'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { useCanManageBilling, usePricing, useUsage } from '@/services/billing';
import { useCreateJob } from '@/services/jobs/jobs.client';
import UpgradePlanBreadcrumb from './upgrade-plan-breadcrumb';
import AddonsComingSoonCard from './addons-coming-soon-card';
import DashboardTabsList from './dashboard-tabs-list';
import InvoicesTable from './invoices-table';
import UsageAllowanceCard from './usage-allowance-card';
import { useUpgradePlan } from '../context/upgrade-plan-context';
import { MONTHLY_ADDONS, ONE_OFF_ADDONS } from '../data';
import { extraAssessmentsCard } from '../usage-cards';

type SinglePassTab = 'overview' | 'invoices';

/** onBuyAssessments is left out for people who can't buy. */
export default function SinglePassDashboardView({
  passEndsAt,
  onBuyAssessments,
}: {
  passEndsAt: string;
  onBuyAssessments?: () => void;
}) {
  const router = useRouter();
  const canManage = useCanManageBilling();
  const { pricing } = usePricing();
  const { usage } = useUsage();
  const assessments = usage?.aiAssessmentsPerMonth;
  const { setSelectedPlanId } = useUpgradePlan();
  const { onSubmit: createJob, isLoading: isCreatingJob } = useCreateJob();
  const [activeTab, setActiveTab] = useState<SinglePassTab>('overview');

  const planName = pricing?.singleAdvert?.name ?? 'Single';
  const canExtend = canManage && !!pricing?.singleAdvert?.purchasable;

  const handleExtend = () => {
    setSelectedPlanId('single');
    router.push('/recruiter/upgrade-plan/review');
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

        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as SinglePassTab)}
          className="w-full gap-spacing-3xl"
        >
          <DashboardTabsList
            tabs={[
              { value: 'overview', label: 'Overview' },
              { value: 'invoices', label: 'Invoices' },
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
                    <h2 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
                      {planName}
                    </h2>
                    <p className="text-body-xs text-text-gray-tertiary">
                      Active until {formatDate(passEndsAt)}
                    </p>
                    <p className="text-body-xs text-text-gray-tertiary">
                      One live job at a time
                    </p>
                  </div>

                  <Button
                    type="button"
                    disabled={isCreatingJob}
                    onClick={() => createJob({ title: 'Untitled Title' })}
                    className="h-9 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-xs font-label-xs-strong! px-spacing-xl hover:bg-bg-brand-solid-primary/90 cursor-pointer shrink-0"
                  >
                    Post Job
                  </Button>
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

              {/* Pass Ends Card */}
              <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs flex flex-col justify-between gap-spacing-3xl">
                <div className="space-y-spacing-xs">
                  <p className="text-label-xs font-label-xs-strong! uppercase tracking-wider text-text-gray-tertiary">
                    PASS ENDS
                  </p>
                  <p className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
                    {formatDate(passEndsAt)}
                  </p>
                  <p className="text-body-xs text-text-gray-tertiary">
                    No automatic payments. Your live job closes when the pass
                    ends.
                  </p>
                </div>

                {canExtend && (
                  <div className="border-t border-border-gray-secondary pt-spacing-2xl">
                    <Button
                      type="button"
                      onClick={handleExtend}
                      className="w-full h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
                    >
                      Add 30 days
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {assessments && (
              <section className="space-y-spacing-2xl">
                <div className="space-y-spacing-3xs">
                  <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
                    Bought credits
                  </h3>
                  <p className="text-body-xs text-text-gray-tertiary">
                    Extra AI assessments stay until you use them.
                  </p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-spacing-3xl">
                  <UsageAllowanceCard
                    item={extraAssessmentsCard(
                      assessments,
                      onBuyAssessments ? 'buy' : 'ask_admin',
                    )}
                    onActionClick={onBuyAssessments}
                  />
                </div>
              </section>
            )}

            <AddonsComingSoonCard
              title="Monthly add-ons"
              addons={MONTHLY_ADDONS}
              cannotBuyNote="Needs a plan"
              defaultOpen={false}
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
        </Tabs>
      </div>
    </div>
  );
}
