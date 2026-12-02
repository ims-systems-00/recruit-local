import Stripe from "stripe";
import { BILLING_INTERVAL, CATALOGUE_PRICE_STATUS } from "@rl/types";
import { getStripe } from "../../../.config/stripe";
import { CataloguePrice } from "../../../models/catalogue-price.model";
import { BILLING_CURRENCY } from "./billing.config";
import {
  CATALOGUE,
  CATALOGUE_PRODUCTS,
  CatalogueEntry,
  CatalogueProduct,
  stripeProductId,
  validateCatalogue,
} from "./billing.catalogue.data";
import { ensurePortalConfiguration, ensureTaxRate, SyncAction } from "./billing.stripe-setup";

export interface SyncOptions {
  stripe?: Stripe;
  dryRun?: boolean;
  now?: Date;
  entries?: CatalogueEntry[];
  products?: CatalogueProduct[];
}

const isMissing = (error: unknown) => (error as { code?: string })?.code === "resource_missing";

// retire first so the "one active per price code" index never sees two at once
const SYNC_ORDER: Record<CATALOGUE_PRICE_STATUS, number> = {
  [CATALOGUE_PRICE_STATUS.RETIRED]: 0,
  [CATALOGUE_PRICE_STATUS.DRAFT]: 1,
  [CATALOGUE_PRICE_STATUS.ACTIVE]: 2,
};

const priceRef = (entry: CatalogueEntry) => `${entry.priceCode} v${entry.version}`;

const syncProduct = async (
  stripe: Stripe,
  product: CatalogueProduct,
  taxCode: string,
  apply: boolean
): Promise<SyncAction> => {
  const id = stripeProductId(product.code);
  const desired = {
    name: product.name,
    description: product.description,
    tax_code: taxCode,
    metadata: { product_code: product.code },
  };

  let existing: Stripe.Product | null = null;
  try {
    existing = await stripe.products.retrieve(id);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }

  if (!existing) {
    if (apply) await stripe.products.create({ id, ...desired });
    return { target: "product", ref: product.code, action: "create" };
  }

  const existingTaxCode = typeof existing.tax_code === "string" ? existing.tax_code : existing.tax_code?.id;
  const changed =
    !existing.active ||
    existing.name !== desired.name ||
    existing.description !== desired.description ||
    existingTaxCode !== taxCode ||
    existing.metadata?.product_code !== product.code;

  if (!changed) return { target: "product", ref: product.code, action: "unchanged" };
  if (apply) await stripe.products.update(id, { ...desired, active: true });
  return { target: "product", ref: product.code, action: "update" };
};

const findStripePrice = async (stripe: Stripe, entry: CatalogueEntry, stripePriceId?: string | null) => {
  if (stripePriceId) return stripe.prices.retrieve(stripePriceId);

  const prices = await stripe.prices
    .list({ product: stripeProductId(entry.productCode), limit: 100 })
    .autoPagingToArray({ limit: 10_000 });
  return (
    prices.find(
      (price) =>
        price.metadata?.price_code === entry.priceCode && price.metadata?.price_version === String(entry.version)
    ) ?? null
  );
};

const assertSameTerms = (entry: CatalogueEntry, price: Stripe.Price) => {
  const interval = price.recurring?.interval ?? BILLING_INTERVAL.ONE_OFF;
  if (price.unit_amount !== entry.unitAmount || price.currency !== BILLING_CURRENCY || interval !== entry.interval) {
    throw new Error(
      `${priceRef(entry)} is already in Stripe as ${price.unit_amount} ${price.currency}/${interval}. ` +
        "Prices can't change once synced; add a new version instead."
    );
  }
};

const syncPrice = async (
  stripe: Stripe,
  entry: CatalogueEntry,
  product: CatalogueProduct,
  productExists: boolean,
  apply: boolean,
  now: Date
): Promise<SyncAction> => {
  const ref = priceRef(entry);
  const doc = await CataloguePrice.findOne({ priceCode: entry.priceCode, version: entry.version }).lean();

  if (doc?.stripePriceId && doc.unitAmount !== entry.unitAmount) {
    throw new Error(`${ref} was synced at ${doc.unitAmount}p. Add a new version instead of editing it.`);
  }

  let stripePriceId = doc?.stripePriceId ?? null;
  let action: SyncAction["action"] = doc ? "unchanged" : "create";
  let detail: string | undefined;

  if (entry.status === CATALOGUE_PRICE_STATUS.DRAFT) {
    detail = "draft, not in Stripe";
  } else {
    const price = productExists ? await findStripePrice(stripe, entry, stripePriceId) : null;
    if (price) assertSameTerms(entry, price);

    if (entry.status === CATALOGUE_PRICE_STATUS.ACTIVE) {
      if (!price) {
        action = "create";
        if (apply) {
          const created = await stripe.prices.create({
            product: stripeProductId(entry.productCode),
            currency: BILLING_CURRENCY,
            unit_amount: entry.unitAmount,
            tax_behavior: "exclusive",
            ...(entry.interval === BILLING_INTERVAL.YEAR ? { recurring: { interval: "year" as const } } : {}),
            lookup_key: entry.priceCode,
            transfer_lookup_key: true,
            metadata: {
              price_code: entry.priceCode,
              price_version: String(entry.version),
              min_term_months: String(entry.minimumTermMonths),
            },
          });
          stripePriceId = created.id;
        }
      } else {
        stripePriceId = price.id;
        if (!price.active || price.lookup_key !== entry.priceCode) {
          action = "update";
          if (apply) {
            await stripe.prices.update(price.id, {
              active: true,
              lookup_key: entry.priceCode,
              transfer_lookup_key: true,
            });
          }
        } else if (!doc?.stripePriceId) {
          action = "update";
          detail = "linked existing Stripe price";
        }
      }
    } else if (price) {
      stripePriceId = price.id;
      if (price.active) {
        action = "archive";
        detail = "existing subscribers keep this price";
        if (apply) await stripe.prices.update(price.id, { active: false });
      }
    } else {
      detail = "retired, never sold";
    }
  }

  const docChanged =
    doc &&
    (doc.status !== entry.status ||
      doc.unitAmount !== entry.unitAmount ||
      doc.taxCode !== entry.taxCode ||
      doc.interval !== entry.interval ||
      doc.minimumTermMonths !== entry.minimumTermMonths ||
      (doc.tier ?? null) !== product.tier);
  if (action === "unchanged" && docChanged) action = "update";

  if (apply) {
    const retiredAt = entry.status === CATALOGUE_PRICE_STATUS.RETIRED ? (doc?.effectiveTo ?? now) : null;
    await CataloguePrice.updateOne(
      { priceCode: entry.priceCode, version: entry.version },
      {
        $set: {
          productCode: entry.productCode,
          tier: product.tier,
          currency: BILLING_CURRENCY,
          unitAmount: entry.unitAmount,
          taxCode: entry.taxCode,
          interval: entry.interval,
          minimumTermMonths: entry.minimumTermMonths,
          status: entry.status,
          effectiveFrom: entry.effectiveFrom,
          effectiveTo: entry.effectiveTo ?? retiredAt,
          stripeProductId: entry.status === CATALOGUE_PRICE_STATUS.DRAFT ? null : stripeProductId(entry.productCode),
          stripePriceId,
        },
      },
      { upsert: true, runValidators: true }
    );
  }

  return { target: "price", ref, action, detail };
};

/** Pushes the catalogue to the database and Stripe. Safe to re-run; a second run changes nothing. */
export const syncCatalogue = async ({
  stripe = getStripe(),
  dryRun = false,
  now = new Date(),
  entries = CATALOGUE,
  products = CATALOGUE_PRODUCTS,
}: SyncOptions = {}): Promise<SyncAction[]> => {
  validateCatalogue(entries, products);
  const apply = !dryRun;
  const actions: SyncAction[] = [];
  const productsByCode = new Map(products.map((p) => [p.code, p]));
  const sellable = entries.filter((e) => e.status !== CATALOGUE_PRICE_STATUS.DRAFT);

  const productExists = new Map<string, boolean>();
  for (const product of products) {
    const versions = sellable.filter((e) => e.productCode === product.code);
    if (!versions.length) continue;
    const current = versions.find((e) => e.status === CATALOGUE_PRICE_STATUS.ACTIVE) ?? versions[versions.length - 1];
    const result = await syncProduct(stripe, product, current.taxCode, apply);
    productExists.set(product.code, apply || result.action !== "create");
    actions.push(result);
  }

  const ordered = [...entries].sort((a, b) => SYNC_ORDER[a.status] - SYNC_ORDER[b.status]);
  for (const entry of ordered) {
    const product = productsByCode.get(entry.productCode)!;
    actions.push(
      await syncPrice(stripe, entry, product, productExists.get(entry.productCode) ?? false, apply, now)
    );
  }

  actions.push(await ensureTaxRate(stripe, apply));
  actions.push(await ensurePortalConfiguration(stripe, apply));

  return actions;
};
