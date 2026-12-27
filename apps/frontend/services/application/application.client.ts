'use client';

import {
  useQuery,
  useMutation,
  useQueryClient,
  useInfiniteQuery,
  InfiniteData,
  QueryKey,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  getApplications,
  getApplicationById,
  getApplicationFiles,
  createApplication,
  updateApplication,
  softDeleteApplication,
  hardDeleteApplication,
  restoreApplication,
  moveApplicationToColumn,
  getJobOverview,
  assessApplication,
  assessWaitingApplications,
} from './application.server';
import type {
  ApplicationCreateInput,
  ApplicationUpdateInput,
  Application,
  ApplicationListResponse,
  ApplicationListFilters,
  MoveApplicationToColumnInput,
  JobOverview,
  JobOverviewRange,
  ApplicationFiles,
  AssessApplicationsResult,
} from './application.type';
import { useRouter } from 'next/navigation';
import moment from 'moment';
import type { PlanLimitErrorData } from '@rl/types';
import {
  billingKeys,
  BUY_ASSESSMENTS_HREF,
  planLimitFrom,
  useCanManageBilling,
} from '@/services/billing';

// --- QUERY KEYS ---
export const applicationKeys = {
  all: ['applications'] as const,
  lists: () => [...applicationKeys.all, 'list'] as const,
  list: (filters: ApplicationListFilters) =>
    [...applicationKeys.lists(), filters] as const,
  details: () => [...applicationKeys.all, 'detail'] as const,
  detail: (id: string) => [...applicationKeys.details(), id] as const,
  // Under `all`, so every application mutation's invalidation refreshes it too.
  overview: (jobId: string, range: JobOverviewRange) =>
    [...applicationKeys.all, 'overview', jobId, range] as const,
};

export function useApplications(filters: ApplicationListFilters = {}) {
  const query = useQuery<ApplicationListResponse, Error>({
    queryKey: applicationKeys.list(filters),
    queryFn: async () => {
      const response = await getApplications(filters);
      if (!response.success) throw new Error(response.message);
      return response.data as ApplicationListResponse;
    },
  });

  return {
    applications: query.data?.docs || [],
    pagination: query.data?.pagination,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    isFetching: query.isFetching,
  };
}

export function useJobOverview(jobId: string, range: JobOverviewRange) {
  const query = useQuery<JobOverview, Error>({
    queryKey: applicationKeys.overview(jobId, range),
    queryFn: async () => {
      const response = await getJobOverview({
        jobId,
        range,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (!response.success) throw new Error(response.message);
      return response.data as JobOverview;
    },
    enabled: !!jobId,
  });

  return {
    overview: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    isFetching: query.isFetching,
  };
}

export function useInfiniteApplications(filters: ApplicationListFilters = {}) {
  return useInfiniteQuery<
    ApplicationListResponse,
    Error,
    InfiniteData<ApplicationListResponse, string | undefined>,
    QueryKey,
    string | undefined
  >({
    queryKey: applicationKeys.list(filters),
    queryFn: async ({ pageParam }) => {
      const response = await getApplications(
        pageParam ? { ...filters, cursor: pageParam } : filters,
      );

      if (!response.success) throw new Error(response.message);

      return response.data as ApplicationListResponse;
    },
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => {
      return lastPage.pagination?.hasNextPage
        ? lastPage.pagination.nextCursor
        : undefined;
    },
  });
}

export function useApplication(id: string) {
  const query = useQuery<Application, Error>({
    queryKey: applicationKeys.detail(id),
    queryFn: async () => {
      const response = await getApplicationById(id);
      if (!response.success) throw new Error(response.message);
      return response.data as Application;
    },
    enabled: !!id,
  });

  return {
    application: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

// Download links for an application's CV and case studies. Fetched on demand,
// when a file is downloaded, so the short-lived links are always fresh.
export function useApplicationFiles() {
  const mutation = useMutation<ApplicationFiles, Error, string>({
    mutationFn: async (id: string) => {
      const response = await getApplicationFiles(id);
      if (!response.success) throw new Error(response.message);
      return response.data as ApplicationFiles;
    },
  });

  return {
    getApplicationFiles: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

export function useCreateApplication() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const mutation = useMutation({
    mutationFn: (payload: ApplicationCreateInput) => createApplication(payload),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Application created successfully');
        queryClient.invalidateQueries({ queryKey: applicationKeys.all });
        queryClient.invalidateQueries({ queryKey: ['jobs'] });
        router.push(`/candidate/jobs`);
      } else {
        toast.error(response.message);
      }
    },
    onError: (error) =>
      toast.error(error.message || 'Failed to create application'),
  });

  return {
    createApplication: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

export function useUpdateApplication() {
  const mutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: ApplicationUpdateInput;
    }) => updateApplication(id, payload),
  });

  const updateApplicationAsync = async ({
    id,
    payload,
    onSuccessCallback,
  }: {
    id: string;
    payload: ApplicationUpdateInput;
    onSuccessCallback?: (data: Application) => void;
  }) => {
    try {
      const response = await mutation.mutateAsync({ id, payload });

      if (response.success) {
        toast.success(response.message || 'Application updated successfully');
        onSuccessCallback?.(response.data as Application);
      } else {
        toast.error(response.message);
      }
    } catch (error: any) {
      toast.error(error.message || 'Failed to update Application');
    }
  };

  return {
    updateApplication: updateApplicationAsync,
    isPending: mutation.isPending,
    error: mutation.error,
  };
}

export function useMoveApplicationToColumn() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: MoveApplicationToColumnInput;
    }) => moveApplicationToColumn(id, payload),
  });

  const moveApplicationToColumnAsync = async ({
    id,
    payload,
    onSuccessCallback,
    onErrorCallback,
  }: {
    id: string;
    payload: MoveApplicationToColumnInput;
    onSuccessCallback?: (data: Application) => void;
    onErrorCallback?: () => void;
  }) => {
    try {
      const response = await mutation.mutateAsync({ id, payload });

      if (response.success) {
        toast.success(
          response.message || 'Application moved to column successfully',
        );
        await queryClient.invalidateQueries({ queryKey: applicationKeys.all });
        // queryClient.invalidateQueries({ queryKey: ['statuses'] });
        onSuccessCallback?.(response.data as Application);
      } else {
        toast.error(response.message);
        onErrorCallback?.();
      }
    } catch (error: any) {
      toast.error(error.message || 'Failed to move application to column');
      onErrorCallback?.();
    }
  };

  return {
    moveApplicationToColumn: moveApplicationToColumnAsync,
    isPending: mutation.isPending,
    error: mutation.error,
  };
}

export function useSoftDeleteApplication() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (id: string) => softDeleteApplication(id),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Application moved to trash');
        queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      } else {
        toast.error(response.message);
      }
    },
    onError: (error) =>
      toast.error(error.message || 'Failed to delete application'),
  });

  return {
    softDeleteApplication: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

export function useHardDeleteApplication() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (id: string) => hardDeleteApplication(id),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Application permanently deleted');
        queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      } else {
        toast.error(response.message);
      }
    },
    onError: (error) =>
      toast.error(error.message || 'Failed to permanently delete application'),
  });

  return {
    hardDeleteApplication: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

export function useRestoreApplication() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (id: string) => restoreApplication(id),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Application restored successfully');
        queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      } else {
        toast.error(response.message);
      }
    },
    onError: (error) =>
      toast.error(error.message || 'Failed to restore application'),
  });

  return {
    restoreApplication: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}

// scores land once the ranking queue has run, so look again a little later
export const ASSESS_REFRESH_DELAYS_MS = [3_000, 15_000];

const assessedMessage = ({
  queued,
  stillWaiting,
  resetsAt,
}: AssessApplicationsResult): string => {
  if (!queued) return 'Nothing is waiting to be assessed.';
  const sent = `${queued} sent for assessment.`;
  if (!stillWaiting) return sent;
  const resets = resetsAt
    ? ` – your allowance resets on ${moment(resetsAt).format('D MMM')}`
    : '';
  return `${sent} ${stillWaiting} still waiting${resets}.`;
};

/** Sends one waiting application, or a job's whole backlog, for assessment. */
export function useAssessApplications({
  onPlanLimit,
}: {
  /** Shows the upgrade prompt instead of a toast. */
  onPlanLimit?: (limit: PlanLimitErrorData, message: string) => void;
} = {}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const canBuy = useCanManageBilling();
  const mutation = useMutation({
    mutationFn: (target: { applicationId: string } | { jobId: string }) =>
      'applicationId' in target
        ? assessApplication(target.applicationId)
        : assessWaitingApplications(target.jobId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    queryClient.invalidateQueries({ queryKey: billingKeys.usage() });
  };

  const run = async (
    target: { applicationId: string } | { jobId: string },
  ): Promise<boolean> => {
    try {
      const response = await mutation.mutateAsync(target);
      const limit = planLimitFrom(response);

      if (limit && onPlanLimit) {
        onPlanLimit(limit, response.message ?? '');
        return false;
      }
      if (!response.success) {
        toast.error(response.message);
        return false;
      }

      toast.success(assessedMessage(response.data), {
        action:
          canBuy && response.data.stillWaiting
            ? {
                label: 'Buy more',
                onClick: () => router.push(BUY_ASSESSMENTS_HREF),
              }
            : undefined,
      });
      refresh();
      ASSESS_REFRESH_DELAYS_MS.forEach((ms) => setTimeout(refresh, ms));
      return response.data.queued > 0;
    } catch (error: any) {
      toast.error(error.message || 'Failed to assess applications');
      return false;
    }
  };

  return {
    assessApplication: (applicationId: string) => run({ applicationId }),
    assessWaiting: (jobId: string) => run({ jobId }),
  };
}
