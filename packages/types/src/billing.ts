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
