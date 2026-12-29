'use client';
import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { Gauge, X } from 'lucide-react';
import { PLAN_TIER, type PlanLimitErrorData } from '@rl/types';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  BUY_ASSESSMENTS_HREF,
  BUY_SLOTS_HREF,
  PLAN_LIMIT_LABELS,
  useCanManageBilling,
} from '@/services/billing';

export type PlanLimitPrompt = { limit: PlanLimitErrorData; message: string };

export function PlanLimitDialog({
  prompt: { limit, message },
  onClose,
}: {
  prompt: PlanLimitPrompt;
  onClose: () => void;
}) {
  const canManage = useCanManageBilling();
  const isAssessments = limit.key === 'aiAssessmentsPerMonth';
  // only a paid plan can have extra slots
  const canAddSlots =
    limit.key === 'liveJobs' && limit.tier !== PLAN_TIER.PAYG;

  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className="bg-white min-w-[400px] max-w-[400px]! rounded-3xl border border-others-brand-light gap-spacing-5xl">
        <AlertDialogCancel
          variant="ghost"
          size="icon"
          aria-label="Close"
          className="absolute top-4 right-4 cursor-pointer text-fg-gray-secondary"
        >
          <X />
        </AlertDialogCancel>
        <AlertDialogHeader className="gap-spacing-2xl">
          <div className="flex justify-center items-center rounded-xl w-12 h-12 min-w-12 min-h-12 bg-others-brand-brand-zero border border-others-brand-light">
            <Gauge className="text-others-brand-dark" />
          </div>
          <AlertDialogTitle className="text-label-lg font-label-lg-strong! text-text-gray-primary">
            {isAssessments
              ? 'Get more AI assessments'
              : limit.tier === PLAN_TIER.PAYG && limit.limit === 0
                ? 'Choose a plan or buy a Single pass'
                : canAddSlots
                  ? 'You need another live slot'
                  : 'Upgrade your plan to continue'}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-body-sm text-text-gray-tertiary">
            {message}
          </AlertDialogDescription>
          {limit.limit !== null && limit.limit > 0 && (
            <p className="text-label-sm font-label-sm-strong! text-text-gray-secondary">
              {limit.used} of {limit.limit} {PLAN_LIMIT_LABELS[limit.key]} used
            </p>
          )}
          {!canManage && (
            <p className="text-body-sm text-text-gray-tertiary">
              Only your organisation admin can{' '}
              {isAssessments
                ? 'buy assessments or '
                : canAddSlots
                  ? 'buy slots or '
                  : ''}
              change the plan.
            </p>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter className="flex gap-spacing-2xl">
          {canManage && canAddSlots ? (
            <Button
              asChild
              variant="outline"
              className="cursor-pointer flex-1 h-10 rounded-lg text-label-sm font-label-sm-strong! text-text-gray-secondary"
            >
              <Link href="/recruiter/upgrade-plan/plans">View plans</Link>
            </Button>
          ) : (
            <AlertDialogCancel className="cursor-pointer flex-1 h-10 rounded-lg text-label-sm font-label-sm-strong! text-text-gray-secondary">
              {canManage ? 'Not now' : 'Close'}
            </AlertDialogCancel>
          )}
          {canManage && (
            <Button
              asChild
              className="cursor-pointer flex-1 h-10 rounded-lg text-label-sm font-label-sm-strong! text-text-white bg-bg-brand-solid-primary"
            >
              <Link
                href={
                  isAssessments
                    ? BUY_ASSESSMENTS_HREF
                    : canAddSlots
                      ? BUY_SLOTS_HREF
                      : '/recruiter/upgrade-plan'
                }
              >
                {isAssessments
                  ? 'Buy assessments'
                  : canAddSlots
                    ? 'Buy a slot'
                    : 'View plans'}
              </Link>
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Upgrade prompt for any plan-limited request. */
export function usePlanLimitPrompt() {
  const [prompt, setPrompt] = useState<PlanLimitPrompt | null>(null);

  const showPlanLimit = useCallback(
    (limit: PlanLimitErrorData, message: string) =>
      setPrompt({ limit, message }),
    [],
  );

  const planLimitDialog = prompt && (
    <PlanLimitDialog prompt={prompt} onClose={() => setPrompt(null)} />
  );

  return { showPlanLimit, planLimitDialog };
}
