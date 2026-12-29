import Stripe from "stripe";
import { Types } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ACCOUNT_TYPE_ENUMS,
  BILLING_PRICE_CODE,
  ISession,
  PLAN_CHANGE_KIND,
  PLAN_TIER,
  USER_ROLE_ENUMS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { FakeStripe } from "../helpers/fake-stripe";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingPlanChange } from "../../src/models/billing-plan-change.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { CataloguePrice } from "../../src/models/catalogue-price.model";
import { syncCatalogue } from "../../src/v1/modules/billing/catalogue-sync.service";
import { syncSubscriptionNow } from "../../src/v1/modules/billing/subscription-sync.service";
import { getOverview } from "../../src/v1/modules/billing/subscription.service";
import {
  cancelPendingChange,
  changePlan,
  PlanChangeInput,
  previewPlanChange,
} from "../../src/v1/modules/billing/plan-change.service";
import { processStripeEvent } from "../../src/v1/modules/billing/webhook.service";
import * as controller from "../../src/v1/modules/billing/billing.controller";

const TERMS = "2026-12-01";
const PERIOD_START = new Date("2026-12-15T10:00:00Z");
const PERIOD_END = new Date("2027-12-15T10:00:00Z");
const MID_YEAR = new Date("2027-06-15T10:00:00Z");
const YEAR_AFTER_MID = new Date("2028-06-15T10:00:00Z");
const unix = (date: Date) => Math.floor(date.getTime() / 1000);

describe("plan changes", () => {
  useTestDb();

  let fake: FakeStripe;
  let tenantId: Types.ObjectId;
  let userId: Types.ObjectId;
  const deps = () => ({ stripe: fake.asStripe(), now: MID_YEAR });
  const tenant = () => tenantId.toString();
  const priceId = async (priceCode: BILLING_PRICE_CODE) =>
    (await CataloguePrice.findOne({ priceCode }).lean())!.stripePriceId!;

  beforeEach(async () => {
    delete process.env.STRIPE_TAX_MODE;
    process.env.BILLING_TERMS_VERSION = TERMS;
    fake = new FakeStripe();
    fake.now = MID_YEAR;
    await syncCatalogue({ stripe: fake.asStripe() });
    tenantId = new Types.ObjectId();
    userId = new Types.ObjectId();
    await BillingAccount.create({ tenantId, stripeCustomerId: "cus_1" });
  });

  const subscribe = async (
    priceCode: BILLING_PRICE_CODE,
    overrides: Record<string, unknown> = {},
    periodEnd = PERIOD_END
  ) => {
    const subscription = {
      id: "sub_1",
      object: "subscription",
      status: "active",
      customer: "cus_1",
      metadata: { tenantId: tenant() },
      cancel_at_period_end: false,
      cancel_at: null,
      canceled_at: null,
      ended_at: null,
      schedule: null,
      pending_update: null,
      items: {
        object: "list",
        data: [
          {
            id: "si_1",
            price: { id: await priceId(priceCode) },
            current_period_start: unix(PERIOD_START),
            current_period_end: unix(periodEnd),
          },
        ],
      },
      ...overrides,
    };
    fake.subscriptionStore.set(subscription.id, subscription);
    await syncSubscriptionNow(subscription as unknown as Stripe.Subscription);
  };

  const input = (priceCode: BILLING_PRICE_CODE, overrides: Partial<PlanChangeInput> = {}): PlanChangeInput => ({
    priceCode,
    acceptTerms: true,
    termsVersion: TERMS,
    prorationDate: unix(MID_YEAR),
    ...overrides,
  });

  const change = (priceCode: BILLING_PRICE_CODE, overrides: Partial<PlanChangeInput> = {}) =>
    changePlan({ tenantId: tenant(), userId: userId.toString(), input: input(priceCode, overrides) }, deps());

  const subscriptionDoc = () => BillingSubscription.findOne({ stripeSubscriptionId: "sub_1" }).lean();

  describe("upgrade", () => {
    beforeEach(() => {
      fake.previewInvoice = {
        subtotal: 500000,
        total_excluding_tax: 500000,
        total_taxes: [{ amount: 100000 }],
        total: 600000,
        amount_due: 600000,
        lines: { data: [{ amount: -98800 }, { amount: 598800 }] },
      };
    });

    it("previews the prorated charge for a new 12-month year", async () => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL);

      const preview = await previewPlanChange(tenant(), BILLING_PRICE_CODE.GOLD_ANNUAL, deps());

      expect(preview).toMatchObject({
        kind: PLAN_CHANGE_KIND.UPGRADE,
        from: { tier: PLAN_TIER.BRONZE, name: "Bronze" },
        to: { tier: PLAN_TIER.GOLD, name: "Gold", priceCode: BILLING_PRICE_CODE.GOLD_ANNUAL },
        effectiveAt: MID_YEAR.toISOString(),
        renewsAt: YEAR_AFTER_MID.toISOString(),
        commitmentEndAt: YEAR_AFTER_MID.toISOString(),
        creditAmount: 98800,
        netAmount: 500000,
        taxAmount: 100000,
        amountDue: 600000,
        prorationDate: unix(MID_YEAR),
      });
      expect(fake.previewParams).toEqual({
        customer: "cus_1",
        subscription: "sub_1",
        subscription_details: {
          items: [{ id: "si_1", price: await priceId(BILLING_PRICE_CODE.GOLD_ANNUAL) }],
          billing_cycle_anchor: { type: "now" },
          proration_behavior: "always_invoice",
        },
      });
    });

    it("applies at once and restarts Gold's 12-month commitment from the upgrade", async () => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL);

      const result = await change(BILLING_PRICE_CODE.GOLD_ANNUAL);

      expect(fake.updateParams.at(-1)).toMatchObject({
        billing_cycle_anchor: { type: "now" },
        proration_behavior: "always_invoice",
        payment_behavior: "pending_if_incomplete",
      });
      expect(fake.updateParams.at(-1)).not.toHaveProperty("proration_date");
      expect(result).toMatchObject({ kind: PLAN_CHANGE_KIND.UPGRADE, status: "applied" });
      expect(result.subscription).toMatchObject({
        tier: PLAN_TIER.GOLD,
        currentPeriodStart: MID_YEAR.toISOString(),
        renewsAt: YEAR_AFTER_MID.toISOString(),
        commitmentEndAt: YEAR_AFTER_MID.toISOString(),
      });
    });

    it("keeps the old plan until the upgrade invoice is paid", async () => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      fake.declineNextPayment = true;

      const result = await change(BILLING_PRICE_CODE.GOLD_ANNUAL);

      expect(result.status).toBe("awaiting_payment");
      expect(result.subscription.tier).toBe(PLAN_TIER.BRONZE);
      expect((await getOverview(tenant())).entitlements.tier).toBe(PLAN_TIER.BRONZE);
    });

    it("refuses a preview that's over 10 minutes old", async () => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      await expect(
        change(BILLING_PRICE_CODE.GOLD_ANNUAL, { prorationDate: unix(MID_YEAR) - 11 * 60 })
      ).rejects.toMatchObject({ httpStatusCode: 409 });
      expect(fake.calls).not.toContain("subscriptions.update");
    });

    it("accepts a preview made a few minutes ago", async () => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      const result = await change(BILLING_PRICE_CODE.GOLD_ANNUAL, { prorationDate: unix(MID_YEAR) - 9 * 60 });
      expect(result.status).toBe("applied");
    });

    it("replaces a scheduled downgrade", async () => {
      await subscribe(BILLING_PRICE_CODE.SILVER_ANNUAL);
      await change(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      expect((await subscriptionDoc())?.pendingChange?.tier).toBe(PLAN_TIER.BRONZE);

      const result = await change(BILLING_PRICE_CODE.GOLD_ANNUAL);

      expect(fake.calls).toContain("subscriptionSchedules.release");
      expect(result.subscription).toMatchObject({ tier: PLAN_TIER.GOLD, pendingChange: null });
    });

    it("records who changed what and the terms they accepted", async () => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      await change(BILLING_PRICE_CODE.GOLD_ANNUAL);

      const record = (await BillingPlanChange.findOne({ tenantId }).lean())!;
      expect(record).toMatchObject({
        kind: PLAN_CHANGE_KIND.UPGRADE,
        fromTier: PLAN_TIER.BRONZE,
        toTier: PLAN_TIER.GOLD,
        termsVersion: TERMS,
        termsAcceptedAt: MID_YEAR,
        effectiveAt: MID_YEAR,
      });
      expect(String(record.userId)).toBe(userId.toString());
    });
  });

  describe("downgrade", () => {
    it("previews the change for renewal with nothing to pay now", async () => {
      await subscribe(BILLING_PRICE_CODE.GOLD_ANNUAL);

      const preview = await previewPlanChange(tenant(), BILLING_PRICE_CODE.SILVER_ANNUAL, deps());

      expect(preview).toMatchObject({
        kind: PLAN_CHANGE_KIND.DOWNGRADE,
        effectiveAt: PERIOD_END.toISOString(),
        amountDue: 0,
        prorationDate: null,
      });
      expect(fake.calls).not.toContain("invoices.createPreview");
    });

    it("schedules the lower plan for renewal and keeps Gold until then", async () => {
      await subscribe(BILLING_PRICE_CODE.GOLD_ANNUAL);

      const result = await change(BILLING_PRICE_CODE.SILVER_ANNUAL, { prorationDate: null });

      const [update] = fake.scheduleUpdateParams;
      expect(update.end_behavior).toBe("release");
      expect(update.phases[0]).toMatchObject({
        start_date: unix(PERIOD_START),
        end_date: unix(PERIOD_END),
        items: [{ price: await priceId(BILLING_PRICE_CODE.GOLD_ANNUAL), quantity: 1 }],
      });
      expect(update.phases[1]).toMatchObject({
        items: [{ price: await priceId(BILLING_PRICE_CODE.SILVER_ANNUAL), quantity: 1 }],
        duration: { interval: "year", interval_count: 1 },
      });

      expect(result).toMatchObject({ kind: PLAN_CHANGE_KIND.DOWNGRADE, status: "scheduled" });
      expect(result.subscription).toMatchObject({
        tier: PLAN_TIER.GOLD,
        pendingChange: { tier: PLAN_TIER.SILVER, name: "Silver", effectiveAt: PERIOD_END.toISOString() },
      });
    });

    it("never lets a Gold downgrade land before the commitment ends", async () => {
      const oneMonthIn = new Date("2027-01-15T10:00:00Z");
      await subscribe(BILLING_PRICE_CODE.GOLD_ANNUAL, {}, oneMonthIn);

      const result = await change(BILLING_PRICE_CODE.BRONZE_ANNUAL, { prorationDate: null });

      expect(fake.scheduleUpdateParams[0].phases[0].end_date).toBe(unix(PERIOD_END));
      expect(result.subscription.pendingChange?.effectiveAt).toBe(PERIOD_END.toISOString());
    });

    it("can be called off before renewal", async () => {
      await subscribe(BILLING_PRICE_CODE.GOLD_ANNUAL);
      await change(BILLING_PRICE_CODE.SILVER_ANNUAL, { prorationDate: null });

      const subscription = await cancelPendingChange(tenant(), deps());

      expect(subscription.pendingChange).toBeNull();
      expect([...fake.scheduleStore.values()][0].status).toBe("released");
    });

    it("survives a later webhook, because the sync reads the schedule", async () => {
      await subscribe(BILLING_PRICE_CODE.GOLD_ANNUAL);
      await change(BILLING_PRICE_CODE.SILVER_ANNUAL, { prorationDate: null });

      const event = {
        id: "evt_later",
        type: "customer.subscription.updated",
        created: unix(new Date()),
        livemode: false,
        data: { object: { id: "sub_1" } },
      } as unknown as Stripe.Event;
      await processStripeEvent(event, { stripe: fake.asStripe(), now: new Date() });

      expect((await subscriptionDoc())?.pendingChange?.tier).toBe(PLAN_TIER.SILVER);
    });
  });

  describe("with extra live slots", () => {
    const SLOT = BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL;

    // the slot line comes first, since Stripe doesn't promise an order
    const subscribeWithSlots = async (priceCode: BILLING_PRICE_CODE, quantity: number) => {
      const line = { current_period_start: unix(PERIOD_START), current_period_end: unix(PERIOD_END) };
      await subscribe(priceCode, {
        items: {
          object: "list",
          data: [
            { id: "si_slot", price: { id: await priceId(SLOT) }, quantity, ...line },
            { id: "si_plan", price: { id: await priceId(priceCode) }, quantity: 1, ...line },
          ],
        },
      });
    };

    const planRemoval = async (priceCode: BILLING_PRICE_CODE, from: number, to: number) => {
      const plan = { price: await priceId(priceCode), quantity: 1 };
      const slot = await priceId(SLOT);
      fake.scheduleStore.set("sub_sched_slots", {
        id: "sub_sched_slots",
        status: "active",
        phases: [
          {
            start_date: unix(PERIOD_START),
            end_date: unix(PERIOD_END),
            items: [plan, { price: slot, quantity: from }],
          },
          { start_date: unix(PERIOD_END), items: to > 0 ? [plan, { price: slot, quantity: to }] : [plan] },
        ],
      });
      fake.subscriptionStore.get("sub_1")!.schedule = "sub_sched_slots";
    };

    it("upgrades the plan line and leaves the slots alone", async () => {
      await subscribeWithSlots(BILLING_PRICE_CODE.BRONZE_ANNUAL, 2);

      const preview = await previewPlanChange(tenant(), BILLING_PRICE_CODE.GOLD_ANNUAL, deps());
      const result = await change(BILLING_PRICE_CODE.GOLD_ANNUAL);

      const items = [{ id: "si_plan", price: await priceId(BILLING_PRICE_CODE.GOLD_ANNUAL) }];
      expect(preview.addOns).toEqual([{ priceCode: SLOT, name: "Extra Live slot", quantity: 2 }]);
      expect(fake.previewParams?.subscription_details.items).toEqual(items);
      expect(fake.updateParams.at(-1)?.items).toEqual(items);
      expect(result.subscription.tier).toBe(PLAN_TIER.GOLD);
      expect((await getOverview(tenant())).entitlements.limits.liveJobs).toBe(32);
    });

    it.each([
      ["some", 1, 31, [{ priceCode: SLOT, name: "Extra Live slot", quantity: 1 }]],
      ["all", 0, 30, []],
    ])("applies a planned removal of %s slots when upgrading", async (_label, left, limit, addOns) => {
      await subscribeWithSlots(BILLING_PRICE_CODE.SILVER_ANNUAL, 3);
      await planRemoval(BILLING_PRICE_CODE.SILVER_ANNUAL, 3, left);

      const preview = await previewPlanChange(tenant(), BILLING_PRICE_CODE.GOLD_ANNUAL, deps());
      await change(BILLING_PRICE_CODE.GOLD_ANNUAL);

      const items = [
        { id: "si_plan", price: await priceId(BILLING_PRICE_CODE.GOLD_ANNUAL) },
        { id: "si_slot", quantity: left },
      ];
      expect(preview.addOns).toEqual(addOns);
      expect(fake.previewParams?.subscription_details.items).toEqual(items);
      expect(fake.updateParams.at(-1)?.items).toEqual(items);
      expect((await getOverview(tenant())).entitlements.limits.liveJobs).toBe(limit);
    });

    it("keeps the slots now and after a downgrade, with VAT on every line", async () => {
      await subscribeWithSlots(BILLING_PRICE_CODE.GOLD_ANNUAL, 2);

      const preview = await previewPlanChange(tenant(), BILLING_PRICE_CODE.SILVER_ANNUAL, deps());
      const result = await change(BILLING_PRICE_CODE.SILVER_ANNUAL, { prorationDate: null });

      const tax_rates = [fake.taxRateStore[0].id];
      const slots = { price: await priceId(SLOT), quantity: 2, tax_rates };
      const [now, next] = fake.scheduleUpdateParams[0].phases;
      expect(now.items).toEqual([
        { price: await priceId(BILLING_PRICE_CODE.GOLD_ANNUAL), quantity: 1, tax_rates },
        slots,
      ]);
      expect(next.items).toEqual([
        { price: await priceId(BILLING_PRICE_CODE.SILVER_ANNUAL), quantity: 1, tax_rates },
        slots,
      ]);
      expect(preview.addOns).toEqual([{ priceCode: SLOT, name: "Extra Live slot", quantity: 2 }]);
      expect(result.subscription).toMatchObject({
        tier: PLAN_TIER.GOLD,
        pendingChange: { tier: PLAN_TIER.SILVER },
      });
    });

    it("keeps a planned removal when a downgrade is scheduled on top", async () => {
      await subscribeWithSlots(BILLING_PRICE_CODE.GOLD_ANNUAL, 3);
      await planRemoval(BILLING_PRICE_CODE.GOLD_ANNUAL, 3, 1);

      await change(BILLING_PRICE_CODE.SILVER_ANNUAL, { prorationDate: null });

      const slot = await priceId(SLOT);
      const [now, next] = fake.scheduleUpdateParams[0].phases;
      expect(now.items[1]).toMatchObject({ price: slot, quantity: 3 });
      expect(next.items[1]).toMatchObject({ price: slot, quantity: 1 });
    });
  });

  describe("refusals", () => {
    it.each([
      ["unticked terms", { acceptTerms: false }, 400],
      ["out-of-date terms", { termsVersion: "2025-01-01" }, 409],
    ])("refuses %s", async (_label, overrides, status) => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      await expect(change(BILLING_PRICE_CODE.GOLD_ANNUAL, overrides)).rejects.toMatchObject({ httpStatusCode: status });
      expect(fake.calls).not.toContain("subscriptions.update");
    });

    it("refuses the plan they're already on", async () => {
      await subscribe(BILLING_PRICE_CODE.SILVER_ANNUAL);
      await expect(change(BILLING_PRICE_CODE.SILVER_ANNUAL)).rejects.toMatchObject({ httpStatusCode: 400 });
    });

    it("refuses while a payment is overdue", async () => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL, { status: "past_due" });
      await expect(change(BILLING_PRICE_CODE.GOLD_ANNUAL)).rejects.toMatchObject({ httpStatusCode: 409 });
    });

    it("refuses while the plan is set to cancel", async () => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL, { cancel_at_period_end: true });
      await expect(change(BILLING_PRICE_CODE.GOLD_ANNUAL)).rejects.toMatchObject({ httpStatusCode: 409 });
    });

    it("refuses without a plan", async () => {
      await expect(change(BILLING_PRICE_CODE.GOLD_ANNUAL)).rejects.toMatchObject({ httpStatusCode: 404 });
    });

    it("refuses the Single pass as a plan", async () => {
      await subscribe(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      await expect(previewPlanChange(tenant(), BILLING_PRICE_CODE.ADVERT, deps())).rejects.toMatchObject({
        httpStatusCode: 400,
      });
    });
  });

  describe("permissions", () => {
    const member: () => ISession = () => ({
      user: { _id: userId.toString(), type: ACCOUNT_TYPE_ENUMS.EMPLOYER, role: USER_ROLE_ENUMS.MEMBER },
      tenantId: tenant(),
    });
    const request = (body: object) => ({ req: { session: member(), body, params: {} } }) as never;

    it.each([
      ["preview a change", controller.planChangePreview],
      ["change plan", controller.changePlan],
      ["call off a scheduled change", controller.cancelPendingChange],
    ])("doesn't let a tenant member %s", async (_label, handler) => {
      await expect(handler(request(input(BILLING_PRICE_CODE.GOLD_ANNUAL)))).rejects.toMatchObject({
        httpStatusCode: 403,
      });
    });
  });
});
