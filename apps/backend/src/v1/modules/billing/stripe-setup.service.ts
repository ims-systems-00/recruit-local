import Stripe from "stripe";
import { getTaxCountry, getTaxMode, getTaxRate, TAX_MODE } from "./billing.config";

export type SyncTarget = "product" | "price" | "tax_rate" | "portal";
export type SyncOutcome = "create" | "update" | "archive" | "unchanged";

export interface SyncAction {
  target: SyncTarget;
  ref: string;
  action: SyncOutcome;
  detail?: string;
}

const TAX_COUNTRY_KEY = "rl_tax_country";
const PORTAL_KEY = "rl_managed";

const listAll = <T>(list: Stripe.ApiListPromise<T>) => list.autoPagingToArray({ limit: 10_000 });

export const isStripeTaxActive = async (stripe: Stripe) => (await stripe.tax.settings.retrieve()).status === "active";

export const usesTaxRate = async (stripe: Stripe) => {
  const mode = getTaxMode();
  if (mode === TAX_MODE.STRIPE_TAX) return false;
  if (mode === TAX_MODE.TAX_RATE) return true;
  return !(await isStripeTaxActive(stripe));
};

export const findTaxRate = async (stripe: Stripe, country = getTaxCountry()) => {
  const { percentage } = getTaxRate(country);
  const rates = await listAll(stripe.taxRates.list({ active: true, limit: 100 }));
  return (
    rates.find(
      (rate) => rate.metadata?.[TAX_COUNTRY_KEY] === country && rate.percentage === percentage && !rate.inclusive
    ) ?? null
  );
};

export const ensureTaxRate = async (stripe: Stripe, apply: boolean): Promise<SyncAction> => {
  const country = getTaxCountry();
  const ref = `${country} ${getTaxRate(country).percentage}%`;

  if (!(await usesTaxRate(stripe)))
    return { target: "tax_rate", ref, action: "unchanged", detail: "Stripe Tax in use" };

  const existing = await findTaxRate(stripe, country);
  if (existing) return { target: "tax_rate", ref, action: "unchanged", detail: existing.id };

  const config = getTaxRate(country);
  if (apply) {
    await stripe.taxRates.create({
      display_name: config.displayName,
      percentage: config.percentage,
      inclusive: false,
      country,
      jurisdiction: config.jurisdiction,
      tax_type: config.stripeTaxType,
      metadata: { [TAX_COUNTRY_KEY]: country },
    });
  }
  return { target: "tax_rate", ref, action: "create" };
};

// cancelling, switching and pausing go through our API so the commitment rules hold
export const PORTAL_FEATURES = {
  customer_update: {
    enabled: true,
    allowed_updates: ["email", "address", "name", "tax_id"] as Array<"email" | "address" | "name" | "tax_id">,
  },
  invoice_history: { enabled: true },
  payment_method_update: { enabled: true },
  subscription_cancel: { enabled: false },
  subscription_update: { enabled: false },
  subscription_pause: { enabled: false },
};

const portalMatches = (config: Stripe.BillingPortal.Configuration) => {
  const { features } = config;
  const allowed = [...features.customer_update.allowed_updates].sort().join(",");
  return (
    features.customer_update.enabled &&
    allowed === [...PORTAL_FEATURES.customer_update.allowed_updates].sort().join(",") &&
    features.invoice_history.enabled &&
    features.payment_method_update.enabled &&
    !features.subscription_cancel.enabled &&
    !features.subscription_update.enabled &&
    !features.subscription_pause?.enabled
  );
};

export const findPortalConfiguration = async (stripe: Stripe) => {
  const configs = await listAll(stripe.billingPortal.configurations.list({ active: true, limit: 100 }));
  return configs.find((config) => config.metadata?.[PORTAL_KEY] === "true") ?? null;
};

export const ensurePortalConfiguration = async (stripe: Stripe, apply: boolean): Promise<SyncAction> => {
  const existing = await findPortalConfiguration(stripe);
  const ref = "customer portal";

  if (existing && portalMatches(existing)) {
    return { target: "portal", ref, action: "unchanged", detail: existing.id };
  }

  if (existing) {
    if (apply) await stripe.billingPortal.configurations.update(existing.id, { features: PORTAL_FEATURES });
    return { target: "portal", ref, action: "update", detail: existing.id };
  }

  if (apply) {
    await stripe.billingPortal.configurations.create({
      name: "RecruitLocal",
      features: PORTAL_FEATURES,
      metadata: { [PORTAL_KEY]: "true" },
    });
  }
  return { target: "portal", ref, action: "create" };
};
