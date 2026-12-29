'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  QueryState,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import { useSession } from 'next-auth/react';
import { BillingAuthZEntity } from '@rl/authz';
import {
  AbilityAction,
  AddOnPurchaseResultDto,
  BILLING_PRICE_CODE,
  CHECKOUT_STATUS,
  CheckoutResultDto,
  CheckoutStatusDto,
  PLAN_CHANGE_KIND,
  PlanChangeResultDto,
  SUBSCRIPTION_STATUS,
} from '@rl/types';
import { formatDate } from '@/lib/utils';
import { useAbility } from '@/authz/ability-context';
import {
  buyAddOn,
  cancelPendingChange,
  cancelSubscription,
  changePlan,
  createBillingPortalSession,
  getBillingOverview,
  getCheckoutQuote,
  getCheckoutStatus,
  getFeatureComparison,
  getInvoice,
  getInvoices,
  getPricing,
  getUsage,
  keepSubscription,
  previewAddOn,
  previewPlanChange,
  setAddOnRenewal,
  startCheckout,
} from './billing.server';
import { addOnsLabel, isAssessmentPack } from './billing.format';
import type {
  AddOnPurchaseInput,
  AddOnRenewalInput,
  CancelSubscriptionInput,
  CheckoutInput,
  PlanChangeInput,
} from './billing.type';

const CHECKOUT_POLL_MS = 2000;
const CHECKOUT_MAX_POLLS = 30;

// --- QUERY KEYS ---
export const billingKeys = {
  all: ['billing'] as const,
  pricing: () => [...billingKeys.all, 'pricing'] as const,
  comparison: () => [...billingKeys.all, 'comparison'] as const,
  overview: () => [...billingKeys.all, 'overview'] as const,
  invoices: () => [...billingKeys.all, 'invoices'] as const,
  usage: () => [...billingKeys.all, 'usage'] as const,
  invoice: (invoiceId: string) =>
    [...billingKeys.invoices(), invoiceId] as const,
  quote: (priceCode: string, quantity = 1) =>
    [...billingKeys.all, 'quote', priceCode, quantity] as const,
  checkout: (sessionId: string) =>
    [...billingKeys.all, 'checkout', sessionId] as const,
  planChangePreview: (priceCode: string) =>
    [...billingKeys.all, 'planChangePreview', priceCode] as const,
  addOnPreviews: () => [...billingKeys.all, 'addOnPreview'] as const,
  addOnPreview: (priceCode: string, quantity: number) =>
    [...billingKeys.addOnPreviews(), priceCode, quantity] as const,
};

/** Only the tenant admin can buy, change or cancel. Everyone else just sees the plan. */
export function useCanManageBilling() {
  const ability = useAbility();
  const { data: session } = useSession();
  return ability.can(
    AbilityAction.Manage,
    new BillingAuthZEntity({ tenantId: session?.user?.tenantId }),
  );
}

function useInvalidatePlan() {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: billingKeys.overview() }),
        queryClient.invalidateQueries({ queryKey: billingKeys.invoices() }),
        queryClient.invalidateQueries({ queryKey: billingKeys.usage() }),
        queryClient.invalidateQueries({
          queryKey: [...billingKeys.all, 'quote'],
        }),
      ]),
    [queryClient],
  );
}

/** How much of each plan limit the tenant is using. */
export function useUsage({ enabled = true }: { enabled?: boolean } = {}) {
  const query = useQuery({
    queryKey: billingKeys.usage(),
    enabled,
    queryFn: async () => {
      const response = await getUsage();
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
  });

  return {
    usage: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  };
}

export function usePricing() {
  const query = useQuery({
    queryKey: billingKeys.pricing(),
    queryFn: async () => {
      const response = await getPricing();
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
  });

  return {
    pricing: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useFeatureComparison() {
  const query = useQuery({
    queryKey: billingKeys.comparison(),
    queryFn: async () => {
      const response = await getFeatureComparison();
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
  });

  return {
    comparison: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useBillingOverview(isEnabled = true) {
  const query = useQuery({
    queryKey: billingKeys.overview(),
    enabled: isEnabled,
    queryFn: async () => {
      const response = await getBillingOverview();
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
  });

  return {
    subscription: query.data?.subscription ?? null,
    nextPayment: query.data?.nextPayment ?? null,
    entitlements: query.data?.entitlements,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useInvoices(isEnabled = true) {
  const query = useQuery({
    queryKey: billingKeys.invoices(),
    enabled: isEnabled,
    queryFn: async () => {
      const response = await getInvoices();
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
  });

  return {
    invoices: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useInvoice(invoiceId?: string | null) {
  const query = useQuery({
    queryKey: billingKeys.invoice(invoiceId ?? ''),
    enabled: !!invoiceId,
    queryFn: async () => {
      const response = await getInvoice(invoiceId!);
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
  });

  return {
    invoice: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  };
}

export function useCheckoutQuote(
  priceCode?: BILLING_PRICE_CODE | null,
  quantity = 1,
) {
  const query = useQuery({
    queryKey: billingKeys.quote(priceCode ?? '', quantity),
    enabled: !!priceCode,
    // keep the old total while a new quantity loads
    placeholderData: (previous) =>
      previous?.priceCode === priceCode ? previous : undefined,
    queryFn: async () => {
      const response = await getCheckoutQuote(priceCode!, quantity);
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
  });

  return {
    quote: query.data,
    isLoading: query.isLoading,
    isPlaceholderData: query.isPlaceholderData,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

const LIVE_STATUSES = [
  SUBSCRIPTION_STATUS.INCOMPLETE,
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.PAST_DUE,
];

// an older, ended plan can come back before the new one is recorded
const isCheckoutSettled = (checkout?: CheckoutStatusDto) =>
  !!checkout &&
  (checkout.status === CHECKOUT_STATUS.EXPIRED ||
    !!checkout.passEndsAt ||
    // a pack is completed once paid, or while Bacs is still clearing
    (isAssessmentPack(checkout.priceCode) &&
      checkout.status === CHECKOUT_STATUS.COMPLETED) ||
    (!!checkout.subscription &&
      LIVE_STATUSES.includes(checkout.subscription.status)));

const hasPolledOut = (
  state?: QueryState<CheckoutStatusDto, Error>,
): boolean =>
  !!state &&
  state.dataUpdateCount + state.errorUpdateCount >= CHECKOUT_MAX_POLLS;

/** Polls after Stripe sends the employer back, until the webhook has recorded the plan. */
export function useCheckoutStatus(sessionId?: string | null) {
  const queryClient = useQueryClient();
  const invalidatePlan = useInvalidatePlan();
  const queryKey = billingKeys.checkout(sessionId ?? '');

  const query = useQuery({
    queryKey,
    enabled: !!sessionId,
    queryFn: async () => {
      const response = await getCheckoutStatus(sessionId!);
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
    refetchInterval: ({ state }) =>
      isCheckoutSettled(state.data) || hasPolledOut(state)
        ? false
        : CHECKOUT_POLL_MS,
  });

  const isSettled = isCheckoutSettled(query.data);
  // every poll re-renders, so the cached counts are current here
  const isTimedOut =
    !isSettled &&
    hasPolledOut(
      queryClient.getQueryState<CheckoutStatusDto, Error>(queryKey),
    );

  useEffect(() => {
    if (isSettled) invalidatePlan();
  }, [isSettled, invalidatePlan]);

  return {
    checkout: query.data,
    isSettled,
    isTimedOut,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  };
}

/** The amount moves with time, so it's never served from cache. */
export function usePlanChangePreview(priceCode?: BILLING_PRICE_CODE | null) {
  const query = useQuery({
    queryKey: billingKeys.planChangePreview(priceCode ?? ''),
    enabled: !!priceCode,
    gcTime: 0,
    refetchOnWindowFocus: false,
    // stays well inside the backend's 10 minute window
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: true,
    queryFn: async () => {
      const response = await previewPlanChange(priceCode!);
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
  });

  return {
    preview: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useStartCheckout() {
  const invalidatePlan = useInvalidatePlan();
  const [isRedirecting, setIsRedirecting] = useState(false);
  const mutation = useMutation({
    mutationFn: (input: CheckoutInput) => startCheckout(input),
  });

  const startCheckoutAsync = async ({
    input,
    onSuccessCallback,
  }: {
    input: CheckoutInput;
    onSuccessCallback?: (data: CheckoutResultDto) => void;
  }) => {
    try {
      const response = await mutation.mutateAsync(input);
      if (!response.success) {
        toast.error(response.message);
        return;
      }
      if (response.data.url) {
        setIsRedirecting(true);
        window.location.assign(response.data.url);
        return;
      }
      await invalidatePlan();
      toast.success('Invoice sent. You can find it under Invoices.');
      onSuccessCallback?.(response.data);
    } catch (error: any) {
      toast.error(error.message || 'Failed to start checkout');
    }
  };

  return {
    startCheckout: startCheckoutAsync,
    isPending: mutation.isPending || isRedirecting,
  };
}

const planChangeMessage = ({ kind, status, subscription }: PlanChangeResultDto) => {
  if (status === 'awaiting_payment') {
    return 'Pay the upgrade invoice to finish changing your plan.';
  }
  if (kind === PLAN_CHANGE_KIND.DOWNGRADE && subscription.pendingChange) {
    return `Your plan changes to ${subscription.pendingChange.name} on ${formatDate(subscription.pendingChange.effectiveAt)}.`;
  }
  return `You're now on ${subscription.name}.`;
};

export function useChangePlan() {
  const invalidatePlan = useInvalidatePlan();
  const mutation = useMutation({
    mutationFn: (input: PlanChangeInput) => changePlan(input),
  });

  const changePlanAsync = async ({
    input,
    onSuccessCallback,
  }: {
    input: PlanChangeInput;
    onSuccessCallback?: (data: PlanChangeResultDto) => void;
  }) => {
    try {
      const response = await mutation.mutateAsync(input);
      if (!response.success) {
        toast.error(response.message);
        return;
      }
      await invalidatePlan();
      toast.success(planChangeMessage(response.data));
      onSuccessCallback?.(response.data);
    } catch (error: any) {
      toast.error(error.message || 'Failed to change your plan');
    }
  };

  return { changePlan: changePlanAsync, isPending: mutation.isPending };
}

/** Today's part-year charge for add-ons. It moves with time, so it's never served from cache. */
export function useAddOnPreview(
  priceCode: BILLING_PRICE_CODE,
  quantity: number,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const query = useQuery({
    queryKey: billingKeys.addOnPreview(priceCode, quantity),
    enabled,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    // stays well inside the backend's 10 minute window
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: true,
    // keep the old total while a new quantity loads
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const response = await previewAddOn(priceCode, quantity);
      if (!response.success) throw new Error(response.message);
      return response.data;
    },
  });

  return {
    preview: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
  };
}

export function useBuyAddOn() {
  const queryClient = useQueryClient();
  const invalidatePlan = useInvalidatePlan();
  const mutation = useMutation({
    mutationFn: (input: AddOnPurchaseInput) => buyAddOn(input),
  });

  const buyAddOnAsync = async ({
    input,
    onSuccessCallback,
  }: {
    input: AddOnPurchaseInput;
    onSuccessCallback?: (data: AddOnPurchaseResultDto) => void;
  }) => {
    try {
      const response = await mutation.mutateAsync(input);
      if (!response.success) {
        toast.error(response.message);
        // the price may be out of date, so show a new one
        await queryClient.invalidateQueries({
          queryKey: billingKeys.addOnPreviews(),
        });
        return;
      }
      await invalidatePlan();
      if (response.data.status === 'applied') {
        toast.success('Added to your plan.');
      }
      onSuccessCallback?.(response.data);
    } catch (error: any) {
      toast.error(error.message || 'Failed to buy this add-on');
    }
  };

  return { buyAddOn: buyAddOnAsync, isPending: mutation.isPending };
}

/** Sets how many of an add-on renew with the plan, so it both removes and undoes. */
export function useSetAddOnRenewal() {
  const invalidatePlan = useInvalidatePlan();
  const mutation = useMutation({
    mutationFn: (input: AddOnRenewalInput) => setAddOnRenewal(input),
  });

  const setAddOnRenewalAsync = async ({
    input,
    onSuccessCallback,
  }: {
    input: AddOnRenewalInput;
    onSuccessCallback?: () => void;
  }) => {
    try {
      const response = await mutation.mutateAsync(input);
      if (!response.success) {
        toast.error(response.message);
        return;
      }
      await invalidatePlan();
      const { pendingAddOnRemoval } = response.data;
      toast.success(
        pendingAddOnRemoval
          ? `${addOnsLabel(pendingAddOnRemoval.addOns)} will end on ${formatDate(pendingAddOnRemoval.effectiveAt)}.`
          : 'All your add-ons will renew with your plan.',
      );
      onSuccessCallback?.();
    } catch (error: any) {
      toast.error(error.message || 'Failed to change your add-ons');
    }
  };

  return {
    setAddOnRenewal: setAddOnRenewalAsync,
    isPending: mutation.isPending,
  };
}

export function useCancelPendingChange() {
  const invalidatePlan = useInvalidatePlan();
  const mutation = useMutation({
    mutationFn: () => cancelPendingChange(),
  });

  const cancelPendingChangeAsync = async (onSuccessCallback?: () => void) => {
    try {
      const response = await mutation.mutateAsync();
      if (!response.success) {
        toast.error(response.message);
        return;
      }
      await invalidatePlan();
      toast.success('Scheduled plan change cancelled.');
      onSuccessCallback?.();
    } catch (error: any) {
      toast.error(error.message || 'Failed to cancel the scheduled change');
    }
  };

  return {
    cancelPendingChange: cancelPendingChangeAsync,
    isPending: mutation.isPending,
  };
}

export function useCancelSubscription() {
  const invalidatePlan = useInvalidatePlan();
  const mutation = useMutation({
    mutationFn: (input: CancelSubscriptionInput) => cancelSubscription(input),
  });

  const cancelSubscriptionAsync = async ({
    input,
    onSuccessCallback,
  }: {
    input?: CancelSubscriptionInput;
    onSuccessCallback?: () => void;
  } = {}) => {
    try {
      const response = await mutation.mutateAsync(input ?? {});
      if (!response.success) {
        toast.error(response.message);
        return;
      }
      await invalidatePlan();
      const { endsAt } = response.data.subscription;
      toast.success(
        endsAt
          ? `Your plan will end on ${formatDate(endsAt)}.`
          : 'Your plan is set to cancel.',
      );
      onSuccessCallback?.();
    } catch (error: any) {
      toast.error(error.message || 'Failed to cancel your plan');
    }
  };

  return {
    cancelSubscription: cancelSubscriptionAsync,
    isPending: mutation.isPending,
  };
}

export function useKeepSubscription() {
  const invalidatePlan = useInvalidatePlan();
  const mutation = useMutation({
    mutationFn: () => keepSubscription(),
  });

  const keepSubscriptionAsync = async (onSuccessCallback?: () => void) => {
    try {
      const response = await mutation.mutateAsync();
      if (!response.success) {
        toast.error(response.message);
        return;
      }
      await invalidatePlan();
      const { addOns } = response.data;
      toast.success(
        addOns.length
          ? `Your plan will renew as normal, with ${addOnsLabel(addOns)}.`
          : 'Your plan will renew as normal.',
      );
      onSuccessCallback?.();
    } catch (error: any) {
      toast.error(error.message || 'Failed to keep your plan');
    }
  };

  return {
    keepSubscription: keepSubscriptionAsync,
    isPending: mutation.isPending,
  };
}

export function useBillingPortal() {
  const [isRedirecting, setIsRedirecting] = useState(false);
  const mutation = useMutation({
    mutationFn: () => createBillingPortalSession(),
  });

  const openBillingPortal = async () => {
    try {
      const response = await mutation.mutateAsync();
      if (!response.success) {
        toast.error(response.message);
        return;
      }
      setIsRedirecting(true);
      window.location.assign(response.data.url);
    } catch (error: any) {
      toast.error(error.message || 'Failed to open the billing portal');
    }
  };

  return {
    openBillingPortal,
    isPending: mutation.isPending || isRedirecting,
  };
}
