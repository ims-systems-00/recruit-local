import { BILLING_PRICE_CODE, PLAN_TIER, PlanLimitKey, PlanLimits, SUBSCRIPTION_STATUS } from "@rl/types";

/** Statuses that block a second checkout: the tenant has, or is about to have, a plan. */
export const LIVE_SUBSCRIPTION_STATUSES = [
  SUBSCRIPTION_STATUS.INCOMPLETE,
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.PAST_DUE,
];

export const BILLING_CURRENCY = "gbp";

/** Display names only. Internal keys never change, so renaming a tier is a one-line edit here. */
export const TIER_DISPLAY_NAMES: Record<PLAN_TIER, string> = {
  [PLAN_TIER.PAYG]: "Single",
  [PLAN_TIER.BRONZE]: "Bronze",
  [PLAN_TIER.SILVER]: "Silver",
  [PLAN_TIER.GOLD]: "Gold",
  [PLAN_TIER.ENTERPRISE]: "Enterprise",
};

/** Higher rank = higher plan. Used to tell upgrades from downgrades. */
export const TIER_RANK: Record<PLAN_TIER, number> = {
  [PLAN_TIER.PAYG]: 0,
  [PLAN_TIER.BRONZE]: 1,
  [PLAN_TIER.SILVER]: 2,
  [PLAN_TIER.GOLD]: 3,
  [PLAN_TIER.ENTERPRISE]: 4,
};

export const PLAN_LIMITS: Record<PLAN_TIER, PlanLimits> = {
  [PLAN_TIER.PAYG]: { liveJobs: 1, users: 1, locations: 1, aiAssessmentsPerMonth: 0, featuredCreditsPerMonth: 0 },
  [PLAN_TIER.BRONZE]: { liveJobs: 3, users: 2, locations: 1, aiAssessmentsPerMonth: 100, featuredCreditsPerMonth: 0 },
  [PLAN_TIER.SILVER]: { liveJobs: 10, users: 5, locations: 2, aiAssessmentsPerMonth: 500, featuredCreditsPerMonth: 2 },
  [PLAN_TIER.GOLD]: { liveJobs: 30, users: 15, locations: 10, aiAssessmentsPerMonth: 2000, featuredCreditsPerMonth: 5 },
  [PLAN_TIER.ENTERPRISE]: {
    liveJobs: null,
    users: null,
    locations: null,
    aiAssessmentsPerMonth: null,
    featuredCreditsPerMonth: null,
  },
};

export interface PricingPlanConfig {
  tier: PLAN_TIER;
  description: string;
  priceCode: BILLING_PRICE_CODE | null;
  mostPopular: boolean;
  contactSales: boolean;
}

/** Pricing cards, in display order. */
export const PRICING_PLANS: PricingPlanConfig[] = [
  {
    tier: PLAN_TIER.BRONZE,
    description: "For small hiring teams.",
    priceCode: BILLING_PRICE_CODE.BRONZE_ANNUAL,
    mostPopular: false,
    contactSales: false,
  },
  {
    tier: PLAN_TIER.SILVER,
    description: "For growing businesses.",
    priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
    mostPopular: true,
    contactSales: false,
  },
  {
    tier: PLAN_TIER.GOLD,
    description: "For large-scale recruitment.",
    priceCode: BILLING_PRICE_CODE.GOLD_ANNUAL,
    mostPopular: false,
    contactSales: true,
  },
];

export const SINGLE_ADVERT_DESCRIPTION = "For one-time hiring. No subscription, pay per advert.";

/** AI assessment packs, in display order, and how many assessments each one adds. */
export const ASSESSMENT_PACKS: Array<{ priceCode: BILLING_PRICE_CODE; name: string; assessments: number }> = [
  { priceCode: BILLING_PRICE_CODE.AI_ASSESSMENTS_100, name: "Extra 100 AI assessments", assessments: 100 },
  { priceCode: BILLING_PRICE_CODE.AI_ASSESSMENTS_500, name: "Extra 500 AI assessments", assessments: 500 },
];

/** Most packs of one size in a single checkout, so a typo can't make a huge invoice. */
export const MAX_PACKS_PER_CHECKOUT = 10;

/** Yearly add-ons billed with the plan, and the limit each unit raises by one. */
export const PLAN_ADDONS: Array<{ priceCode: BILLING_PRICE_CODE; name: string; limitKey: PlanLimitKey }> = [
  { priceCode: BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL, name: "Extra Live slot", limitKey: "liveJobs" },
];

/** Most add-ons in a single purchase, so a typo can't make a huge invoice. */
export const MAX_ADDONS_PER_PURCHASE = 10;

export const addOnName = (priceCode: BILLING_PRICE_CODE) =>
  PLAN_ADDONS.find((addOn) => addOn.priceCode === priceCode)?.name ?? priceCode;

/** Days each Single purchase adds to the tenant's pass. */
export const SINGLE_PASS_DAYS = 30;

/** Feature table columns, in order. */
export const COMPARISON_TIERS = [PLAN_TIER.PAYG, PLAN_TIER.BRONZE, PLAN_TIER.SILVER, PLAN_TIER.GOLD];

/** The five numbers on each pricing card, in order. */
export const KEY_FEATURE_KEYS = ["live_jobs", "team_users", "ai_assessments", "careers_page", "hr_advice"];

export enum TAX_MODE {
  /** Use Stripe Tax when it's active on the account, otherwise a Tax Rate. */
  AUTO = "auto",
  STRIPE_TAX = "stripe_tax",
  TAX_RATE = "tax_rate",
}

export interface TaxRateConfig {
  displayName: string;
  percentage: number;
  jurisdiction: string;
  stripeTaxType: "vat" | "gst" | "sales_tax";
}

/** Prices are always exclusive of tax. Add a country here to sell there. */
export const TAX_RATES: Record<string, TaxRateConfig> = {
  GB: { displayName: "VAT", percentage: 20, jurisdiction: "United Kingdom", stripeTaxType: "vat" },
};

export const getTaxMode = (): TAX_MODE => {
  const value = process.env.STRIPE_TAX_MODE || TAX_MODE.AUTO;
  if (!Object.values(TAX_MODE).includes(value as TAX_MODE)) {
    throw new Error(`STRIPE_TAX_MODE must be one of ${Object.values(TAX_MODE).join(", ")}; got "${value}".`);
  }
  return value as TAX_MODE;
};

const flag = (name: string) => process.env[name] === "true";

/** Days a past-due subscription keeps its plan before paid features are blocked. */
export const getGracePeriodDays = () => Number(process.env.BILLING_GRACE_PERIOD_DAYS || 7);

export interface CheckoutConfig {
  /** Null until the client gives us the terms; checkout refuses to run without them. */
  termsVersion: string | null;
  termsUrl: string | null;
  successUrl: string;
  cancelUrl: string;
  bacsEnabled: boolean;
  // TODO(TBD-13): who approves invoice/bank-transfer billing and on what terms
  invoicePaymentsEnabled: boolean;
  invoiceDaysUntilDue: number;
}

const getClientUrl = () => (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");

export const getBillingPageUrl = () => `${getClientUrl()}/recruiter/upgrade-plan`;

// address is comma separated, name falls back to the Stripe account
export const getInvoiceIssuer = () => ({
  name: process.env.BILLING_ISSUER_NAME || null,
  email: process.env.BILLING_ISSUER_EMAIL || null,
  address: (process.env.BILLING_ISSUER_ADDRESS || "")
    .split(",")
    .map((line) => line.trim())
    .filter(Boolean),
});

/** Where the Stripe billing portal sends the employer back to. */
export const getPortalReturnUrl = () => process.env.BILLING_PORTAL_RETURN_URL || getBillingPageUrl();

/** Days into the grace period on which a reminder email goes out. */
export const getGraceReminderDays = () => {
  const graceDays = getGracePeriodDays();
  const days = (process.env.BILLING_GRACE_REMINDER_DAYS || "0,3,6")
    .split(",")
    .map((day) => Number(day.trim()))
    .filter((day) => Number.isInteger(day) && day >= 0 && day < graceDays);
  return [...new Set(days)].sort((a, b) => a - b);
};

export enum LIVE_ADVERTS_AFTER_GRACE {
  KEEP = "keep",
}

// TODO(TBD-11): decide what happens to adverts already live when the grace period ends; only "keep" exists
export const getLiveAdvertsAfterGrace = (): LIVE_ADVERTS_AFTER_GRACE => {
  const value = process.env.BILLING_LIVE_ADVERTS_AFTER_GRACE || LIVE_ADVERTS_AFTER_GRACE.KEEP;
  if (!Object.values(LIVE_ADVERTS_AFTER_GRACE).includes(value as LIVE_ADVERTS_AFTER_GRACE)) {
    throw new Error(`BILLING_LIVE_ADVERTS_AFTER_GRACE must be one of ${Object.values(LIVE_ADVERTS_AFTER_GRACE)}.`);
  }
  return value as LIVE_ADVERTS_AFTER_GRACE;
};

export const getCheckoutConfig = (): CheckoutConfig => {
  const billingPageUrl = getBillingPageUrl();
  return {
    termsVersion: process.env.BILLING_TERMS_VERSION || null,
    termsUrl: process.env.BILLING_TERMS_URL || null,
    successUrl: process.env.BILLING_SUCCESS_URL || `${billingPageUrl}?checkout=success`,
    cancelUrl: process.env.BILLING_CANCEL_URL || `${billingPageUrl}?checkout=cancelled`,
    bacsEnabled: flag("STRIPE_ENABLE_BACS"),
    invoicePaymentsEnabled: flag("BILLING_INVOICE_PAYMENTS_ENABLED"),
    invoiceDaysUntilDue: Number(process.env.BILLING_INVOICE_DAYS_UNTIL_DUE || 30),
  };
};

export const getTaxCountry = (): string => (process.env.BILLING_TAX_COUNTRY || "GB").toUpperCase();

export const getTaxRate = (country = getTaxCountry()): TaxRateConfig => {
  const rate = TAX_RATES[country];
  if (!rate) throw new Error(`No tax rate configured for country "${country}".`);
  return rate;
};
