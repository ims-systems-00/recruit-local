'use client';
import React from 'react';
import type { PlanFeatureCell } from '@rl/types';
import { Skeleton } from '@/components/ui/skeleton';
import {
  planPriceDisplay,
  useFeatureComparison,
  usePricing,
} from '@/services/billing';
import { useIsCandidate } from '@/services/user/user.client';
import Banner from './sections/banner';
import Benifits from './sections/benifits';
import PricingCardItem from './sections/pricing-card-item';
import { CheckCheck } from 'lucide-react';

const UPGRADE_PLAN_HREF = '/recruiter/upgrade-plan';

const cellClass =
  ' whitespace-nowrap text-left p-spacing-2xl text-label-lg font-label-lg-strong! text-text-gray-secondary';

function FeatureCell({ cell }: { cell?: PlanFeatureCell }) {
  if (cell?.value) return <span className="flex">{cell.value}</span>;
  if (cell?.included) {
    return (
      <span className=" flex w-6 h-6 items-center justify-center rounded-full border border-others-brand-light bg-others-brand-brand-zero">
        <CheckCheck className="size-3 text-others-brand-default" />
      </span>
    );
  }
  return (
    <span className="flex w-6 h-6 items-center justify-center text-others-gray-default">
      -
    </span>
  );
}

function LoadError({ message }: { message: string }) {
  return (
    <p className="text-center text-body-md text-text-gray-tertiary">
      {message}
    </p>
  );
}

export default function PricingPage() {
  const { isCandidate, isLoading: isSessionLoading } = useIsCandidate();
  const canChoosePlan = !isCandidate && !isSessionLoading;
  const { pricing, isLoading: isPricingLoading, isError: isPricingError } =
    usePricing();
  const {
    comparison,
    isLoading: isComparisonLoading,
    isError: isComparisonError,
  } = useFeatureComparison();

  return (
    <div>
      <Banner />
      <div className="max-w-[1280px] mx-auto px-spacing-5xl py-spacing-10xl space-y-spacing-9xl">
        <div className=" flex flex-col items-center justify-center text-center gap-y-spacing-3xl">
          <p className=" text-label-sm font-label-sm-strong! text-text-brand-secondary">
            PRICING
          </p>
          <p className=" text-heading-lg font-heading-lg-strong! text-text-gray-primary">
            Pick Your Hiring Plan
          </p>
          <p className=" text-body-md text-text-gray-secondary">
            All plans are billed annually. Switch plans or cancel any time.
          </p>
        </div>
        <div className=" space-y-spacing-7xl">
          {isPricingLoading && (
            <div className=" grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-spacing-4xl">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-[268px] rounded-2xl" />
              ))}
            </div>
          )}
          {isPricingError && (
            <LoadError message="We couldn't load the plans. Please try again later." />
          )}
          {pricing && (
            <div className=" grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-spacing-4xl items-stretch">
              {pricing.plans.map((plan) => (
                <PricingCardItem
                  key={plan.tier}
                  title={plan.name}
                  subtitle={plan.description}
                  {...planPriceDisplay(plan, pricing)}
                  isPopular={plan.mostPopular}
                  buttonText={
                    plan.purchasable ? `Choose ${plan.name}` : 'Coming soon'
                  }
                  href={
                    plan.purchasable && canChoosePlan ? UPGRADE_PLAN_HREF : null
                  }
                  contactSales={plan.contactSales}
                />
              ))}
            </div>
          )}

          {isComparisonLoading && <Skeleton className="h-[480px] rounded-2xl" />}
          {isComparisonError && (
            <LoadError message="We couldn't load the plan features." />
          )}
          {comparison && (
            <div className=" overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className=" border-b border-border-gray-secondary bg-bg-gray-soft-secondary">
                    <th className=" whitespace-nowrap text-left p-spacing-2xl text-label-lg font-label-lg-strong! text-text-gray-secondary">
                      <span className=" flex w-full border-r border-border-gray-primary">
                        Features
                      </span>
                    </th>
                    {comparison.tiers.map(({ tier, name }, index) => (
                      <th
                        key={tier}
                        className=" whitespace-nowrap text-left p-spacing-2xl text-label-lg font-label-lg-strong! text-text-gray-secondary"
                      >
                        <span
                          className={
                            index < comparison.tiers.length - 1
                              ? 'flex w-full border-r border-border-gray-primary'
                              : 'flex w-full'
                          }
                        >
                          {name}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparison.features.map((feature) => (
                    <tr
                      key={feature.key}
                      className=" border-b border-border-gray-secondary"
                    >
                      <td className="text-left p-spacing-2xl text-label-lg font-label-lg-strong! text-text-gray-secondary">
                        <span className=" flex w-full ">{feature.label}</span>
                      </td>
                      {comparison.tiers.map(({ tier }) => (
                        <td key={tier} className={cellClass}>
                          <FeatureCell cell={feature.plans[tier]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      <Benifits />
    </div>
  );
}
