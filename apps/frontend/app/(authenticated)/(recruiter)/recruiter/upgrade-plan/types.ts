export type BillingCycle = 'monthly' | 'yearly';

export type PlanId = 'single' | 'bronze' | 'silver' | 'gold';

export interface PlanOption {
  id: PlanId;
  name: string;
  subtitle: string;
  monthlyPrice: number;
  yearlyMonthlyPrice: number;
  priceUnit: string;
  yearlyPriceUnit?: string;
  annualBillingNote?: string;
  ctaLabel: string;
  isCurrent?: boolean;
  isPopular?: boolean;
  isOneTime?: boolean;
  hasContactSales?: boolean;
}

export type FeatureCellValue = boolean | string;

export interface FeatureComparisonRow {
  feature: string;
  single: FeatureCellValue;
  bronze: FeatureCellValue;
  silver: FeatureCellValue;
  gold: FeatureCellValue;
}

export type AddonCategory = 'monthly' | 'one-off';

export type AssessmentTier = '100' | '500';

export interface AddonItem {
  id: string;
  category: AddonCategory;
  name: string;
  description: string;
  price: number | null; // null indicates Quote
  priceLabel: string;
  isQuote?: boolean;
  hasTieredAssessments?: boolean;
}

export type PaymentMethodType = 'bank' | 'card';

export type CardBrand = 'visa' | 'paypal' | 'mastercard';

export interface CheckoutFormState {
  paymentMethod: PaymentMethodType;
  cardBrand: CardBrand;
  cardHolderName: string;
  cardNumber: string;
  expiryDate: string;
  cvv: string;
  bankAccountName: string;
  bankName: string;
  sortCode: string;
  accountNumber: string;
  bankReference: string;
  organizationName: string;
  email: string;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  servicePeriod?: string;
  qty: number;
  unitPrice: number;
  tax: number;
  total: number;
  isQuote?: boolean;
}

export interface InvoiceRecord {
  invoiceNo: string;
  transactionId: string;
  paymentStatus: 'Paid' | 'Upcoming';
  paymentVia: string;
  paymentDate: string;
  issuedDate: string;
  validFrom: string;
  validUntil: string;
  planName: string;
  billingCycle: BillingCycle;
  billedToName: string;
  billedToOrg: string;
  billedToEmail: string;
  items: InvoiceLineItem[];
  subtotal: number;
  vat: number;
  totalPaid: number;
}

export interface SubscriptionAddonSummary {
  id: string;
  name: string;
  description: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  status: 'Active';
}

export interface ActiveSubscription {
  planId: PlanId;
  planName: string;
  billingCycle: BillingCycle;
  autoRenewal: boolean;
  isCancelled?: boolean;
  cancellationReason?: string;
  renewedDate: string;
  nextRenewalDate: string;
  validUntilDate: string;
  renewalAmountExclVat: number;
  monthlyAddonsSubtotal: number;
  oneOffAddonsSubtotal: number;
  monthlyAddons: SubscriptionAddonSummary[];
  oneOffAddons: SubscriptionAddonSummary[];
  invoices: InvoiceRecord[];
}
