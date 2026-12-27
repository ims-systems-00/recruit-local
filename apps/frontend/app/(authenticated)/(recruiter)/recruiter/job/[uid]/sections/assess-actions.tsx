'use client';
import { createContext, useContext, useState } from 'react';
import { useSession } from 'next-auth/react';
import { ApplicationAuthZEntity } from '@rl/authz';
import { AbilityAction, JOBS_STATUS_ENUMS } from '@rl/types';
import { Sparkles } from 'lucide-react';
import { useAbility } from '@/authz/ability-context';
import { usePlanLimitPrompt } from '@/components/billing/plan-limit-dialog';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import {
  ASSESS_REFRESH_DELAYS_MS,
  useAssessApplications,
  useJobOverview,
} from '@/services/application/application.client';
import { notAssessedReason } from '@/services/application/application.match';
import { Application } from '@/services/application/application.type';

interface AssessContextValue {
  /** The user may assess and the job is open. */
  canAssess: boolean;
  assess: (applicationId: string) => void;
  isAssessing: (applicationId: string) => boolean;
  assessWaiting: () => void;
  isAssessingWaiting: boolean;
}

const AssessContext = createContext<AssessContextValue>({
  canAssess: false,
  assess: () => {},
  isAssessing: () => false,
  assessWaiting: () => {},
  isAssessingWaiting: false,
});

export function AssessProvider({
  jobId,
  jobStatus,
  children,
}: {
  jobId: string;
  jobStatus?: string;
  children: React.ReactNode;
}) {
  const ability = useAbility();
  const { data: session } = useSession();
  const { showPlanLimit, planLimitDialog } = usePlanLimitPrompt();
  const { assessApplication, assessWaiting } = useAssessApplications({
    onPlanLimit: showPlanLimit,
  });
  const [assessing, setAssessing] = useState<ReadonlySet<string>>(new Set());
  const [isAssessingWaiting, setIsAssessingWaiting] = useState(false);

  const canAssess =
    jobStatus === JOBS_STATUS_ENUMS.OPEN &&
    ability.can(
      AbilityAction.Update,
      new ApplicationAuthZEntity({ tenantId: session?.user?.tenantId }),
    );

  const stopAssessing = (applicationId: string) =>
    setAssessing((ids) => {
      const next = new Set(ids);
      next.delete(applicationId);
      return next;
    });

  const assess = async (applicationId: string) => {
    setAssessing((ids) => new Set(ids).add(applicationId));
    if (!(await assessApplication(applicationId))) {
      stopAssessing(applicationId);
      return;
    }
    // freed after the last refresh, so a card that went back to waiting can be sent again
    setTimeout(
      () => stopAssessing(applicationId),
      Math.max(...ASSESS_REFRESH_DELAYS_MS),
    );
  };

  const assessAllWaiting = async () => {
    setIsAssessingWaiting(true);
    await assessWaiting(jobId);
    setIsAssessingWaiting(false);
  };

  return (
    <AssessContext.Provider
      value={{
        canAssess,
        assess,
        isAssessing: (applicationId) => assessing.has(applicationId),
        assessWaiting: assessAllWaiting,
        isAssessingWaiting,
      }}
    >
      {children}
      {planLimitDialog}
    </AssessContext.Provider>
  );
}

/** "Assess now" for a card or row that wasn't assessed; nothing otherwise. */
export function AssessMenuItem({ application }: { application: Application }) {
  const { canAssess, assess, isAssessing } = useContext(AssessContext);
  if (!canAssess || !notAssessedReason(application)) return null;

  const pending = isAssessing(application._id);

  return (
    <DropdownMenuItem
      disabled={pending}
      onSelect={() => assess(application._id)}
      className=" text-label-sm font-label-sm-strong! text-text-gray-secondary"
    >
      {pending ? 'Assessing…' : 'Assess now'}
    </DropdownMenuItem>
  );
}

/** Sends the job's waiting applications for assessment. Hidden when none are waiting. */
export function AssessWaitingButton({ jobId }: { jobId: string }) {
  const { canAssess, assessWaiting, isAssessingWaiting } =
    useContext(AssessContext);
  const { overview } = useJobOverview(jobId, 'week');
  const waiting = overview?.notAssessed ?? 0;

  if (!canAssess || !waiting) return null;

  return (
    <Button
      variant="outline"
      disabled={isAssessingWaiting}
      onClick={assessWaiting}
      className="flex gap-spacing-2xs items-center h-10 rounded-lg text-label-sm font-label-sm-strong! text-text-gray-secondary"
    >
      <Sparkles />
      {isAssessingWaiting ? 'Sending…' : `Assess waiting (${waiting})`}
    </Button>
  );
}
