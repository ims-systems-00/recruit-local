import { Types } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import {
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  CATALOGUE_PRICE_STATUS,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { FakeStripe } from "../helpers/fake-stripe";
import { CataloguePrice } from "../../src/models/catalogue-price.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { syncCatalogue } from "../../src/v1/modules/billing/catalogue-sync.service";
import {
  CATALOGUE,
  CATALOGUE_PRODUCTS,
  CatalogueEntry,
  validateCatalogue,
} from "../../src/v1/modules/billing/billing.catalogue.data";

const NOW = new Date("2027-06-01T09:00:00Z");

const withSilverV2 = (amount = 250800): CatalogueEntry[] => [
  ...CATALOGUE.map((entry) =>
    entry.priceCode === BILLING_PRICE_CODE.SILVER_ANNUAL ? { ...entry, status: CATALOGUE_PRICE_STATUS.RETIRED } : entry
  ),
  {
    productCode: BILLING_PRODUCT_CODE.SILVER,
    priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
    version: 2,
    unitAmount: amount,
    taxCode: "txcd_10103001",
    interval: BILLING_INTERVAL.YEAR,
    minimumTermMonths: 12,
    status: CATALOGUE_PRICE_STATUS.ACTIVE,
    effectiveFrom: NOW,
  },
];

const priceDoc = (version: number) =>
  CataloguePrice.findOne({ priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL, version }).lean();

describe("validateCatalogue", () => {
  it("accepts the launch catalogue", () => {
    expect(() => validateCatalogue(CATALOGUE, CATALOGUE_PRODUCTS)).not.toThrow();
  });

  it("rejects two active versions of one price", () => {
    const entries = withSilverV2().map((e) => ({ ...e, status: CATALOGUE_PRICE_STATUS.ACTIVE }));
    expect(() => validateCatalogue(entries, CATALOGUE_PRODUCTS)).toThrow(/more than one active version/);
  });

  it("rejects a price filed under the wrong product", () => {
    const entries = [{ ...CATALOGUE[1], productCode: BILLING_PRODUCT_CODE.GOLD }];
    expect(() => validateCatalogue(entries, CATALOGUE_PRODUCTS)).toThrow(/doesn't belong to product/);
  });
});

describe("syncCatalogue", () => {
  useTestDb();
  let fake: FakeStripe;

  beforeEach(() => {
    fake = new FakeStripe();
    delete process.env.STRIPE_TAX_MODE;
    delete process.env.BILLING_TAX_COUNTRY;
  });

  const sync = (options: Parameters<typeof syncCatalogue>[0] = {}) =>
    syncCatalogue({ stripe: fake.asStripe(), now: NOW, ...options });

  it("creates the products, prices, tax rate and portal on first run", async () => {
    await sync();

    expect([...fake.productStore.keys()].sort()).toEqual(["rl_ad_30", "rl_ai", "rl_br", "rl_go", "rl_si", "rl_slot"]);
    expect([...fake.productStore.values()].every((p) => p.tax_code === "txcd_10103001")).toBe(true);

    const prices = [...fake.priceStore.values()];
    expect(prices.map((p) => [p.lookup_key, p.unit_amount]).sort()).toEqual([
      ["RL-AD-30", 4900],
      ["RL-AI-100", 2500],
      ["RL-AI-500", 9900],
      ["RL-BR-A", 118800],
      ["RL-GO-A", 598800],
      ["RL-SI-A", 238800],
      ["RL-SLOT-A", 46800],
    ]);
    prices.forEach((p) => {
      expect(p.tax_behavior).toBe("exclusive");
      expect(p.recurring).toEqual(p.lookup_key!.endsWith("-A") ? { interval: "year" } : null);
      expect(p.currency).toBe("gbp");
    });

    const docs = await CataloguePrice.find().lean();
    expect(docs).toHaveLength(7);
    const advert = docs.find((d) => d.priceCode === BILLING_PRICE_CODE.ADVERT)!;
    expect(advert).toMatchObject({ status: CATALOGUE_PRICE_STATUS.ACTIVE, unitAmount: 4900 });
    expect(advert.stripePriceId).toEqual(expect.any(String));
    const silver = docs.find((d) => d.priceCode === BILLING_PRICE_CODE.SILVER_ANNUAL)!;
    expect(silver).toMatchObject({
      status: CATALOGUE_PRICE_STATUS.ACTIVE,
      tier: PLAN_TIER.SILVER,
      minimumTermMonths: 12,
    });
    expect(fake.priceStore.get(silver.stripePriceId!)?.lookup_key).toBe("RL-SI-A");

    expect(fake.taxRateStore).toHaveLength(1);
    expect(fake.taxRateStore[0]).toMatchObject({ percentage: 20, inclusive: false, country: "GB", tax_type: "vat" });

    expect(fake.portalStore).toHaveLength(1);
    const features = fake.portalStore[0].features;
    expect(features.subscription_cancel.enabled).toBe(false);
    expect(features.subscription_update.enabled).toBe(false);
    expect(features.subscription_pause.enabled).toBe(false);
    expect(features.payment_method_update.enabled).toBe(true);
    expect(features.invoice_history.enabled).toBe(true);
  });

  it("changes nothing on a second run", async () => {
    await sync();
    const writes = fake.mutations.length;

    const actions = await sync();

    expect(actions.every((a) => a.action === "unchanged")).toBe(true);
    expect(fake.mutations).toHaveLength(writes);
  });

  it("writes nothing on a dry run", async () => {
    const actions = await sync({ dryRun: true });

    expect(actions.filter((a) => a.action === "create").length).toBeGreaterThan(0);
    expect(fake.mutations).toHaveLength(0);
    expect(await CataloguePrice.countDocuments()).toBe(0);
  });

  it("creates a new version on a price change and keeps existing subscribers on the old price", async () => {
    await sync();
    const v1 = (await priceDoc(1))!;
    const subscriber = await BillingSubscription.create({
      tenantId: new Types.ObjectId(),
      tier: PLAN_TIER.SILVER,
      productCode: BILLING_PRODUCT_CODE.SILVER,
      priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
      priceVersion: 1,
      cataloguePriceId: v1._id,
      interval: BILLING_INTERVAL.YEAR,
      status: SUBSCRIPTION_STATUS.ACTIVE,
      stripeSubscriptionId: "sub_existing",
      stripeCustomerId: "cus_existing",
      stripePriceId: v1.stripePriceId,
    });

    const actions = await sync({ entries: withSilverV2() });

    expect(actions).toContainEqual(expect.objectContaining({ ref: "RL-SI-A v1", action: "archive" }));
    expect(actions).toContainEqual(expect.objectContaining({ ref: "RL-SI-A v2", action: "create" }));

    const [oldDoc, newDoc] = [(await priceDoc(1))!, (await priceDoc(2))!];
    expect(oldDoc).toMatchObject({ status: CATALOGUE_PRICE_STATUS.RETIRED, effectiveTo: NOW });
    expect(newDoc).toMatchObject({ status: CATALOGUE_PRICE_STATUS.ACTIVE, unitAmount: 250800 });

    const oldPrice = fake.priceStore.get(oldDoc.stripePriceId!)!;
    const newPrice = fake.priceStore.get(newDoc.stripePriceId!)!;
    expect(oldPrice).toMatchObject({ active: false, lookup_key: null, unit_amount: 238800 });
    expect(newPrice).toMatchObject({ active: true, lookup_key: "RL-SI-A", unit_amount: 250800 });

    const after = (await BillingSubscription.findById(subscriber._id).lean())!;
    expect(after).toMatchObject({ priceVersion: 1, stripePriceId: oldDoc.stripePriceId });
    expect(fake.calls.some((call) => call.startsWith("subscriptions"))).toBe(false);
  });

  it("refuses to change the amount of a synced version", async () => {
    await sync();
    const edited = CATALOGUE.map((e) =>
      e.priceCode === BILLING_PRICE_CODE.SILVER_ANNUAL ? { ...e, unitAmount: 100 } : e
    );

    await expect(sync({ entries: edited })).rejects.toThrow(/Add a new version/);
    expect((await priceDoc(1))!.unitAmount).toBe(238800);
  });

  it("lets a draft price change before it's sold", async () => {
    const draft = CATALOGUE.map((e) =>
      e.priceCode === BILLING_PRICE_CODE.ADVERT ? { ...e, status: CATALOGUE_PRICE_STATUS.DRAFT } : e
    );
    await sync({ entries: draft });
    const edited = draft.map((e) => (e.priceCode === BILLING_PRICE_CODE.ADVERT ? { ...e, unitAmount: 5900 } : e));

    const actions = await sync({ entries: edited });

    expect(actions).toContainEqual(expect.objectContaining({ ref: "RL-AD-30 v1", action: "update" }));
    const advert = await CataloguePrice.findOne({ priceCode: BILLING_PRICE_CODE.ADVERT }).lean();
    expect(advert?.unitAmount).toBe(5900);
  });

  it("re-links Stripe prices instead of duplicating them after an interrupted run", async () => {
    await sync();
    await CataloguePrice.updateMany({}, { $set: { stripePriceId: null } });

    await sync();

    expect(fake.priceStore.size).toBe(7);
    const silver = (await priceDoc(1))!;
    expect(fake.priceStore.has(silver.stripePriceId!)).toBe(true);
  });

  it("updates the Stripe product when a tier is renamed", async () => {
    await sync();
    const renamed = CATALOGUE_PRODUCTS.map((p) => (p.tier === PLAN_TIER.SILVER ? { ...p, name: "Pro" } : p));

    const actions = await sync({ products: renamed });

    expect(actions).toContainEqual(expect.objectContaining({ target: "product", ref: "RL-SI", action: "update" }));
    expect(fake.productStore.get("rl_si")?.name).toBe("Pro");
  });

  it("puts the portal back if someone enables cancellation in the dashboard", async () => {
    await sync();
    fake.portalStore[0].features.subscription_cancel.enabled = true;

    const actions = await sync();

    expect(actions).toContainEqual(expect.objectContaining({ target: "portal", action: "update" }));
    expect(fake.portalStore[0].features.subscription_cancel.enabled).toBe(false);
  });

  it("skips the tax rate when Stripe Tax is active", async () => {
    fake.taxStatus = "active";
    const actions = await sync();

    expect(fake.taxRateStore).toHaveLength(0);
    expect(actions).toContainEqual(expect.objectContaining({ target: "tax_rate", detail: "Stripe Tax in use" }));
  });

  it("creates the tax rate when tax_rate mode is forced", async () => {
    fake.taxStatus = "active";
    process.env.STRIPE_TAX_MODE = "tax_rate";

    await sync();

    expect(fake.taxRateStore).toHaveLength(1);
  });
});
