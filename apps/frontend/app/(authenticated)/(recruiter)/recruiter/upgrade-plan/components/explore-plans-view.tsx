'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Resolver } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Flame, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  PLAN_TIER,
  PricingResponseDto,
} from '@rl/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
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
  useBillingOverview,
  useCanManageBilling,
  useFeatureComparison,
  usePricing,
} from '@/services/billing';
import UpgradePlanBreadcrumb from './upgrade-plan-breadcrumb';
import { FeatureCellRenderer } from './plan-feature-check';
import PendingChangeBanner from './pending-change-banner';
import PlanChangeDialog, { PlanChangeTarget } from './plan-change-dialog';
import { useUpgradePlan } from '../context/upgrade-plan-context';
import { PLAN_ID_BY_TIER } from '../hooks/use-selected-plan';
import {
  ContactSalesFormValues,
  contactSalesSchema,
} from '../upgrade-plan.schema';

interface PlanCard {
  tier: PLAN_TIER;
  priceCode: BILLING_PRICE_CODE | null;
  name: string;
  description: string | null;
  price: string | null;
  priceUnit: string;
  note: string | null;
  mostPopular: boolean;
  contactSales: boolean;
  purchasable: boolean;
}

const badgeClass =
  'inline-flex items-center rounded-md px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong!';

function toPlanCards(pricing: PricingResponseDto): PlanCard[] {
  const { currency, tax, plans } = pricing;
  const money = (pence: number) => formatPence(pence, { currency });

  return plans.map((plan) => {
    const isAnnual =
      plan.interval === BILLING_INTERVAL.YEAR &&
      plan.monthlyEquivalentNet !== null;
    return {
      tier: plan.tier,
      priceCode: plan.priceCode,
      name: plan.name,
      description: plan.description,
      price: plan.price
        ? money(isAnnual ? plan.monthlyEquivalentNet! : plan.price.netAmount)
        : null,
      priceUnit: isAnnual ? 'Per Month' : 'Per Year',
      note:
        plan.price && isAnnual
          ? `Billed ${money(plan.price.netAmount)} annually upfront + ${tax.displayName}`
          : null,
      mostPopular: plan.mostPopular,
      contactSales: plan.contactSales,
      purchasable: plan.purchasable,
    };
  });
}

export default function ExplorePlansView() {
  const router = useRouter();
  const { setSelectedPlanId } = useUpgradePlan();
  const canManage = useCanManageBilling();
  const {
    pricing,
    isLoading: isPricingLoading,
    isError: isPricingError,
    error: pricingError,
    refetch: refetchPricing,
  } = usePricing();
  const {
    comparison,
    isLoading: isComparisonLoading,
    isError: isComparisonError,
  } = useFeatureComparison();
  const { subscription } = useBillingOverview();
  const [contactOpen, setContactOpen] = useState(false);
  const [switchPlanTarget, setSwitchPlanTarget] =
    useState<PlanChangeTarget | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactSalesFormValues>({
    resolver: yupResolver(
      contactSalesSchema,
    ) as Resolver<ContactSalesFormValues>,
    defaultValues: {
      name: '',
      email: '',
      company: '',
      message: '',
    },
    mode: 'onSubmit',
  });

  const cards = pricing ? toPlanCards(pricing) : [];
  const currentCard = subscription
    ? cards.find((card) => card.tier === subscription.tier) || null
    : null;

  const handleSelectPlan = (card: PlanCard) => {
    if (subscription) {
      if (card.priceCode) {
        setSwitchPlanTarget({ name: card.name, priceCode: card.priceCode });
      }
      return;
    }

    const planId = PLAN_ID_BY_TIER[card.tier];
    if (!planId) return;
    setSelectedPlanId(planId);
    router.push('/recruiter/upgrade-plan/customise');
  };

  const onSubmitSales = handleSubmit(() => {
    toast.success('Thanks! Our sales team will reach out shortly.');
    setContactOpen(false);
    reset();
  });

  const handleContactOpenChange = (open: boolean) => {
    setContactOpen(open);
    if (!open) {
      reset();
    }
  };

  const renderCardAction = (card: PlanCard) => {
    if (card.tier === subscription?.tier) {
      return (
        <Button
          type="button"
          disabled
          className="w-full h-10 rounded-lg text-label-sm font-label-sm-strong!"
        >
          Current plan
        </Button>
      );
    }

    if (!card.purchasable && !card.contactSales) {
      return (
        <Button
          type="button"
          disabled
          className="w-full h-10 rounded-lg text-label-sm font-label-sm-strong!"
        >
          Coming soon
        </Button>
      );
    }

    if (!card.purchasable) {
      return (
        <Button
          type="button"
          onClick={() => setContactOpen(true)}
          className="w-full h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
        >
          Contact Sales
        </Button>
      );
    }

    return (
      <>
        <Button
          type="button"
          disabled={!canManage}
          onClick={() => handleSelectPlan(card)}
          className="w-full h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
        >
          Choose {card.name}
        </Button>

        {card.contactSales && (
          <p className="text-center text-label-xs text-text-gray-tertiary">
            or,{' '}
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              className="font-label-xs-strong! text-text-gray-primary hover:text-text-brand-primary underline-offset-2 hover:underline cursor-pointer"
            >
              Contact Sales
            </button>
          </p>
        )}
      </>
    );
  };

  return (
    <div>
      <UpgradePlanBreadcrumb
        segments={[
          { label: 'Upgrade Plan', href: '/recruiter/upgrade-plan' },
          { label: 'Explore more plans' },
        ]}
      />

      <div className="p-spacing-4xl max-w-[1360px] mx-auto space-y-spacing-4xl">
        {/* Page Heading */}
        <div className="space-y-spacing-2xs">
          <h1 className="text-heading-sm! font-heading-sm-strong! text-text-gray-primary">
            Upgrade Plan
          </h1>
          <p className="text-body-sm text-text-gray-tertiary">
            Start simple and unlock powerful tools, insights, and resources as
            you grow.
          </p>
          {!canManage && (
            <p className="text-body-sm text-text-gray-tertiary">
              Only your organisation admin can buy or change the plan.
            </p>
          )}
        </div>

        {isPricingLoading && (
          <div className="grid grid-cols-1 gap-spacing-3xl md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[268px] rounded-2xl" />
            ))}
          </div>
        )}

        {isPricingError && (
          <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-4xl flex flex-col items-center gap-spacing-xl text-center">
            <p className="text-body-sm text-text-gray-tertiary">
              {pricingError?.message || "We couldn't load the plans."}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => refetchPricing()}
              className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary cursor-pointer"
            >
              Try again
            </Button>
          </div>
        )}

        {/* Plan Cards */}
        {pricing && (
          <div
            className={cn(
              'grid grid-cols-1 gap-spacing-3xl items-stretch',
              cards.length >= 4
                ? 'md:grid-cols-2 xl:grid-cols-4'
                : 'md:grid-cols-3',
            )}
          >
            {cards.map((card) => (
              <div
                key={card.tier}
                className={cn(
                  'bg-bg-white rounded-2xl border border-border-gray-secondary p-spacing-4xl shadow-xs flex flex-col transition-all',
                  card.mostPopular
                    ? 'border-border-brand-primary py-spacing-6xl md:-my-spacing-2xl shadow-sm min-h-[300px]'
                    : 'min-h-[268px]',
                )}
              >
                <div className="space-y-spacing-4xl">
                  {/* Title + Badge */}
                  <div className="space-y-spacing-2xs">
                    <div className="flex items-center justify-between gap-spacing-sm">
                      <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
                        {card.name}
                      </h3>
                      {card.mostPopular && (
                        <span
                          className={cn(
                            badgeClass,
                            'gap-spacing-2xs whitespace-nowrap border border-others-brand-light bg-others-brand-brand-zero',
                          )}
                        >
                          <Flame className="size-3 text-others-brand-default" />
                          <span className="text-others-brand-dark">
                            Most Popular
                          </span>
                        </span>
                      )}
                    </div>
                    {card.description && (
                      <p className="text-label-xs text-text-gray-tertiary">
                        {card.description}
                      </p>
                    )}
                  </div>

                  {/* Price */}
                  <div className="flex items-baseline gap-spacing-xs">
                    <span className="text-heading-md font-heading-md-strong! text-text-gray-primary">
                      {card.price ?? 'Custom'}
                    </span>
                    {card.price && (
                      <span className="text-label-xs text-text-gray-quaternary">
                        {card.priceUnit}
                      </span>
                    )}
                  </div>
                </div>

                {/* Action + Billing Note */}
                <div className="mt-spacing-4xl space-y-spacing-xl">
                  {renderCardAction(card)}

                  {card.note && (
                    <p className="text-center text-label-xs text-text-gray-quaternary leading-relaxed">
                      {card.note}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {subscription && <PendingChangeBanner subscription={subscription} />}

        {/* Full-Width Bottom Banner (shown only when the tenant has a plan) */}
        {subscription && (
          <div className="rounded-2xl border border-border-gray-secondary bg-bg-white px-spacing-4xl py-spacing-3xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-2xl">
            <div className="space-y-spacing-2xs">
              <div className="flex items-center gap-spacing-sm flex-wrap">
                <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
                  Your current plan: {subscription.name}
                </h3>
                <span
                  className={cn(
                    badgeClass,
                    'bg-bg-success-soft-primary border border-border-success/20 text-text-success',
                  )}
                >
                  Current
                </span>
              </div>
              {currentCard?.description && (
                <p className="text-label-xs text-text-gray-tertiary">
                  {currentCard.description}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-spacing-3xl shrink-0">
              {currentCard?.price && (
                <div className="flex items-baseline gap-spacing-xs">
                  <span className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
                    {currentCard.price}
                  </span>
                  <span className="text-label-xs text-text-gray-quaternary">
                    {currentCard.priceUnit}
                  </span>
                </div>
              )}

              <Button
                type="button"
                onClick={() => router.push('/recruiter/upgrade-plan')}
                className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-3xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
              >
                View Plan
              </Button>
            </div>
          </div>
        )}

        {/* Features Comparison Table */}
        {isComparisonLoading && (
          <Skeleton className="h-[480px] rounded-xl" />
        )}

        {isComparisonError && (
          <p className="text-body-sm text-text-gray-tertiary">
            We couldn&apos;t load the feature comparison.
          </p>
        )}

        {comparison && (
          <div className="rounded-xl border border-border-gray-secondary bg-bg-white overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-bg-gray-soft-secondary border-b border-border-gray-secondary hover:bg-bg-gray-soft-secondary">
                  <TableHead className="w-[38%] min-w-[260px] py-spacing-2xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-secondary">
                    Feature
                  </TableHead>
                  {comparison.tiers.map(({ tier, name }) => (
                    <TableHead
                      key={tier}
                      className="py-spacing-2xl px-spacing-2xl text-label-sm font-label-sm-strong! text-text-gray-secondary"
                    >
                      <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                        {name}
                      </span>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {comparison.features.map((feature) => (
                  <TableRow
                    key={feature.key}
                    className="border-b border-border-gray-secondary last:border-b-0 hover:bg-bg-gray-soft-secondary/40"
                  >
                    <TableCell className="py-spacing-2xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-secondary whitespace-normal">
                      {feature.label}
                    </TableCell>
                    {comparison.tiers.map(({ tier }) => (
                      <TableCell
                        key={tier}
                        className="py-spacing-2xl px-spacing-2xl"
                      >
                        <div className="pl-spacing-xl">
                          <FeatureCellRenderer cell={feature.plans[tier]} />
                        </div>
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <PlanChangeDialog
        target={switchPlanTarget}
        currency={pricing?.currency ?? 'gbp'}
        onClose={() => setSwitchPlanTarget(null)}
      />

      {/* Contact Sales Modal for Gold Plan */}
      <Dialog open={contactOpen} onOpenChange={handleContactOpenChange}>
        <DialogContent className="sm:max-w-md bg-bg-white border-border-gray-secondary">
          <DialogHeader>
            <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary flex items-center gap-spacing-sm">
              <CheckCircle2 className="size-5 text-text-brand-primary" />
              Contact Sales
            </DialogTitle>
            <DialogDescription className="text-body-sm text-text-gray-tertiary">
              Tell us about your team&apos;s hiring volume and our enterprise
              specialist will prepare a tailored Gold or custom plan.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={onSubmitSales}
            noValidate
            className="space-y-spacing-2xl"
          >
            <div className="space-y-spacing-xs">
              <Label
                htmlFor="sales-name"
                className="text-label-sm font-label-sm-strong! text-text-gray-secondary"
              >
                Full Name <span className="text-text-brand-primary">*</span>
              </Label>
              <Input
                id="sales-name"
                placeholder="Enter your name"
                aria-invalid={!!errors.name}
                {...register('name')}
                className="h-10 rounded-lg border-border-gray-primary"
              />
              {errors.name && (
                <p className="text-sm text-red-500">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-spacing-xs">
              <Label
                htmlFor="sales-email"
                className="text-label-sm font-label-sm-strong! text-text-gray-secondary"
              >
                Work Email <span className="text-text-brand-primary">*</span>
              </Label>
              <Input
                id="sales-email"
                type="email"
                placeholder="name@company.com"
                aria-invalid={!!errors.email}
                {...register('email')}
                className="h-10 rounded-lg border-border-gray-primary"
              />
              {errors.email && (
                <p className="text-sm text-red-500">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-spacing-xs">
              <Label
                htmlFor="sales-company"
                className="text-label-sm font-label-sm-strong! text-text-gray-secondary"
              >
                Organisation Name
              </Label>
              <Input
                id="sales-company"
                placeholder="Your organisation"
                {...register('company')}
                className="h-10 rounded-lg border-border-gray-primary"
              />
            </div>

            <div className="space-y-spacing-xs">
              <Label
                htmlFor="sales-message"
                className="text-label-sm font-label-sm-strong! text-text-gray-secondary"
              >
                Hiring Requirements
              </Label>
              <Textarea
                id="sales-message"
                placeholder="Share expected monthly roles, locations, or team seats..."
                rows={3}
                {...register('message')}
                className="rounded-lg border-border-gray-primary"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleContactOpenChange(false)}
                className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white hover:bg-bg-brand-solid-primary/90 cursor-pointer"
              >
                Send Request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
