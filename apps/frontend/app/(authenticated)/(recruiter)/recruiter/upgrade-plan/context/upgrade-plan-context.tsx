'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useSession } from 'next-auth/react';
import {
  ALL_ADDONS,
  MONTHLY_ADDONS,
  ONE_OFF_ADDONS,
  PLAN_OPTIONS,
  VAT_RATE,
} from '../data';
import {
  ActiveSubscription,
  AddonItem,
  AssessmentTier,
  BillingCycle,
  CheckoutFormState,
  InvoiceLineItem,
  InvoiceRecord,
  PlanId,
  PlanOption,
  SubscriptionAddonSummary,
} from '../types';

export interface SelectedAddonEntry {
  addon: AddonItem;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

interface UpgradePlanState {
  billingCycle: BillingCycle;
  selectedPlanId: PlanId;
  addonQuantities: Record<string, number>;
  assessmentTier: AssessmentTier;
  checkoutForm: CheckoutFormState;
  invoiceRecord: InvoiceRecord | null;
  activeSubscription: ActiveSubscription | null;
}

const DEFAULT_CHECKOUT_FORM: CheckoutFormState = {
  paymentMethod: 'card',
  cardBrand: 'visa',
  cardHolderName: '',
  cardNumber: '',
  expiryDate: '',
  cvv: '',
  bankAccountName: '',
  bankName: '',
  sortCode: '',
  accountNumber: '',
  bankReference: '',
  organizationName: '',
  email: '',
};

const DEFAULT_STATE: UpgradePlanState = {
  billingCycle: 'monthly',
  selectedPlanId: 'silver',
  addonQuantities: {},
  assessmentTier: '100',
  checkoutForm: DEFAULT_CHECKOUT_FORM,
  invoiceRecord: null,
  activeSubscription: null,
};

interface UpgradePlanContextValue {
  billingCycle: BillingCycle;
  setBillingCycle: (cycle: BillingCycle) => void;
  selectedPlanId: PlanId;
  setSelectedPlanId: (planId: PlanId) => void;
  selectedPlan: PlanOption;
  addonQuantities: Record<string, number>;
  setAddonQuantity: (addonId: string, qty: number) => void;
  incrementAddon: (addonId: string) => void;
  decrementAddon: (addonId: string) => void;
  clearAddons: () => void;
  assessmentTier: AssessmentTier;
  setAssessmentTier: (tier: AssessmentTier) => void;
  getAddonUnitPrice: (addon: AddonItem) => number;
  selectedMonthlyAddons: SelectedAddonEntry[];
  selectedOneOffAddons: SelectedAddonEntry[];
  planPayableToday: number;
  planRecurringMonthly: number;
  monthlyAddonsSubtotal: number;
  oneOffAddonsSubtotal: number;
  subtotalBeforeVat: number;
  vatAmount: number;
  totalPayableToday: number;
  subsequentRecurringPayment: number;
  checkoutForm: CheckoutFormState;
  updateCheckoutForm: (patch: Partial<CheckoutFormState>) => void;
  invoiceRecord: InvoiceRecord | null;
  activeSubscription: ActiveSubscription | null;
  setAutoRenewal: (enabled: boolean) => void;
  cancelSubscription: (reason?: string) => void;
  reactivateSubscription: () => void;
  payUpcomingInvoice: (invoiceNo: string) => void;
  completePurchase: () => InvoiceRecord;
}

const UpgradePlanContext = createContext<UpgradePlanContextValue | null>(null);

function formatDisplayDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatDayShortMonth(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatCurrency(amount: number): string {
  return Number.isInteger(amount) ? `£${amount}` : `£${amount.toFixed(2)}`;
}

export function formatCurrencyFixed(amount: number): string {
  return `£${amount.toFixed(2)}`;
}

function buildHistoricalInvoices(
  baseInvoice: InvoiceRecord,
  planName: string,
  recurringSubtotal: number,
  recurringTotal: number,
): InvoiceRecord[] {
  const historicalDates = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  return historicalDates.map((monthsAgo) => {
    const d = new Date();
    d.setMonth(d.getMonth() - monthsAgo);
    const prev = new Date(d);
    prev.setMonth(prev.getMonth() + 1);
    const shortD = formatShortDate(d);
    const shortPrev = formatShortDate(prev);
    const tax = Number((recurringSubtotal * VAT_RATE).toFixed(2));
    return {
      ...baseInvoice,
      invoiceNo: `${131550 - monthsAgo}ZDF`,
      transactionId: `TXN-${83920180 - monthsAgo}`,
      paymentStatus: 'Paid',
      paymentDate: shortD,
      issuedDate: shortD,
      validFrom: formatDisplayDate(d),
      validUntil: formatDisplayDate(prev),
      planName,
      items: [
        {
          id: `${planName.toLowerCase()}-${monthsAgo}`,
          description: `${planName} Package Subscription`,
          servicePeriod: `Service Period : ${shortD} - ${shortPrev}`,
          qty: 1,
          unitPrice: recurringSubtotal,
          tax,
          total: recurringTotal,
        },
      ],
      subtotal: recurringSubtotal,
      vat: tax,
      totalPaid: recurringTotal,
    };
  });
}

export function UpgradePlanProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  const [state, setState] = useState<UpgradePlanState>(DEFAULT_STATE);

  // Prefill user name/email/org if empty when session loads
  useEffect(() => {
    if (!session?.user) return;
    const fullName = [session.user.firstName, session.user.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();
    const userEmail = session.user.email || '';

    setState((prev) => {
      const needsUpdate =
        (!prev.checkoutForm.email && userEmail) ||
        (!prev.checkoutForm.cardHolderName && fullName) ||
        (!prev.checkoutForm.organizationName && fullName);

      if (!needsUpdate) return prev;

      return {
        ...prev,
        checkoutForm: {
          ...prev.checkoutForm,
          email: prev.checkoutForm.email || userEmail,
          cardHolderName: prev.checkoutForm.cardHolderName || fullName,
          bankAccountName: prev.checkoutForm.bankAccountName || fullName,
          organizationName:
            prev.checkoutForm.organizationName ||
            (fullName ? `${fullName} Organisation` : 'Recruit Local Partner'),
        },
      };
    });
  }, [session]);

  const setBillingCycle = useCallback((billingCycle: BillingCycle) => {
    setState((prev) => ({ ...prev, billingCycle }));
  }, []);

  const setSelectedPlanId = useCallback((selectedPlanId: PlanId) => {
    setState((prev) => ({ ...prev, selectedPlanId }));
  }, []);

  const setAddonQuantity = useCallback((addonId: string, qty: number) => {
    const safeQty = Math.max(0, Math.min(99, qty));
    setState((prev) => {
      const nextQuantities = { ...prev.addonQuantities };
      if (safeQty === 0) {
        delete nextQuantities[addonId];
      } else {
        nextQuantities[addonId] = safeQty;
      }
      return { ...prev, addonQuantities: nextQuantities };
    });
  }, []);

  const incrementAddon = useCallback((addonId: string) => {
    setState((prev) => ({
      ...prev,
      addonQuantities: {
        ...prev.addonQuantities,
        [addonId]: Math.min(99, (prev.addonQuantities[addonId] || 0) + 1),
      },
    }));
  }, []);

  const decrementAddon = useCallback((addonId: string) => {
    setState((prev) => {
      const current = prev.addonQuantities[addonId] || 0;
      const next = Math.max(0, current - 1);
      const nextQuantities = { ...prev.addonQuantities };
      if (next === 0) {
        delete nextQuantities[addonId];
      } else {
        nextQuantities[addonId] = next;
      }
      return { ...prev, addonQuantities: nextQuantities };
    });
  }, []);

  const clearAddons = useCallback(() => {
    setState((prev) => ({ ...prev, addonQuantities: {} }));
  }, []);

  const setAssessmentTier = useCallback((assessmentTier: AssessmentTier) => {
    setState((prev) => ({ ...prev, assessmentTier }));
  }, []);

  const updateCheckoutForm = useCallback(
    (patch: Partial<CheckoutFormState>) => {
      setState((prev) => ({
        ...prev,
        checkoutForm: { ...prev.checkoutForm, ...patch },
      }));
    },
    [],
  );

  const selectedPlan = useMemo(
    () =>
      PLAN_OPTIONS.find((p) => p.id === state.selectedPlanId) ||
      PLAN_OPTIONS[2],
    [state.selectedPlanId],
  );

  const getAddonUnitPrice = useCallback(
    (addon: AddonItem): number => {
      if (addon.isQuote || addon.price === null) return 0;
      if (addon.hasTieredAssessments) {
        return state.assessmentTier === '500' ? 99 : 25;
      }
      return addon.price;
    },
    [state.assessmentTier],
  );

  const selectedMonthlyAddons = useMemo<SelectedAddonEntry[]>(() => {
    return MONTHLY_ADDONS.filter(
      (addon) => (state.addonQuantities[addon.id] || 0) > 0,
    ).map((addon) => {
      const qty = state.addonQuantities[addon.id] || 0;
      const unitPrice = getAddonUnitPrice(addon);
      return {
        addon,
        qty,
        unitPrice,
        lineTotal: unitPrice * qty,
      };
    });
  }, [state.addonQuantities, getAddonUnitPrice]);

  const selectedOneOffAddons = useMemo<SelectedAddonEntry[]>(() => {
    return ONE_OFF_ADDONS.filter(
      (addon) => (state.addonQuantities[addon.id] || 0) > 0,
    ).map((addon) => {
      const qty = state.addonQuantities[addon.id] || 0;
      const unitPrice = getAddonUnitPrice(addon);
      return {
        addon,
        qty,
        unitPrice,
        lineTotal: unitPrice * qty,
      };
    });
  }, [state.addonQuantities, getAddonUnitPrice]);

  const planRecurringMonthly = useMemo(() => {
    if (selectedPlan.isOneTime) return 0;
    return state.billingCycle === 'yearly'
      ? selectedPlan.yearlyMonthlyPrice
      : selectedPlan.monthlyPrice;
  }, [selectedPlan, state.billingCycle]);

  const planPayableToday = useMemo(() => {
    if (selectedPlan.isOneTime) return selectedPlan.monthlyPrice;
    return state.billingCycle === 'yearly'
      ? selectedPlan.yearlyMonthlyPrice * 12
      : selectedPlan.monthlyPrice;
  }, [selectedPlan, state.billingCycle]);

  const monthlyAddonsSubtotal = useMemo(
    () => selectedMonthlyAddons.reduce((sum, item) => sum + item.lineTotal, 0),
    [selectedMonthlyAddons],
  );

  const oneOffAddonsSubtotal = useMemo(
    () => selectedOneOffAddons.reduce((sum, item) => sum + item.lineTotal, 0),
    [selectedOneOffAddons],
  );

  const subtotalBeforeVat =
    planPayableToday + monthlyAddonsSubtotal + oneOffAddonsSubtotal;
  const vatAmount = Number((subtotalBeforeVat * VAT_RATE).toFixed(2));
  const totalPayableToday = Number((subtotalBeforeVat + vatAmount).toFixed(2));

  const subsequentRecurringPayment = useMemo(() => {
    if (selectedPlan.isOneTime && monthlyAddonsSubtotal === 0) return 0;
    const base =
      (state.billingCycle === 'yearly' && !selectedPlan.isOneTime
        ? selectedPlan.yearlyMonthlyPrice * 12
        : planRecurringMonthly) +
      (state.billingCycle === 'yearly'
        ? monthlyAddonsSubtotal * 12
        : monthlyAddonsSubtotal);
    return Number((base * (1 + VAT_RATE)).toFixed(2));
  }, [
    selectedPlan,
    state.billingCycle,
    planRecurringMonthly,
    monthlyAddonsSubtotal,
  ]);

  const setAutoRenewal = useCallback((enabled: boolean) => {
    setState((prev) => {
      if (!prev.activeSubscription) return prev;
      return {
        ...prev,
        activeSubscription: {
          ...prev.activeSubscription,
          autoRenewal: enabled,
        },
      };
    });
  }, []);

  const cancelSubscription = useCallback((reason?: string) => {
    setState((prev) => {
      if (!prev.activeSubscription) return prev;
      return {
        ...prev,
        activeSubscription: {
          ...prev.activeSubscription,
          autoRenewal: false,
          isCancelled: true,
          cancellationReason: reason,
        },
      };
    });
  }, []);

  const reactivateSubscription = useCallback(() => {
    setState((prev) => {
      if (!prev.activeSubscription) return prev;
      return {
        ...prev,
        activeSubscription: {
          ...prev.activeSubscription,
          autoRenewal: true,
          isCancelled: false,
          cancellationReason: undefined,
        },
      };
    });
  }, []);

  const payUpcomingInvoice = useCallback((invoiceNo: string) => {
    setState((prev) => {
      if (!prev.activeSubscription) return prev;
      const todayShort = formatShortDate(new Date());
      return {
        ...prev,
        activeSubscription: {
          ...prev.activeSubscription,
          invoices: prev.activeSubscription.invoices.map((inv) =>
            inv.invoiceNo === invoiceNo
              ? {
                  ...inv,
                  paymentStatus: 'Paid',
                  paymentDate: todayShort,
                }
              : inv,
          ),
        },
      };
    });
  }, []);

  const completePurchase = useCallback((): InvoiceRecord => {
    const now = new Date();
    const validUntil = new Date(now);
    if (state.billingCycle === 'yearly' && !selectedPlan.isOneTime) {
      validUntil.setFullYear(validUntil.getFullYear() + 1);
    } else {
      validUntil.setMonth(validUntil.getMonth() + 1);
    }

    const startShort = formatShortDate(now);
    const endShort = formatShortDate(validUntil);

    const items: InvoiceLineItem[] = [
      {
        id: selectedPlan.id,
        description: `${selectedPlan.name} Package Subscription`,
        servicePeriod: `Service Period : ${startShort} - ${endShort}`,
        qty: 1,
        unitPrice: planPayableToday,
        tax: Number((planPayableToday * VAT_RATE).toFixed(2)),
        total: Number((planPayableToday * (1 + VAT_RATE)).toFixed(2)),
      },
      ...ALL_ADDONS.filter(
        (addon) => (state.addonQuantities[addon.id] || 0) > 0,
      ).map((addon) => {
        const qty = state.addonQuantities[addon.id] || 0;
        const unitPrice = getAddonUnitPrice(addon);
        const lineSubtotal = unitPrice * qty;
        const tax = Number((lineSubtotal * VAT_RATE).toFixed(2));
        const tierLabel = addon.hasTieredAssessments
          ? ` (${state.assessmentTier} Pack)`
          : '';
        return {
          id: addon.id,
          description: `${addon.name}${tierLabel}`,
          servicePeriod:
            addon.category === 'monthly'
              ? `Monthly Add-on : ${startShort} - ${endShort}`
              : 'One-off Add-on',
          qty,
          unitPrice,
          tax,
          total: Number((lineSubtotal + tax).toFixed(2)),
          isQuote: addon.isQuote,
        };
      }),
    ];

    const digitsOnly = state.checkoutForm.cardNumber.replace(/\D/g, '');
    const last4 = digitsOnly.slice(-4) || '1234';
    const brandName =
      state.checkoutForm.cardBrand === 'mastercard'
        ? 'Mastercard'
        : state.checkoutForm.cardBrand === 'paypal'
          ? 'PayPal'
          : 'Visa';

    const paymentVia =
      state.checkoutForm.paymentMethod === 'bank'
        ? `Bank Transfer${state.checkoutForm.accountNumber ? ` •••• ${state.checkoutForm.accountNumber.slice(-4)}` : ''}`
        : `${brandName} •••• ${last4}`;

    const randomSuffix = Math.random()
      .toString(36)
      .substring(2, 5)
      .toUpperCase();
    const invoiceNo = `${Math.floor(100000 + Math.random() * 900000)}${randomSuffix}`;
    const txnNo = String(Math.floor(10000000 + Math.random() * 90000000));

    const record: InvoiceRecord = {
      invoiceNo,
      transactionId: `TXN-${txnNo}`,
      paymentStatus: 'Paid',
      paymentVia,
      paymentDate: startShort,
      issuedDate: startShort,
      validFrom: formatDisplayDate(now),
      validUntil: formatDisplayDate(validUntil),
      planName: selectedPlan.name,
      billingCycle: state.billingCycle,
      billedToName:
        state.checkoutForm.cardHolderName ||
        state.checkoutForm.bankAccountName ||
        'Recruiter Account',
      billedToOrg: state.checkoutForm.organizationName || 'Organization',
      billedToEmail: state.checkoutForm.email || 'recruiter@example.com',
      items,
      subtotal: subtotalBeforeVat,
      vat: vatAmount,
      totalPaid: totalPayableToday,
    };

    const nextCycleEnd = new Date(validUntil);
    if (state.billingCycle === 'yearly' && !selectedPlan.isOneTime) {
      nextCycleEnd.setFullYear(nextCycleEnd.getFullYear() + 1);
    } else {
      nextCycleEnd.setMonth(nextCycleEnd.getMonth() + 1);
    }

    const renewalSubtotal = planPayableToday + monthlyAddonsSubtotal;
    const renewalTax = Number((renewalSubtotal * VAT_RATE).toFixed(2));
    const renewalTotal = Number((renewalSubtotal + renewalTax).toFixed(2));

    const upcomingInvoice: InvoiceRecord = {
      ...record,
      invoiceNo: `${Math.floor(100000 + Math.random() * 900000)}UPG`,
      transactionId: `TXN-${Number(txnNo) + 1}`,
      paymentStatus: 'Upcoming',
      paymentDate: endShort,
      issuedDate: endShort,
      validFrom: formatDisplayDate(validUntil),
      validUntil: formatDisplayDate(nextCycleEnd),
      items: [
        {
          id: `${selectedPlan.id}-upcoming`,
          description: `${selectedPlan.name} Package Subscription`,
          servicePeriod: `Service Period : ${endShort} - ${formatShortDate(nextCycleEnd)}`,
          qty: 1,
          unitPrice: planPayableToday,
          tax: Number((planPayableToday * VAT_RATE).toFixed(2)),
          total: Number((planPayableToday * (1 + VAT_RATE)).toFixed(2)),
        },
        ...selectedMonthlyAddons.map((entry) => ({
          id: `${entry.addon.id}-upcoming`,
          description: entry.addon.name,
          servicePeriod: `Monthly Add-on : ${endShort} - ${formatShortDate(nextCycleEnd)}`,
          qty: entry.qty,
          unitPrice: entry.unitPrice,
          tax: Number((entry.lineTotal * VAT_RATE).toFixed(2)),
          total: Number((entry.lineTotal * (1 + VAT_RATE)).toFixed(2)),
          isQuote: entry.addon.isQuote,
        })),
      ],
      subtotal: renewalSubtotal,
      vat: renewalTax,
      totalPaid: renewalTotal,
    };

    const toAddonSummary = (
      entries: SelectedAddonEntry[],
    ): SubscriptionAddonSummary[] =>
      entries.map((e) => ({
        id: e.addon.id,
        name: e.addon.name,
        description: e.addon.description,
        qty: e.qty,
        unitPrice: e.unitPrice,
        lineTotal: e.lineTotal,
        status: 'Active',
      }));

    const historicalInvoices = buildHistoricalInvoices(
      record,
      selectedPlan.name,
      renewalSubtotal,
      renewalTotal,
    );

    const subscription: ActiveSubscription = {
      planId: selectedPlan.id,
      planName: selectedPlan.name,
      billingCycle: state.billingCycle,
      autoRenewal: true,
      isCancelled: false,
      renewedDate: formatDayShortMonth(now),
      nextRenewalDate: formatDayShortMonth(validUntil),
      validUntilDate: formatDisplayDate(validUntil),
      renewalAmountExclVat: renewalSubtotal,
      monthlyAddonsSubtotal,
      oneOffAddonsSubtotal,
      monthlyAddons: toAddonSummary(selectedMonthlyAddons),
      oneOffAddons: toAddonSummary(selectedOneOffAddons),
      invoices: [upcomingInvoice, record, ...historicalInvoices],
    };

    setState((prev) => ({
      ...prev,
      invoiceRecord: record,
      activeSubscription: subscription,
    }));

    return record;
  }, [
    state.billingCycle,
    state.addonQuantities,
    state.assessmentTier,
    state.checkoutForm,
    selectedPlan,
    planPayableToday,
    getAddonUnitPrice,
    subtotalBeforeVat,
    vatAmount,
    totalPayableToday,
    monthlyAddonsSubtotal,
    oneOffAddonsSubtotal,
    selectedMonthlyAddons,
    selectedOneOffAddons,
  ]);

  const value = useMemo<UpgradePlanContextValue>(
    () => ({
      billingCycle: state.billingCycle,
      setBillingCycle,
      selectedPlanId: state.selectedPlanId,
      setSelectedPlanId,
      selectedPlan,
      addonQuantities: state.addonQuantities,
      setAddonQuantity,
      incrementAddon,
      decrementAddon,
      clearAddons,
      assessmentTier: state.assessmentTier,
      setAssessmentTier,
      getAddonUnitPrice,
      selectedMonthlyAddons,
      selectedOneOffAddons,
      planPayableToday,
      planRecurringMonthly,
      monthlyAddonsSubtotal,
      oneOffAddonsSubtotal,
      subtotalBeforeVat,
      vatAmount,
      totalPayableToday,
      subsequentRecurringPayment,
      checkoutForm: state.checkoutForm,
      updateCheckoutForm,
      invoiceRecord: state.invoiceRecord,
      activeSubscription: state.activeSubscription,
      setAutoRenewal,
      cancelSubscription,
      reactivateSubscription,
      payUpcomingInvoice,
      completePurchase,
    }),
    [
      state,
      setBillingCycle,
      setSelectedPlanId,
      selectedPlan,
      setAddonQuantity,
      incrementAddon,
      decrementAddon,
      clearAddons,
      setAssessmentTier,
      getAddonUnitPrice,
      selectedMonthlyAddons,
      selectedOneOffAddons,
      planPayableToday,
      planRecurringMonthly,
      monthlyAddonsSubtotal,
      oneOffAddonsSubtotal,
      subtotalBeforeVat,
      vatAmount,
      totalPayableToday,
      subsequentRecurringPayment,
      updateCheckoutForm,
      setAutoRenewal,
      cancelSubscription,
      reactivateSubscription,
      payUpcomingInvoice,
      completePurchase,
    ],
  );

  return (
    <UpgradePlanContext.Provider value={value}>
      {children}
    </UpgradePlanContext.Provider>
  );
}

export function useUpgradePlan() {
  const ctx = useContext(UpgradePlanContext);
  if (!ctx) {
    throw new Error('useUpgradePlan must be used within UpgradePlanProvider');
  }
  return ctx;
}
