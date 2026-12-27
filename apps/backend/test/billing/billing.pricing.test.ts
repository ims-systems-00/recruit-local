import { beforeEach, describe, expect, it } from "vitest";
import {
  ACCOUNT_TYPE_ENUMS,
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  FEATURE_STATUS,
  ISession,
  PLAN_TIER,
  PricingPlanDto,
  USER_ROLE_ENUMS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { FakeStripe } from "../helpers/fake-stripe";
import { Feature } from "../../src/models/feature.model";
import { CataloguePrice } from "../../src/models/catalogue-price.model";
import { syncCatalogue } from "../../src/v1/modules/billing/catalogue-sync.service";
import { FEATURE_SEED } from "../../src/v1/modules/billing/billing.features.data";
import { getFeatureComparison, getPricing } from "../../src/v1/modules/billing/pricing.service";
import { updateFeature } from "../../src/v1/modules/billing/billing.controller";
import { featureSeeder } from "../../src/seeders/feature.seeder";

const plan = (plans: PricingPlanDto[], tier: PLAN_TIER) => plans.find((p) => p.tier === tier)!;
const keyFeature = (p: PricingPlanDto, key: string) => p.keyFeatures.find((f) => f.key === key)!;

const session = (type: ACCOUNT_TYPE_ENUMS, role?: USER_ROLE_ENUMS): ISession => ({
  user: { _id: "64a000000000000000000001", type, role },
  tenantId: type === ACCOUNT_TYPE_ENUMS.EMPLOYER ? "64b000000000000000000001" : undefined,
});

const callUpdateFeature = (s: ISession, key: string, status: FEATURE_STATUS) =>
  updateFeature({ req: { session: s, params: { key }, body: { status } } as never });

describe("pricing", () => {
  useTestDb();

  beforeEach(async () => {
    delete process.env.STRIPE_TAX_MODE;
    await syncCatalogue({ stripe: new FakeStripe().asStripe() });
    await Feature.insertMany(FEATURE_SEED);
  });

  describe("getPricing", () => {
    it("lists Bronze, Silver and Gold with Silver most popular", async () => {
      const { plans } = await getPricing();
      expect(plans.map((p) => [p.tier, p.name, p.description, p.mostPopular])).toEqual([
        [PLAN_TIER.BRONZE, "Bronze", "For small hiring teams.", false],
        [PLAN_TIER.SILVER, "Silver", "For growing businesses.", true],
        [PLAN_TIER.GOLD, "Gold", "For large-scale recruitment.", false],
      ]);
    });

    it.each([
      [PLAN_TIER.BRONZE, 118800, 23760, 142560, 9900],
      [PLAN_TIER.SILVER, 238800, 47760, 286560, 19900],
      [PLAN_TIER.GOLD, 598800, 119760, 718560, 49900],
    ])("prices %s annually ex and inc VAT", async (tier, net, tax, gross, perMonth) => {
      const { plans } = await getPricing();
      expect(plan(plans, tier)).toMatchObject({
        price: { netAmount: net, taxAmount: tax, grossAmount: gross },
        monthlyEquivalentNet: perMonth,
        interval: BILLING_INTERVAL.YEAR,
        minimumTermMonths: 12,
        purchasable: true,
      });
    });

    it("offers contact sales on Gold only, and Gold stays buyable", async () => {
      const { plans } = await getPricing();
      expect(plans.map((p) => [p.tier, p.contactSales, p.purchasable])).toEqual([
        [PLAN_TIER.BRONZE, false, true],
        [PLAN_TIER.SILVER, false, true],
        [PLAN_TIER.GOLD, true, true],
      ]);
    });

    it("stops plans being bought before they're synced to Stripe", async () => {
      await CataloguePrice.updateMany({}, { $set: { stripePriceId: null } });
      const { plans } = await getPricing();
      expect(plans.every((p) => !p.purchasable)).toBe(true);
    });

    it("shows the five key numbers in order", async () => {
      const silver = plan((await getPricing()).plans, PLAN_TIER.SILVER);
      expect(silver.keyFeatures.map((f) => [f.key, f.included, f.value])).toEqual([
        ["live_jobs", true, "10"],
        ["team_users", true, "5"],
        ["ai_assessments", true, "500"],
        ["careers_page", true, null],
        ["hr_advice", true, "30 min"],
      ]);
    });

    it("leaves the careers page off Bronze", async () => {
      const bronze = plan((await getPricing()).plans, PLAN_TIER.BRONZE);
      expect(keyFeature(bronze, "careers_page").included).toBe(false);
    });

    it("offers the single advert for sale", async () => {
      const { singleAdvert } = await getPricing();
      expect(singleAdvert).toMatchObject({
        name: "Single",
        description: "For one-time hiring. No subscription, pay per advert.",
        status: FEATURE_STATUS.LIVE,
        purchasable: true,
        price: { netAmount: 4900, taxAmount: 980, grossAmount: 5880 },
      });
    });

    it("offers the AI assessment packs, smallest first", async () => {
      const { assessmentPacks } = await getPricing();
      expect(assessmentPacks).toEqual([
        {
          priceCode: BILLING_PRICE_CODE.AI_ASSESSMENTS_100,
          name: "Extra 100 AI assessments",
          assessments: 100,
          price: { netAmount: 2500, taxAmount: 500, grossAmount: 3000 },
          purchasable: true,
        },
        {
          priceCode: BILLING_PRICE_CODE.AI_ASSESSMENTS_500,
          name: "Extra 500 AI assessments",
          assessments: 500,
          price: { netAmount: 9900, taxAmount: 1980, grossAmount: 11880 },
          purchasable: true,
        },
      ]);
    });

    it("stops packs being bought before they're synced to Stripe", async () => {
      await CataloguePrice.updateMany({}, { $set: { stripePriceId: null } });
      const { assessmentPacks } = await getPricing();
      expect(assessmentPacks.every((p) => !p.purchasable)).toBe(true);
    });

    it("states that prices exclude VAT", async () => {
      expect((await getPricing()).tax).toEqual({ displayName: "VAT", percentage: 20, pricesIncludeTax: false });
    });
  });

  describe("coming-soon features", () => {
    it("are never actionable on the cards or the comparison", async () => {
      const { plans } = await getPricing();
      const { features } = await getFeatureComparison();
      const all = [...plans.flatMap((p) => p.keyFeatures), ...features];

      const comingSoon = all.filter((f) => f.status === FEATURE_STATUS.COMING_SOON);
      expect(comingSoon.length).toBeGreaterThan(0);
      expect(comingSoon.every((f) => f.actionable === false)).toBe(true);
      expect(all.filter((f) => f.status === FEATURE_STATUS.LIVE).every((f) => f.actionable)).toBe(true);
    });

    it("keeps HR advice coming soon", async () => {
      const { features } = await getFeatureComparison();
      expect(features.find((f) => f.key === "hr_advice")?.status).toBe(FEATURE_STATUS.COMING_SOON);
    });
  });

  describe("getFeatureComparison", () => {
    it("lists every feature in order with Single, Bronze, Silver and Gold columns", async () => {
      const { tiers, features } = await getFeatureComparison();
      expect(tiers).toEqual([
        { tier: PLAN_TIER.PAYG, name: "Single" },
        { tier: PLAN_TIER.BRONZE, name: "Bronze" },
        { tier: PLAN_TIER.SILVER, name: "Silver" },
        { tier: PLAN_TIER.GOLD, name: "Gold" },
      ]);
      expect(features.map((f) => f.key)).toEqual(FEATURE_SEED.map((f) => f.key));
      expect(features).toHaveLength(16);
    });

    it.each([
      ["live_jobs", PLAN_TIER.PAYG, { included: true, value: "1/30 days" }],
      ["team_users", PLAN_TIER.PAYG, { included: true, value: "1" }],
      ["core_hiring", PLAN_TIER.PAYG, { included: true, value: null }],
      ["ai_assessments", PLAN_TIER.PAYG, { included: false, value: "0" }],
      ["recruitment_analytics", PLAN_TIER.PAYG, { included: true, value: "Basic" }],
      ["hr_advice", PLAN_TIER.PAYG, { included: false, value: "Paid" }],
      ["live_jobs", PLAN_TIER.GOLD, { included: true, value: "30" }],
      ["ai_assessments", PLAN_TIER.GOLD, { included: true, value: "2000" }],
      ["ai_screening", PLAN_TIER.BRONZE, { included: true, value: "Basic" }],
      ["hr_advice", PLAN_TIER.BRONZE, { included: false, value: "Paid" }],
      ["hr_library", PLAN_TIER.SILVER, { included: true, value: null }],
      ["annual_hr_review", PLAN_TIER.GOLD, { included: true, value: "Included" }],
    ])("shows %s on %s as in the pricing table", async (key, tier, cell) => {
      const { features } = await getFeatureComparison();
      expect(features.find((f) => f.key === key)?.plans[tier]).toEqual(cell);
    });
  });

  describe("updateFeature", () => {
    it("lets a platform admin switch a feature live without a release", async () => {
      await callUpdateFeature(session(ACCOUNT_TYPE_ENUMS.PLATFORM_ADMIN), "careers_page", FEATURE_STATUS.LIVE);

      const silver = plan((await getPricing()).plans, PLAN_TIER.SILVER);
      expect(keyFeature(silver, "careers_page")).toMatchObject({ status: FEATURE_STATUS.LIVE, actionable: true });
    });

    it.each([
      ["tenant admin", session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.ADMIN)],
      ["candidate", session(ACCOUNT_TYPE_ENUMS.CANDIDATE)],
    ])("refuses a %s with 403", async (_label, s) => {
      await expect(callUpdateFeature(s, "careers_page", FEATURE_STATUS.LIVE)).rejects.toMatchObject({
        httpStatusCode: 403,
      });
      expect((await Feature.findOne({ key: "careers_page" }).lean())?.status).toBe(FEATURE_STATUS.COMING_SOON);
    });

    it("returns 404 for an unknown feature", async () => {
      await expect(
        callUpdateFeature(session(ACCOUNT_TYPE_ENUMS.PLATFORM_ADMIN), "nope", FEATURE_STATUS.LIVE)
      ).rejects.toMatchObject({ httpStatusCode: 404 });
    });
  });

  describe("featureSeeder", () => {
    it("adds missing features but keeps statuses an admin changed", async () => {
      await Feature.updateOne({ key: "careers_page" }, { $set: { status: FEATURE_STATUS.LIVE } });
      await Feature.deleteOne({ key: "locations" });

      await featureSeeder();

      expect(await Feature.countDocuments()).toBe(FEATURE_SEED.length);
      expect((await Feature.findOne({ key: "careers_page" }).lean())?.status).toBe(FEATURE_STATUS.LIVE);
    });

    it("rewrites old definitions and removes retired features", async () => {
      await Feature.updateOne({ key: "live_jobs" }, { $set: { label: "Live jobs", plans: [] } });
      await Feature.create({ key: "ai_assistant", label: "AI hiring assistant", status: FEATURE_STATUS.LIVE, plans: [] });

      await featureSeeder();

      const liveJobs = await Feature.findOne({ key: "live_jobs" }).lean();
      expect(liveJobs).toMatchObject({ label: "Live vacancies", plans: [{ tier: PLAN_TIER.PAYG, value: "1/30 days" }] });
      expect(await Feature.exists({ key: "ai_assistant" })).toBeNull();
      expect(await Feature.countDocuments()).toBe(FEATURE_SEED.length);
    });
  });
});
