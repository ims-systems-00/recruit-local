'use client';
import Link from 'next/link';
import type { PlanLimitKey } from '@rl/types';
import { cn } from '@/lib/utils';
import {
  PLAN_LIMIT_LABELS,
  useCanManageBilling,
  useUsage,
} from '@/services/billing';

/** "2 of 3 live vacancies", with an upgrade link once the limit is reached. */
export function PlanUsageCounter({ limitKey }: { limitKey: PlanLimitKey }) {
  const { usage } = useUsage();
  const canManage = useCanManageBilling();
  const current = usage?.[limitKey];

  if (!current) return null;

  const { used, limit } = current;
  const label = PLAN_LIMIT_LABELS[limitKey];
  const atLimit = limit !== null && used >= limit;

  return (
    <div
      className={cn(
        'h-10 flex items-center gap-spacing-md px-spacing-lg rounded-lg border text-label-sm font-label-sm-strong!',
        atLimit
          ? 'border-others-warning-light bg-others-warning-light text-others-warning-dark'
          : 'border-border-gray-primary bg-bg-gray-soft-primary text-text-gray-secondary',
      )}
    >
      <span>
        {limit === null
          ? `${used} ${label}`
          : limit === 0
            ? `No ${label} on your plan`
            : `${used} of ${limit} ${label}`}
      </span>
      {atLimit && canManage && (
        <Link
          href="/recruiter/upgrade-plan"
          className="underline underline-offset-2 text-text-brand-primary"
        >
          Upgrade
        </Link>
      )}
    </div>
  );
}
