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
}

/** Also used as the Stripe price lookup_key. */
export enum BILLING_PRICE_CODE {
  ADVERT = 'RL-AD-30',
  BRONZE_ANNUAL = 'RL-BR-A',
  SILVER_ANNUAL = 'RL-SI-A',
  GOLD_ANNUAL = 'RL-GO-A',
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
  limits: PlanLimits;
  /** Keys of live features the tier includes. Coming-soon features never appear here. */
  features: string[];
}

export interface PlanFeatureCell {
  included: boolean;
  /** Display value such as "10" or "30 min/month". Null for a plain yes. */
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
  priceCode: BILLING_PRICE_CODE | null;
  interval: BILLING_INTERVAL | null;
  /** Pence, exclusive and inclusive of tax. Null for contact-sales plans. */
  price: PricingAmountDto | null;
  monthlyEquivalentNet: number | null;
  minimumTermMonths: number | null;
  mostPopular: boolean;
  contactSales: boolean;
  purchasable: boolean;
  keyFeatures: Array<PricingFeatureDto & PlanFeatureCell>;
}

export interface PricingSingleAdvertDto {
  priceCode: BILLING_PRICE_CODE;
  name: string;
  price: PricingAmountDto;
  status: FEATURE_STATUS;
  purchasable: boolean;
}

export interface PricingResponseDto {
  currency: string;
  tax: { displayName: string; percentage: number; pricesIncludeTax: false };
  singleAdvert: PricingSingleAdvertDto | null;
  plans: PricingPlanDto[];
}

export interface FeatureComparisonDto {
  tiers: Array<{ tier: PLAN_TIER; name: string }>;
  features: Array<PricingFeatureDto & { plans: Partial<Record<PLAN_TIER, PlanFeatureCell>> }>;
}
