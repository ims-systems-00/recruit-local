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
}
