import {
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  CATALOGUE_PRICE_STATUS,
  FEATURE_STATUS,
  FeatureComparisonDto,
  PricingAmountDto,
  PricingPlanDto,
  PricingResponseDto,
} from "@rl/types";
import { CataloguePrice, ICataloguePriceDoc } from "../../../models/catalogue-price.model";
import { BILLING_CURRENCY, getTaxRate, KEY_FEATURE_KEYS, PRICING_PLANS, TIER_DISPLAY_NAMES } from "./billing.config";
import { CATALOGUE_PRODUCTS } from "./billing.catalogue.data";
import { calculateTax } from "./billing.tax";
import { listFeatures, planCell, toFeatureDto } from "./billing.features";

type PriceDoc = Pick<ICataloguePriceDoc, "priceCode" | "status" | "unitAmount" | "interval" | "minimumTermMonths"> & {
  stripePriceId?: string | null;
};

const toAmount = (netAmount: number): PricingAmountDto => {
  const { taxAmount, grossAmount } = calculateTax(netAmount);
  return { netAmount, taxAmount, grossAmount };
};

const isSellable = (price?: PriceDoc | null) =>
  Boolean(price && price.status === CATALOGUE_PRICE_STATUS.ACTIVE && price.stripePriceId);

/** Active version per price code, falling back to the newest draft (e.g. the coming-soon advert). */
const currentPrices = async () => {
  const docs = await CataloguePrice.find({
    status: { $in: [CATALOGUE_PRICE_STATUS.ACTIVE, CATALOGUE_PRICE_STATUS.DRAFT] },
  })
    .sort({ version: -1 })
    .lean();

  const byCode = new Map<BILLING_PRICE_CODE, PriceDoc>();
  for (const doc of docs) {
    const current = byCode.get(doc.priceCode);
    const isActive = doc.status === CATALOGUE_PRICE_STATUS.ACTIVE;
    if (!current || (isActive && current.status !== CATALOGUE_PRICE_STATUS.ACTIVE)) byCode.set(doc.priceCode, doc);
  }
  return byCode;
};

export const getPricing = async (): Promise<PricingResponseDto> => {
  const [prices, features] = await Promise.all([currentPrices(), listFeatures()]);
  const keyFeatures = KEY_FEATURE_KEYS.map((key) => features.find((f) => f.key === key)).filter(Boolean);
  const tax = getTaxRate();

  const plans: PricingPlanDto[] = PRICING_PLANS.map((plan) => {
    const price = plan.priceCode ? prices.get(plan.priceCode) : null;
    return {
      tier: plan.tier,
      name: TIER_DISPLAY_NAMES[plan.tier],
      priceCode: plan.priceCode,
      interval: price?.interval ?? null,
      price: price ? toAmount(price.unitAmount) : null,
      monthlyEquivalentNet: price ? Math.round(price.unitAmount / 12) : null,
      minimumTermMonths: price?.minimumTermMonths ?? null,
      mostPopular: plan.mostPopular,
      contactSales: plan.contactSales,
      purchasable: !plan.contactSales && isSellable(price),
      keyFeatures: keyFeatures.map((feature) => ({ ...toFeatureDto(feature!), ...planCell(feature!, plan.tier) })),
    };
  });

  const advert = prices.get(BILLING_PRICE_CODE.ADVERT);
  const advertProduct = CATALOGUE_PRODUCTS.find((p) => p.code === BILLING_PRODUCT_CODE.ADVERT);

  return {
    currency: BILLING_CURRENCY,
    tax: { displayName: tax.displayName, percentage: tax.percentage, pricesIncludeTax: false },
    singleAdvert: advert
      ? {
          priceCode: BILLING_PRICE_CODE.ADVERT,
          name: advertProduct?.name ?? "Single job advert",
          price: toAmount(advert.unitAmount),
          status: isSellable(advert) ? FEATURE_STATUS.LIVE : FEATURE_STATUS.COMING_SOON,
          purchasable: isSellable(advert),
        }
      : null,
    plans,
  };
};

export const getFeatureComparison = async (): Promise<FeatureComparisonDto> => {
  const features = await listFeatures();
  const tiers = PRICING_PLANS.map(({ tier }) => ({ tier, name: TIER_DISPLAY_NAMES[tier] }));

  return {
    tiers,
    features: features.map((feature) => ({
      ...toFeatureDto(feature),
      plans: Object.fromEntries(tiers.map(({ tier }) => [tier, planCell(feature, tier)])),
    })),
  };
};
