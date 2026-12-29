/** Internal tier key. Display names live in backend billing config so the client can rename tiers. */
export enum PLAN_TIER {
  PAYG = 'payg',
  BRONZE = 'bronze',
  SILVER = 'silver',
  GOLD = 'gold',
  ENTERPRISE = 'enterprise',
}

export enum BILLING_PRODUCT_CODE {
  ADVERT = 'RL-AD-30',
  BRONZE = 'RL-BR',
  SILVER = 'RL-SI',
  GOLD = 'RL-GO',
  ENTERPRISE = 'RL-ENT',
  AI_ASSESSMENTS = 'RL-AI',
  EXTRA_LIVE_SLOT = 'RL-SLOT',
}

/** Also used as the Stripe price lookup_key. */
export enum BILLING_PRICE_CODE {
  ADVERT = 'RL-AD-30',
  BRONZE_ANNUAL = 'RL-BR-A',
  SILVER_ANNUAL = 'RL-SI-A',
  GOLD_ANNUAL = 'RL-GO-A',
  AI_ASSESSMENTS_100 = 'RL-AI-100',
  AI_ASSESSMENTS_500 = 'RL-AI-500',
  EXTRA_LIVE_SLOT_ANNUAL = 'RL-SLOT-A',
}

export enum BILLING_INTERVAL {
  ONE_OFF = 'one_off',
  YEAR = 'year',
}

export enum CATALOGUE_PRICE_STATUS {
  DRAFT = 'draft',
  ACTIVE = 'active',
  RETIRED = 'retired',
}

/** INCOMPLETE = created in Stripe but the first payment hasn't cleared (e.g. Bacs). No access until ACTIVE. */
export enum SUBSCRIPTION_STATUS {
  INCOMPLETE = 'incomplete',
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELED = 'canceled',
  EXPIRED = 'expired',
}

export enum PAYMENT_TYPE {
  SUBSCRIPTION = 'subscription',
  ADVERT = 'advert',
  AI_ASSESSMENTS = 'ai_assessments',
}

export enum PAYMENT_STATUS {
  PENDING = 'pending',
  PAID = 'paid',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
}

export enum CHECKOUT_STATUS {
  OPEN = 'open',
  COMPLETED = 'completed',
  EXPIRED = 'expired',
}

export enum FEATURE_STATUS {
  LIVE = 'live',
  COMING_SOON = 'coming_soon',
}

/**
 * PAYG = no paid plan. GRACE = payment failed but still inside the grace period.
 * BLOCKED = grace period over, paid features off until the invoice is paid.
 */
export enum ENTITLEMENT_ACCESS {
  PAYG = 'payg',
  ACTIVE = 'active',
  GRACE = 'grace',
  BLOCKED = 'blocked',
}

/** null = custom, agreed per contract (Enterprise). */
export interface PlanLimits {
  liveJobs: number | null;
  users: number | null;
  locations: number | null;
  aiAssessmentsPerMonth: number | null;
  featuredCreditsPerMonth: number | null;
}

export interface Entitlements {
  /** Tier whose limits apply right now. */
  tier: PLAN_TIER;
  /** Tier the tenant pays for, even while blocked. Null on PAYG. */
  subscribedTier: PLAN_TIER | null;
  access: ENTITLEMENT_ACCESS;
  graceEndsAt: string | null;
  /** End of the Single pass while one is running and no plan is paid for; null otherwise. */
  singlePassEndsAt: string | null;
  /** Start of this month's allowances, on the plan's start day each month. Null without a paid plan. */
  usagePeriodStart: string | null;
  /** When this month's allowances reset. Null without a paid plan. */
  usagePeriodEnd: string | null;
  limits: PlanLimits;
  /** Keys of live features the tier includes. Coming-soon features never appear here. */
  features: string[];
}

export type PlanLimitKey = keyof PlanLimits;

/** limit null = no cap. */
export interface PlanLimitUsage {
  used: number;
  limit: number | null;
  /** Bought units left on top of the limit, e.g. AI assessment packs. Only on limits that can be topped up. */
  extraRemaining?: number;
  /** Bought units in the packs that still have some left. Sent with extraRemaining. */
  extraTotal?: number;
}

/** Only limits the backend counts and enforces appear here. */
export type PlanUsageDto = Partial<Record<PlanLimitKey, PlanLimitUsage>>;

export enum BILLING_ERROR_CODE {
  PLAN_LIMIT_REACHED = 'plan_limit_reached',
}

/** Sent as the error's data with PLAN_LIMIT_REACHED. */
export interface PlanLimitErrorData extends PlanLimitUsage {
  key: PlanLimitKey;
  tier: PLAN_TIER;
}

/** included + null = tick, not included + null = dash, otherwise show value (e.g. "10", "Paid"). */
export interface PlanFeatureCell {
  included: boolean;
  value: string | null;
}

export interface PricingFeatureDto {
  key: string;
  label: string;
  description: string | null;
  category: string | null;
  status: FEATURE_STATUS;
  /** False for coming-soon features: show greyed out, no buy or use action. */
  actionable: boolean;
}

export interface PricingAmountDto {
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
}

export interface PricingPlanDto {
  tier: PLAN_TIER;
  name: string;
  /** Short line under the name, such as "For small hiring teams.". */
  description: string | null;
  priceCode: BILLING_PRICE_CODE | null;
  interval: BILLING_INTERVAL | null;
  /** Pence, exclusive and inclusive of tax. Null for contact-sales plans. */
  price: PricingAmountDto | null;
  monthlyEquivalentNet: number | null;
  minimumTermMonths: number | null;
  mostPopular: boolean;
  /** Offer a "Contact sales" link. Independent of purchasable: Gold has both. */
  contactSales: boolean;
  purchasable: boolean;
  keyFeatures: Array<PricingFeatureDto & PlanFeatureCell>;
}

export interface PricingSingleAdvertDto {
  priceCode: BILLING_PRICE_CODE;
  name: string;
  description: string | null;
  price: PricingAmountDto;
  status: FEATURE_STATUS;
  purchasable: boolean;
}

/** A one-off pack of extra AI assessments, used once the monthly allowance runs out. */
export interface PricingAssessmentPackDto {
  priceCode: BILLING_PRICE_CODE;
  name: string;
  assessments: number;
  price: PricingAmountDto;
  purchasable: boolean;
}

export interface PricingResponseDto {
  currency: string;
  tax: { displayName: string; percentage: number; pricesIncludeTax: false };
  singleAdvert: PricingSingleAdvertDto | null;
  plans: PricingPlanDto[];
  /** Smallest first. Only packs in the catalogue appear. */
  assessmentPacks: PricingAssessmentPackDto[];
}

/** Shown before the employer is sent to Stripe. Amounts in pence, dates ISO. */
export interface CheckoutQuoteDto {
  tier: PLAN_TIER;
  name: string;
  priceCode: BILLING_PRICE_CODE;
  priceVersion: number;
  interval: BILLING_INTERVAL;
  currency: string;
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
  taxPercentage: number;
  /** True when Stripe Tax works out the final VAT from the billing address. */
  taxIsEstimate: boolean;
  startsAt: string;
  /** Null for a one-off Single pass, which never renews. */
  renewsAt: string | null;
  /** Where the Single pass will end once paid; null for plans. */
  passEndsAt: string | null;
  /** Packs of the price being bought; the amounts cover all of them. 1 for plans and the Single pass. */
  quantity: number;
  /** AI assessments the checkout adds; null unless it's an assessment pack. */
  assessments: number | null;
  minimumTermMonths: number;
  commitmentEndAt: string | null;
  terms: { version: string | null; url: string | null };
}

export type CheckoutMethod = 'checkout' | 'invoice';

export interface CheckoutResultDto {
  method: CheckoutMethod;
  /** Stripe-hosted page to redirect to. Null for invoice billing. */
  url: string | null;
  sessionId: string | null;
  subscriptionId: string | null;
}

export interface CheckoutStatusDto {
  status: CHECKOUT_STATUS;
  priceCode: BILLING_PRICE_CODE;
  /** Null until the webhook has recorded the subscription. */
  subscription: {
    status: SUBSCRIPTION_STATUS;
    tier: PLAN_TIER;
    currentPeriodEnd: string | null;
  } | null;
  /** For a Single checkout: where the pass runs to, once the payment is in. */
  passEndsAt: string | null;
  /** For a pack checkout: the AI assessments added, once the payment is in. */
  assessments: number | null;
}

/** An add-on billed yearly with the plan. */
export interface SubscriptionAddOnDto {
  priceCode: BILLING_PRICE_CODE;
  name: string;
  quantity: number;
}

/** The tenant's plan as the billing page shows it. Dates ISO. */
export interface SubscriptionDto {
  id: string;
  tier: PLAN_TIER;
  name: string;
  priceCode: BILLING_PRICE_CODE;
  priceVersion: number;
  interval: BILLING_INTERVAL;
  status: SUBSCRIPTION_STATUS;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  /** Null once the plan is set to cancel. */
  renewsAt: string | null;
  commitmentEndAt: string | null;
  cancelAtPeriodEnd: boolean;
  /** When a cancelled plan stops; never before commitmentEndAt. */
  endsAt: string | null;
  pastDueAt: string | null;
  graceEndsAt: string | null;
  pendingChange: {
    tier: PLAN_TIER;
    name: string;
    priceCode: BILLING_PRICE_CODE;
    effectiveAt: string;
  } | null;
  addOns: SubscriptionAddOnDto[];
  /** Add-ons that stop at renewal, and how many of each. */
  pendingAddOnRemoval: {
    effectiveAt: string;
    addOns: SubscriptionAddOnDto[];
  } | null;
}

export interface BillingOverviewDto {
  subscription: SubscriptionDto | null;
  /** The next renewal, with its add-ons and anything planned for it. Null when nothing renews. */
  nextPayment: PricingAmountDto | null;
  entitlements: Entitlements;
}

export interface InvoiceDto {
  id: string;
  number: string | null;
  status: string | null;
  createdAt: string;
  currency: string;
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
  amountPaid: number;
  hostedInvoiceUrl: string | null;
  pdfUrl: string | null;
}

/** Amounts in pence, excluding tax. */
export interface InvoiceLineDto {
  id: string;
  description: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  quantity: number;
  unitAmount: number | null;
  netAmount: number;
  taxAmount: number;
}

export interface InvoicePartyDto {
  name: string | null;
  email: string | null;
  /** Postal address, one line per entry. */
  address: string[];
}

/** One invoice with everything the invoice view shows. */
export interface InvoiceDetailDto extends InvoiceDto {
  paidAt: string | null;
  billedTo: InvoicePartyDto;
  issuer: InvoicePartyDto;
  /** Null until the invoice is paid. last4 is null for methods without one. */
  paymentMethod: {
    type: string;
    brand: string | null;
    last4: string | null;
  } | null;
  /** Stripe payment id, shown as the transaction reference. */
  paymentReference: string | null;
  lines: InvoiceLineDto[];
}

export interface PortalSessionDto {
  url: string;
}

export interface CancelSubscriptionResultDto {
  subscription: SubscriptionDto;
  /** True when cancelling also dropped a scheduled downgrade. */
  droppedPendingChange: boolean;
}

export enum PLAN_CHANGE_KIND {
  UPGRADE = 'upgrade',
  DOWNGRADE = 'downgrade',
}

/** Upgrades start a new 12-month year now; downgrades wait for renewal and charge nothing now. */
export interface PlanChangePreviewDto {
  kind: PLAN_CHANGE_KIND;
  from: { tier: PLAN_TIER; name: string };
  to: {
    tier: PLAN_TIER;
    name: string;
    priceCode: BILLING_PRICE_CODE;
    priceVersion: number;
  };
  effectiveAt: string;
  renewsAt: string;
  commitmentEndAt: string | null;
  /** Add-ons that carry over to the new plan. */
  addOns: SubscriptionAddOnDto[];
  /** Pence. Credit for the unused part of the current plan and its add-ons (upgrades only). */
  creditAmount: number;
  netAmount: number;
  taxAmount: number;
  amountDue: number;
  /** Send back with the change so a stale preview is refused. Null for downgrades. */
  prorationDate: number | null;
  terms: { version: string | null; url: string | null };
}

export interface PlanChangeResultDto {
  kind: PLAN_CHANGE_KIND;
  /** awaiting_payment: the upgrade applies once its invoice is paid. */
  status: 'applied' | 'awaiting_payment' | 'scheduled';
  subscription: SubscriptionDto;
}

/** What adding add-ons costs today. Amounts in pence. */
export interface AddOnPreviewDto {
  priceCode: BILLING_PRICE_CODE;
  name: string;
  quantity: number;
  /** How many they have now. Send back with the purchase so a stale one is refused. */
  currentQuantity: number;
  /** The limit once these are added. Null = no cap. */
  newLimit: number | null;
  /** Full yearly price of one, excluding tax. */
  unitAmount: number;
  /** Charged today for the rest of the plan's year, excluding tax. */
  netAmount: number;
  taxAmount: number;
  amountDue: number;
  renewsAt: string | null;
  /** Send back with the purchase so the charge matches this preview. */
  prorationDate: number;
  terms: { version: string | null; url: string | null };
}

export interface AddOnPurchaseResultDto {
  /** awaiting_payment: the add-ons start once their invoice is paid. */
  status: 'applied' | 'awaiting_payment';
  subscription: SubscriptionDto;
}

export interface FeatureComparisonDto {
  tiers: Array<{ tier: PLAN_TIER; name: string }>;
  features: Array<
    PricingFeatureDto & { plans: Partial<Record<PLAN_TIER, PlanFeatureCell>> }
  >;
}
