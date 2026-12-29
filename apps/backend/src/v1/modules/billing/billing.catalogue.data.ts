import {
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  CATALOGUE_PRICE_STATUS,
  PLAN_TIER,
} from "@rl/types";
import { TIER_DISPLAY_NAMES } from "./billing.config";

// what we sell; changing a price is described under "Billing (Stripe)" in the README

// SaaS, business use
export const DEFAULT_TAX_CODE = "txcd_10103001";

export interface CatalogueProduct {
  code: BILLING_PRODUCT_CODE;
  tier: PLAN_TIER | null;
  name: string;
  description: string;
}

export interface CatalogueEntry {
  productCode: BILLING_PRODUCT_CODE;
  priceCode: BILLING_PRICE_CODE;
  version: number;
  /** Net of VAT, in pence. */
  unitAmount: number;
  taxCode: string;
  interval: BILLING_INTERVAL;
  minimumTermMonths: number;
  status: CATALOGUE_PRICE_STATUS;
  effectiveFrom: Date;
  effectiveTo?: Date | null;
}

const LAUNCH = new Date("2026-12-01T00:00:00Z");

export const CATALOGUE_PRODUCTS: CatalogueProduct[] = [
  {
    code: BILLING_PRODUCT_CODE.ADVERT,
    tier: null,
    name: "Single job advert",
    description: "One live job advert at a time for 30 days. Never renews.",
  },
  {
    code: BILLING_PRODUCT_CODE.BRONZE,
    tier: PLAN_TIER.BRONZE,
    name: TIER_DISPLAY_NAMES[PLAN_TIER.BRONZE],
    description: "RecruitLocal plan, billed annually.",
  },
  {
    code: BILLING_PRODUCT_CODE.SILVER,
    tier: PLAN_TIER.SILVER,
    name: TIER_DISPLAY_NAMES[PLAN_TIER.SILVER],
    description: "RecruitLocal plan, billed annually.",
  },
  {
    code: BILLING_PRODUCT_CODE.GOLD,
    tier: PLAN_TIER.GOLD,
    name: TIER_DISPLAY_NAMES[PLAN_TIER.GOLD],
    description: "RecruitLocal plan, billed annually.",
  },
  {
    code: BILLING_PRODUCT_CODE.AI_ASSESSMENTS,
    tier: null,
    name: "Extra AI assessments",
    description: "One-off pack of AI candidate assessments, used after the monthly allowance. Never renews.",
  },
  {
    code: BILLING_PRODUCT_CODE.EXTRA_LIVE_SLOT,
    tier: null,
    name: "Extra Live slot",
    description: "One more live vacancy at a time on top of the plan. Billed annually with the plan.",
  },
];

const annualPlan = (productCode: BILLING_PRODUCT_CODE, priceCode: BILLING_PRICE_CODE, unitAmount: number) => ({
  productCode,
  priceCode,
  version: 1,
  unitAmount,
  taxCode: DEFAULT_TAX_CODE,
  interval: BILLING_INTERVAL.YEAR,
  minimumTermMonths: 12,
  status: CATALOGUE_PRICE_STATUS.ACTIVE,
  effectiveFrom: LAUNCH,
});

const assessmentPack = (priceCode: BILLING_PRICE_CODE, unitAmount: number) => ({
  productCode: BILLING_PRODUCT_CODE.AI_ASSESSMENTS,
  priceCode,
  version: 1,
  unitAmount,
  taxCode: DEFAULT_TAX_CODE,
  interval: BILLING_INTERVAL.ONE_OFF,
  minimumTermMonths: 0,
  status: CATALOGUE_PRICE_STATUS.ACTIVE,
  effectiveFrom: LAUNCH,
});

export const CATALOGUE: CatalogueEntry[] = [
  {
    productCode: BILLING_PRODUCT_CODE.ADVERT,
    priceCode: BILLING_PRICE_CODE.ADVERT,
    version: 1,
    unitAmount: 4900,
    taxCode: DEFAULT_TAX_CODE,
    interval: BILLING_INTERVAL.ONE_OFF,
    minimumTermMonths: 0,
    status: CATALOGUE_PRICE_STATUS.ACTIVE,
    effectiveFrom: LAUNCH,
  },
  annualPlan(BILLING_PRODUCT_CODE.BRONZE, BILLING_PRICE_CODE.BRONZE_ANNUAL, 118800),
  annualPlan(BILLING_PRODUCT_CODE.SILVER, BILLING_PRICE_CODE.SILVER_ANNUAL, 238800),
  annualPlan(BILLING_PRODUCT_CODE.GOLD, BILLING_PRICE_CODE.GOLD_ANNUAL, 598800),
  assessmentPack(BILLING_PRICE_CODE.AI_ASSESSMENTS_100, 2500),
  assessmentPack(BILLING_PRICE_CODE.AI_ASSESSMENTS_500, 9900),
  {
    productCode: BILLING_PRODUCT_CODE.EXTRA_LIVE_SLOT,
    priceCode: BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL,
    version: 1,
    unitAmount: 46800,
    taxCode: DEFAULT_TAX_CODE,
    interval: BILLING_INTERVAL.YEAR,
    // ends with the plan's year, so it has no term of its own
    minimumTermMonths: 0,
    status: CATALOGUE_PRICE_STATUS.ACTIVE,
    effectiveFrom: LAUNCH,
  },
];

/** Stripe product ids are set by us, so re-running the sync finds the same product. */
export const stripeProductId = (code: BILLING_PRODUCT_CODE) => code.toLowerCase().replace(/-/g, "_");

export const validateCatalogue = (entries: CatalogueEntry[], products: CatalogueProduct[]) => {
  const productCodes = new Set(products.map((p) => p.code));
  const seen = new Set<string>();
  const active = new Set<string>();

  for (const entry of entries) {
    const ref = `${entry.priceCode} v${entry.version}`;
    if (!productCodes.has(entry.productCode)) throw new Error(`${ref}: unknown product ${entry.productCode}.`);
    if (!entry.priceCode.startsWith(entry.productCode)) {
      throw new Error(`${ref}: price code doesn't belong to product ${entry.productCode}.`);
    }
    if (!Number.isInteger(entry.version) || entry.version < 1) throw new Error(`${ref}: version must be 1 or more.`);
    if (!Number.isInteger(entry.unitAmount) || entry.unitAmount < 0) {
      throw new Error(`${ref}: amount must be whole pence.`);
    }
    if (seen.has(ref)) throw new Error(`${ref}: listed twice.`);
    seen.add(ref);

    if (entry.status === CATALOGUE_PRICE_STATUS.ACTIVE) {
      if (active.has(entry.priceCode)) throw new Error(`${entry.priceCode}: more than one active version.`);
      active.add(entry.priceCode);
    }
  }
};
