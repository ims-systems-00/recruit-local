'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Resolver } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Flame, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import UpgradePlanBreadcrumb from './upgrade-plan-breadcrumb';
import { FeatureCellRenderer } from './plan-feature-check';
import { useUpgradePlan } from '../context/upgrade-plan-context';
import { FEATURE_COMPARISON_ROWS, PLAN_OPTIONS } from '../data';
import { PlanOption } from '../types';
import {
  ContactSalesFormValues,
  contactSalesSchema,
} from '../upgrade-plan.schema';

export default function ExplorePlansView() {
  const router = useRouter();
  const {
    billingCycle,
    setBillingCycle,
    setSelectedPlanId,
    activeSubscription,
  } = useUpgradePlan();
  const [contactOpen, setContactOpen] = useState(false);
  const [switchPlanTarget, setSwitchPlanTarget] = useState<PlanOption | null>(
    null,
  );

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

  const bottomCurrentPlan = activeSubscription
    ? PLAN_OPTIONS.find((plan) => plan.id === activeSubscription.planId) || null
    : null;
  const topPlans = activeSubscription
    ? PLAN_OPTIONS.filter((plan) => plan.id !== activeSubscription.planId)
    : PLAN_OPTIONS;

  const handleSelectPlan = (plan: PlanOption) => {
    if (activeSubscription) {
      if (activeSubscription.planId === plan.id) {
        setSelectedPlanId(plan.id);
        router.push('/recruiter/upgrade-plan/customise');
        return;
      }
      setSwitchPlanTarget(plan);
      return;
    }

    setSelectedPlanId(plan.id);
    router.push('/recruiter/upgrade-plan/customise');
  };

  const handleConfirmSwitchPlan = () => {
    if (!switchPlanTarget) return;
    setSelectedPlanId(switchPlanTarget.id);
    setSwitchPlanTarget(null);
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
        </div>

        {/* Monthly / Yearly Toggle */}
        <div className="inline-flex items-center h-11 p-spacing-2xs gap-spacing-2xs bg-bg-gray-soft-secondary border border-border-gray-secondary rounded-full">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={cn(
              'h-9 inline-flex items-center justify-center rounded-full px-spacing-xl text-label-sm font-label-sm-strong! transition-all cursor-pointer',
              billingCycle === 'monthly'
                ? 'bg-bg-white text-text-gray-primary shadow-xs'
                : 'text-text-gray-quaternary hover:text-text-gray-primary',
            )}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('yearly')}
            className={cn(
              'h-9 inline-flex items-center justify-center gap-spacing-sm rounded-full px-spacing-xl text-label-sm font-label-sm-strong! transition-all cursor-pointer',
              billingCycle === 'yearly'
                ? 'bg-bg-white text-text-gray-primary shadow-xs'
                : 'text-text-gray-quaternary hover:text-text-gray-primary',
            )}
          >
            <span>Yearly</span>
            <span className="inline-flex items-center justify-center rounded-full h-6 bg-bg-white border border-border-gray-secondary text-text-gray-secondary px-spacing-md text-label-xs font-label-xs-strong!">
              Save 35%
            </span>
          </button>
        </div>

        {/* Plan Cards: 4 columns on first visit, or remaining 3 columns when subscribed */}
        <div
          className={cn(
            'grid grid-cols-1 gap-spacing-3xl items-center',
            activeSubscription
              ? 'md:grid-cols-3'
              : 'md:grid-cols-2 xl:grid-cols-4',
          )}
        >
          {topPlans.map((plan) => {
            const displayPrice = plan.isOneTime
              ? plan.monthlyPrice
              : billingCycle === 'yearly'
                ? plan.yearlyMonthlyPrice
                : plan.monthlyPrice;

            const isCurrentBadge = !activeSubscription && !!plan.isCurrent;

            return (
              <div
                key={plan.id}
                className={cn(
                  'bg-bg-white rounded-2xl border border-border-gray-secondary p-spacing-4xl shadow-xs flex flex-col justify-between transition-all',
                  plan.isPopular
                    ? 'border-border-brand-primary py-spacing-6xl shadow-sm min-h-[300px]'
                    : 'min-h-[268px]',
                )}
              >
                <div className="space-y-spacing-4xl">
                  {/* Title + Badge */}
                  <div className="space-y-spacing-2xs">
                    <div className="flex items-center justify-between gap-spacing-sm">
                      <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
                        {plan.name}
                      </h3>
                      <div className="flex items-center gap-spacing-xs">
                        {isCurrentBadge && (
                          <span className="inline-flex items-center rounded-md bg-bg-success-soft-primary border border-border-success/20 px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong! text-text-success">
                            Current
                          </span>
                        )}
                        {plan.isPopular && (
                          <span className="inline-flex items-center gap-spacing-2xs whitespace-nowrap rounded-md border border-others-brand-light bg-others-brand-brand-zero px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong!">
                            <Flame className="size-3 text-others-brand-default" />
                            <span className="text-others-brand-dark">
                              Most Popular
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-label-xs text-text-gray-tertiary">
                      {plan.subtitle}
                    </p>
                  </div>

                  {/* Price */}
                  <div className="flex items-baseline gap-spacing-xs">
                    <span className="text-heading-md font-heading-md-strong! text-text-gray-primary">
                      £{displayPrice}
                    </span>
                    <span className="text-label-xs text-text-gray-quaternary">
                      {plan.priceUnit}
                    </span>
                  </div>
                </div>

                {/* Action + Annual Note */}
                <div className="mt-spacing-4xl space-y-spacing-xl">
                  <Button
                    type="button"
                    onClick={() => handleSelectPlan(plan)}
                    className="w-full h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
                  >
                    {plan.ctaLabel}
                  </Button>

                  {plan.hasContactSales && (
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

                  {plan.annualBillingNote && (
                    <p className="text-center text-label-xs text-text-gray-quaternary leading-relaxed">
                      {plan.isOneTime
                        ? plan.annualBillingNote
                        : billingCycle === 'yearly'
                          ? `Billed £${plan.yearlyMonthlyPrice * 12} annually upfront`
                          : plan.annualBillingNote}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Full-Width Bottom Banner (shown only when user has an active subscription) */}
        {bottomCurrentPlan && (
          <div className="rounded-2xl border border-border-gray-secondary bg-bg-white px-spacing-4xl py-spacing-3xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-2xl">
            <div className="space-y-spacing-2xs">
              <div className="flex items-center gap-spacing-sm flex-wrap">
                <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
                  {bottomCurrentPlan.isOneTime
                    ? `Just hiring once? ${bottomCurrentPlan.name}`
                    : `Your current plan: ${bottomCurrentPlan.name}`}
                </h3>
                <span className="inline-flex items-center rounded-md bg-bg-success-soft-primary border border-border-success/20 px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong! text-text-success">
                  Current
                </span>
              </div>
              <p className="text-label-xs text-text-gray-tertiary">
                {bottomCurrentPlan.isOneTime
                  ? 'For one-time hiring. No subscription, pay per advert.'
                  : bottomCurrentPlan.subtitle}
              </p>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-spacing-3xl shrink-0">
              <div className="flex items-baseline gap-spacing-xs">
                <span className="text-heading-sm font-heading-sm-strong! text-text-gray-primary">
                  £
                  {bottomCurrentPlan.isOneTime
                    ? bottomCurrentPlan.monthlyPrice
                    : billingCycle === 'yearly'
                      ? bottomCurrentPlan.yearlyMonthlyPrice
                      : bottomCurrentPlan.monthlyPrice}
                </span>
                <span className="text-label-xs text-text-gray-quaternary">
                  {bottomCurrentPlan.priceUnit}
                </span>
              </div>

              <Button
                type="button"
                onClick={() => handleSelectPlan(bottomCurrentPlan)}
                className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-3xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
              >
                Manage Add-ons
              </Button>
            </div>
          </div>
        )}

        {/* Features Comparison Table */}
        <div className="rounded-xl border border-border-gray-secondary bg-bg-white overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-bg-gray-soft-secondary border-b border-border-gray-secondary hover:bg-bg-gray-soft-secondary">
                <TableHead className="w-[38%] min-w-[260px] py-spacing-2xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-secondary">
                  Feature
                </TableHead>
                <TableHead className="py-spacing-2xl px-spacing-2xl text-label-sm font-label-sm-strong! text-text-gray-secondary">
                  <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                    Single
                  </span>
                </TableHead>
                <TableHead className="py-spacing-2xl px-spacing-2xl text-label-sm font-label-sm-strong! text-text-gray-secondary">
                  <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                    Bronze
                  </span>
                </TableHead>
                <TableHead className="py-spacing-2xl px-spacing-2xl text-label-sm font-label-sm-strong! text-text-gray-secondary">
                  <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                    Silver
                  </span>
                </TableHead>
                <TableHead className="py-spacing-2xl px-spacing-2xl text-label-sm font-label-sm-strong! text-text-gray-secondary">
                  <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                    Gold
                  </span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {FEATURE_COMPARISON_ROWS.map((row) => (
                <TableRow
                  key={row.feature}
                  className="border-b border-border-gray-secondary last:border-b-0 hover:bg-bg-gray-soft-secondary/40"
                >
                  <TableCell className="py-spacing-2xl px-spacing-3xl text-label-sm font-label-sm-strong! text-text-gray-secondary whitespace-normal">
                    {row.feature}
                  </TableCell>
                  <TableCell className="py-spacing-2xl px-spacing-2xl">
                    <div className="pl-spacing-xl">
                      <FeatureCellRenderer value={row.single} />
                    </div>
                  </TableCell>
                  <TableCell className="py-spacing-2xl px-spacing-2xl">
                    <div className="pl-spacing-xl">
                      <FeatureCellRenderer value={row.bronze} />
                    </div>
                  </TableCell>
                  <TableCell className="py-spacing-2xl px-spacing-2xl">
                    <div className="pl-spacing-xl">
                      <FeatureCellRenderer value={row.silver} />
                    </div>
                  </TableCell>
                  <TableCell className="py-spacing-2xl px-spacing-2xl">
                    <div className="pl-spacing-xl">
                      <FeatureCellRenderer value={row.gold} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Switch Plan Confirmation Dialog (when user already has a subscription) */}
      <Dialog
        open={!!switchPlanTarget}
        onOpenChange={(open) => {
          if (!open) setSwitchPlanTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-[480px] rounded-2xl bg-bg-white border-border-gray-secondary p-spacing-4xl gap-spacing-3xl">
          <DialogHeader className="text-left space-y-spacing-md">
            <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
              Switch to {switchPlanTarget?.name} Plan
            </DialogTitle>
            <DialogDescription className="text-body-sm text-text-gray-tertiary leading-relaxed">
              Upgrade your plan to unlock premium features and enjoy enhanced
              benefits. Your new plan will be activated after confirmation.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl pt-spacing-xs">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSwitchPlanTarget(null)}
              className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmSwitchPlan}
              className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
            >
              Upgrade Now
            </Button>
          </div>
        </DialogContent>
      </Dialog>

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
