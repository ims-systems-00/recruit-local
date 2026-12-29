import Stripe from "stripe";
import { Types } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ACCOUNT_TYPE_ENUMS,
  BILLING_PRICE_CODE,
  CATALOGUE_PRICE_STATUS,
  ISession,
  PLAN_TIER,
  USER_ROLE_ENUMS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { FakeStripe } from "../helpers/fake-stripe";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingAddOnChange } from "../../src/models/billing-addon-change.model";
import { CataloguePrice } from "../../src/models/catalogue-price.model";
import {
  AddOnPurchaseInput,
  buyAddOn,
  previewAddOn,
  setAddOnRenewal,
} from "../../src/v1/modules/billing/addon.service";
import { CATALOGUE } from "../../src/v1/modules/billing/billing.catalogue.data";
import * as controller from "../../src/v1/modules/billing/billing.controller";
import {
  addOnPreviewBodySchema,
  addOnPurchaseBodySchema,
  addOnRenewalBodySchema,
} from "../../src/v1/modules/billing/billing.validation";
import { syncCatalogue } from "../../src/v1/modules/billing/catalogue-sync.service";
import { getEntitlements } from "../../src/v1/modules/billing/entitlement.service";
import { cancelPendingChange, changePlan } from "../../src/v1/modules/billing/plan-change.service";
import { syncSubscriptionNow } from "../../src/v1/modules/billing/subscription-sync.service";
import { cancelSubscription, getOverview } from "../../src/v1/modules/billing/subscription.service";
import { processStripeEvent } from "../../src/v1/modules/billing/webhook.service";

const SLOT = BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL;
const TERMS = "2026-12-01";
const PERIOD_START = new Date("2026-12-15T10:00:00Z");
const PERIOD_END = new Date("2027-12-15T10:00:00Z");
const MID_YEAR = new Date("2027-06-15T10:00:00Z");
const unix = (date: Date) => Math.floor(date.getTime() / 1000);

describe("add-ons", () => {
  useTestDb();

  let fake: FakeStripe;
  let tenantId: Types.ObjectId;
  let userId: Types.ObjectId;
  const deps = () => ({ stripe: fake.asStripe(), now: MID_YEAR });
  const tenant = () => tenantId.toString();
  const priceId = async (priceCode: BILLING_PRICE_CODE, version = 1) =>
    (await CataloguePrice.findOne({ priceCode, version }).lean())!.stripePriceId!;

  beforeEach(async () => {
    delete process.env.STRIPE_TAX_MODE;
    delete process.env.BILLING_TERMS_URL;
    process.env.BILLING_TERMS_VERSION = TERMS;
    fake = new FakeStripe();
    fake.now = MID_YEAR;
    fake.previewInvoice = {
      subtotal: 46800,
      total_excluding_tax: 46800,
      total_taxes: [{ amount: 9360 }],
      total: 56160,
      amount_due: 56160,
      lines: { data: [{ amount: 46800 }] },
    };
    await syncCatalogue({ stripe: fake.asStripe() });
    tenantId = new Types.ObjectId();
    userId = new Types.ObjectId();
    await BillingAccount.create({ tenantId, stripeCustomerId: "cus_1" });
  });

  const line = async (id: string, stripePriceId: string, quantity: number) => ({
    id,
    price: { id: stripePriceId },
    quantity,
    current_period_start: unix(PERIOD_START),
    current_period_end: unix(PERIOD_END),
  });

  const subscribe = async ({ slots = 0, ...overrides }: Record<string, unknown> & { slots?: number } = {}) => {
    const subscription = {
      id: "sub_1",
      object: "subscription",
      status: "active",
      collection_method: "charge_automatically",
      customer: { id: "cus_1", invoice_settings: { default_payment_method: null } },
      default_payment_method: { id: "pm_1", type: "card" },
      default_tax_rates: [],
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
          ...(slots ? [await line("si_slot", await priceId(SLOT), slots)] : []),
          await line("si_plan", await priceId(BILLING_PRICE_CODE.SILVER_ANNUAL), 1),
        ],
      },
      ...overrides,
    };
    fake.subscriptionStore.set(subscription.id, subscription);
    await syncSubscriptionNow(subscription as unknown as Stripe.Subscription);
  };

  const input = (overrides: Partial<AddOnPurchaseInput> = {}): AddOnPurchaseInput => ({
    priceCode: SLOT,
    quantity: 2,
    currentQuantity: 0,
    prorationDate: unix(MID_YEAR),
    acceptTerms: true,
    termsVersion: TERMS,
    ...overrides,
  });

  const preview = (quantity = 2) => previewAddOn(tenant(), { priceCode: SLOT, quantity }, deps());
  const buy = (overrides: Partial<AddOnPurchaseInput> = {}) =>
    buyAddOn({ tenantId: tenant(), userId: userId.toString(), input: input(overrides) }, deps());
  const keep = (quantity: number) =>
    setAddOnRenewal(
      { tenantId: tenant(), userId: userId.toString(), input: { priceCode: SLOT, quantity } },
      { stripe: fake.asStripe() }
    );
  const change = (priceCode: BILLING_PRICE_CODE) =>
    changePlan(
      {
        tenantId: tenant(),
        userId: userId.toString(),
        input: { priceCode, acceptTerms: true, termsVersion: TERMS, prorationDate: unix(MID_YEAR) },
      },
      deps()
    );
  const slotsEnding = (quantity: number) => ({
    effectiveAt: PERIOD_END.toISOString(),
    addOns: [{ priceCode: SLOT, name: "Extra Live slot", quantity }],
  });
  const liveJobLimit = async () => (await getEntitlements(tenantId, MID_YEAR)).limits.liveJobs;

  describe("preview", () => {
    it("shows today's charge, VAT included, and the new limit", async () => {
      await subscribe();

      expect(await preview()).toEqual({
        priceCode: SLOT,
        name: "Extra Live slot",
        quantity: 2,
        currentQuantity: 0,
        newLimit: 12,
        unitAmount: 46800,
        netAmount: 46800,
        taxAmount: 9360,
        amountDue: 56160,
        renewsAt: PERIOD_END.toISOString(),
        prorationDate: unix(MID_YEAR),
        terms: { version: TERMS, url: null },
      });
      expect(fake.previewParams).toEqual({
        customer: "cus_1",
        subscription: "sub_1",
        subscription_details: {
          items: [{ price: await priceId(SLOT), quantity: 2 }],
          proration_behavior: "always_invoice",
          proration_date: unix(MID_YEAR),
          default_tax_rates: [fake.taxRateStore[0].id],
        },
      });
    });

    it("changes nothing in Stripe", async () => {
      await subscribe();
      const writes = fake.mutations.length;
      await preview();
      expect(fake.mutations).toHaveLength(writes);
    });
  });

  describe("buying", () => {
    it("adds the slots to the plan and raises the limit at once", async () => {
      await subscribe();

      const result = await buy();

      expect(fake.updateParams.at(-1)).toEqual({
        items: [{ price: await priceId(SLOT), quantity: 2 }],
        proration_behavior: "always_invoice",
        proration_date: unix(MID_YEAR),
        payment_behavior: "pending_if_incomplete",
      });
      expect(result).toMatchObject({
        status: "applied",
        subscription: {
          tier: PLAN_TIER.SILVER,
          renewsAt: PERIOD_END.toISOString(),
          addOns: [{ priceCode: SLOT, name: "Extra Live slot", quantity: 2 }],
        },
      });
      expect(await liveJobLimit()).toBe(12);
    });

    it("tops up the line they already have", async () => {
      await subscribe({ slots: 3 });

      await buy({ currentQuantity: 3 });

      expect(fake.updateParams.at(-1)?.items).toEqual([{ id: "si_slot", quantity: 5 }]);
      expect(await liveJobLimit()).toBe(15);
    });

    it("keeps slots bought at an older price on that price", async () => {
      await subscribe({ slots: 1 });
      const entries = CATALOGUE.map((entry) =>
        entry.priceCode === SLOT ? { ...entry, status: CATALOGUE_PRICE_STATUS.RETIRED } : entry
      );
      const v2 = { ...CATALOGUE.find((entry) => entry.priceCode === SLOT)!, version: 2, unitAmount: 50000 };
      await syncCatalogue({ stripe: fake.asStripe(), entries: [...entries, v2] });

      const result = await buy({ currentQuantity: 1 });

      expect(fake.updateParams.at(-1)?.items).toEqual([{ price: await priceId(SLOT, 2), quantity: 2 }]);
      expect(result.subscription.addOns).toEqual([{ priceCode: SLOT, name: "Extra Live slot", quantity: 3 }]);
      expect(await liveJobLimit()).toBe(13);
    });

    it("sets the VAT rate before the charge", async () => {
      await subscribe();
      await buy();
      expect(fake.updateParams).toHaveLength(2);
      expect(fake.updateParams[0]).toEqual({ default_tax_rates: [fake.taxRateStore[0].id] });
    });

    it("leaves VAT to Stripe Tax when it's in use", async () => {
      fake.taxStatus = "active";
      await subscribe();
      await buy();
      expect(fake.updateParams).toHaveLength(1);
    });

    it("adds nothing until a declined card's invoice is paid", async () => {
      await subscribe();
      fake.declineNextPayment = true;

      const result = await buy();

      expect(result).toMatchObject({ status: "awaiting_payment", subscription: { addOns: [] } });
      expect(await liveJobLimit()).toBe(10);
    });

    it("accepts a card saved on the customer instead of the plan", async () => {
      await subscribe({
        default_payment_method: null,
        customer: { id: "cus_1", invoice_settings: { default_payment_method: { id: "pm_2", type: "card" } } },
      });
      expect((await buy()).status).toBe("applied");
    });

    it("records who bought what and the terms they accepted", async () => {
      await subscribe({ slots: 1 });
      await buy({ currentQuantity: 1 });

      const record = (await BillingAddOnChange.findOne({ tenantId }).lean())!;
      expect(record).toMatchObject({
        priceCode: SLOT,
        priceVersion: 1,
        fromQuantity: 1,
        toQuantity: 3,
        termsVersion: TERMS,
        termsAcceptedAt: MID_YEAR,
        stripeSubscriptionId: "sub_1",
      });
      expect(String(record.userId)).toBe(userId.toString());
    });
  });

  describe("refusals", () => {
    const expectRefused = async (attempt: Promise<unknown>, httpStatusCode: number) => {
      await expect(attempt).rejects.toMatchObject({ httpStatusCode });
      expect(fake.calls).not.toContain("subscriptions.update");
      expect(await BillingAddOnChange.countDocuments()).toBe(0);
    };

    it.each([
      ["unticked terms", { acceptTerms: false }, 400],
      ["out-of-date terms", { termsVersion: "2025-01-01" }, 409],
      ["a preview over 10 minutes old", { prorationDate: unix(MID_YEAR) - 11 * 60 }, 409],
      ["a plan as an add-on", { priceCode: BILLING_PRICE_CODE.GOLD_ANNUAL }, 400],
    ])("refuses %s", async (_label, overrides, status) => {
      await subscribe();
      await expectRefused(buy(overrides), status);
    });

    it.each([
      ["an overdue payment", { status: "past_due" }],
      ["a plan set to cancel", { cancel_at_period_end: true }],
      ["another change waiting for payment", { pending_update: { subscription_items: [] } }],
      ["Bacs Direct Debit", { default_payment_method: { id: "pm_1", type: "bacs_debit" } }],
      ["no saved payment method", { default_payment_method: null }],
      ["a plan paid by invoice", { collection_method: "send_invoice" }],
    ])("refuses with %s, before showing a price", async (_label, overrides) => {
      await subscribe(overrides);
      await expectRefused(preview(), 409);
      await expectRefused(buy(), 409);
    });

    it("refuses while a downgrade is scheduled", async () => {
      await subscribe();
      await change(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      await expectRefused(buy(), 409);
    });

    it("refuses without a plan", async () => {
      await expectRefused(buy(), 404);
    });

    it("doesn't buy twice when the same request is repeated", async () => {
      await subscribe();
      await buy();

      await expect(buy()).rejects.toMatchObject({ httpStatusCode: 409 });

      expect(await liveJobLimit()).toBe(12);
      expect(await BillingAddOnChange.countDocuments()).toBe(1);
    });
  });

  describe("removing at renewal", () => {
    it("keeps every slot until renewal, then only the ones asked for", async () => {
      await subscribe({ slots: 3 });

      const subscription = await keep(1);

      const [now, next] = fake.scheduleUpdateParams[0].phases;
      const slot = await priceId(SLOT);
      const tax_rates = [fake.taxRateStore[0].id];
      expect(now.end_date).toBe(unix(PERIOD_END));
      expect(now.items[1]).toEqual({ price: slot, quantity: 3, tax_rates });
      expect(next.items[1]).toEqual({ price: slot, quantity: 1, tax_rates });
      expect(next.proration_behavior).toBe("none");
      expect(subscription).toMatchObject({
        addOns: [{ priceCode: SLOT, quantity: 3 }],
        pendingAddOnRemoval: slotsEnding(2),
        pendingChange: null,
      });
      expect(await liveJobLimit()).toBe(13);
    });

    it("can remove them all", async () => {
      await subscribe({ slots: 2 });
      const subscription = await keep(0);
      expect(fake.scheduleUpdateParams[0].phases[1].items).toHaveLength(1);
      expect(subscription.pendingAddOnRemoval).toEqual(slotsEnding(2));
    });

    it("is undone by keeping them all", async () => {
      await subscribe({ slots: 3 });
      await keep(1);

      const subscription = await keep(3);

      expect(subscription.pendingAddOnRemoval).toBeNull();
      expect([...fake.scheduleStore.values()][0].status).toBe("released");
    });

    it("does nothing when repeated", async () => {
      await subscribe({ slots: 3 });
      await keep(1);
      await keep(1);
      expect(fake.scheduleUpdateParams).toHaveLength(1);
      expect(await BillingAddOnChange.countDocuments()).toBe(1);
    });

    it("gives up the newest price first", async () => {
      await subscribe({ slots: 1 });
      const v2 = await CataloguePrice.create({
        ...(await CataloguePrice.findOne({ priceCode: SLOT }, { _id: 0 }).lean()),
        version: 2,
        status: CATALOGUE_PRICE_STATUS.RETIRED,
        stripePriceId: "price_slot_v2",
      });
      fake.subscriptionStore.get("sub_1")!.items.data.push(await line("si_slot_2", v2.stripePriceId!, 2));

      await keep(2);

      const [, ...slots] = fake.scheduleUpdateParams[0].phases[1].items;
      expect(slots).toMatchObject([
        { price: await priceId(SLOT), quantity: 1 },
        { price: "price_slot_v2", quantity: 1 },
      ]);
    });

    it("records who removed what", async () => {
      await subscribe({ slots: 3 });
      await keep(1);
      expect(await BillingAddOnChange.findOne({ tenantId }).lean()).toMatchObject({
        fromQuantity: 3,
        toQuantity: 1,
        effectiveAt: PERIOD_END,
        termsVersion: null,
      });
    });

    it("stops being pending once it has happened, though Stripe keeps the schedule", async () => {
      await subscribe({ slots: 3 });
      await keep(1);
      const stored = fake.subscriptionStore.get("sub_1")!;
      for (const item of stored.items.data) {
        item.current_period_start = unix(PERIOD_END);
        item.current_period_end = unix(new Date("2028-12-15T10:00:00Z"));
        if (item.id === "si_slot") item.quantity = 1;
      }

      await syncSubscriptionNow(await fake.asStripe().subscriptions.retrieve("sub_1", { expand: ["schedule"] }));

      expect((await getOverview(tenant())).subscription).toMatchObject({
        addOns: [{ quantity: 1 }],
        pendingAddOnRemoval: null,
        pendingChange: null,
      });
    });

    it("is dropped by cancelling the plan", async () => {
      await subscribe({ slots: 3 });
      await keep(1);

      const result = await cancelSubscription(tenant(), null, deps());

      expect(result).toMatchObject({
        droppedPendingChange: false,
        subscription: { pendingAddOnRemoval: null, cancelAtPeriodEnd: true },
      });
    });

    it.each([
      ["more than they have", { slots: 2 }, 400],
      ["an overdue payment", { slots: 3, status: "past_due" }, 409],
      ["a plan set to cancel", { slots: 3, cancel_at_period_end: true }, 409],
      ["a change waiting for payment", { slots: 3, pending_update: { subscription_items: [] } }, 409],
    ])("refuses with %s", async (_label, overrides, httpStatusCode) => {
      await subscribe(overrides);
      await expect(keep(overrides.slots === 2 ? 3 : 1)).rejects.toMatchObject({ httpStatusCode });
      expect(fake.calls).not.toContain("subscriptionSchedules.create");
    });

    it("blocks buying until it's undone", async () => {
      await subscribe({ slots: 3 });
      await keep(1);
      await expect(buy({ currentQuantity: 3 })).rejects.toMatchObject({ httpStatusCode: 409 });
    });
  });

  describe("next payment", () => {
    const nextPayment = async () => (await getOverview(tenant())).nextPayment;

    it("adds the slots to the plan, VAT included", async () => {
      await subscribe({ slots: 3 });
      expect(await nextPayment()).toEqual({ netAmount: 379200, taxAmount: 75840, grossAmount: 455040 });
    });

    it("leaves out slots that end at renewal", async () => {
      await subscribe({ slots: 3 });
      await keep(1);
      expect(await nextPayment()).toMatchObject({ netAmount: 285600 });
    });

    it("follows a scheduled downgrade and a removal together", async () => {
      await subscribe({ slots: 3 });
      await change(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      await keep(1);
      expect(await nextPayment()).toMatchObject({ netAmount: 165600 });
    });

    it("charges older slots at the price they were bought at", async () => {
      await subscribe({ slots: 1 });
      const v2 = await CataloguePrice.create({
        ...(await CataloguePrice.findOne({ priceCode: SLOT }, { _id: 0 }).lean()),
        version: 2,
        unitAmount: 50000,
        status: CATALOGUE_PRICE_STATUS.RETIRED,
        stripePriceId: "price_slot_v2",
      });
      const stored = fake.subscriptionStore.get("sub_1")!;
      stored.items.data.push(await line("si_slot_2", v2.stripePriceId!, 2));
      await syncSubscriptionNow(stored as unknown as Stripe.Subscription);
      expect(await nextPayment()).toMatchObject({ netAmount: 238800 + 46800 + 2 * 50000 });
    });

    it("is nothing once the plan is set to cancel", async () => {
      await subscribe({ slots: 3, cancel_at_period_end: true });
      expect(await nextPayment()).toBeNull();
    });

    it("is nothing without a plan", async () => {
      expect(await nextPayment()).toBeNull();
    });
  });

  describe("together with plan changes", () => {
    it("keeps the removal when a scheduled downgrade is called off", async () => {
      await subscribe({ slots: 3 });
      await keep(1);
      await change(BILLING_PRICE_CODE.BRONZE_ANNUAL);

      const subscription = await cancelPendingChange(tenant(), deps());

      expect(subscription).toMatchObject({ pendingChange: null, pendingAddOnRemoval: slotsEnding(2) });
    });

    it("keeps the downgrade when the removal is undone", async () => {
      await subscribe({ slots: 3 });
      await change(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      await keep(1);

      const subscription = await keep(3);

      expect(subscription).toMatchObject({ pendingChange: { tier: PLAN_TIER.BRONZE }, pendingAddOnRemoval: null });
    });

    const upgradeExpired = async () => {
      fake.subscriptionStore.get("sub_1")!.pending_update = null;
      const event = {
        id: `evt_${new Types.ObjectId()}`,
        type: "customer.subscription.pending_update_expired",
        created: unix(new Date()),
        livemode: false,
        data: { object: { id: "sub_1" } },
      } as unknown as Stripe.Event;
      await processStripeEvent(event, { stripe: fake.asStripe(), now: new Date() });
      return (await getOverview(tenant())).subscription;
    };

    it("puts both back when an upgrade is never paid", async () => {
      await subscribe({ slots: 3 });
      await keep(1);
      await change(BILLING_PRICE_CODE.BRONZE_ANNUAL);
      fake.declineNextPayment = true;
      expect((await change(BILLING_PRICE_CODE.GOLD_ANNUAL)).status).toBe("awaiting_payment");

      expect(await upgradeExpired()).toMatchObject({
        tier: PLAN_TIER.SILVER,
        pendingChange: { tier: PLAN_TIER.BRONZE },
        pendingAddOnRemoval: slotsEnding(2),
      });
    });

    it("still applies the removal when the upgrade is retried after a decline", async () => {
      await subscribe({ slots: 3 });
      await keep(1);
      fake.declineNextPayment = true;
      await change(BILLING_PRICE_CODE.GOLD_ANNUAL);

      const result = await change(BILLING_PRICE_CODE.GOLD_ANNUAL);

      expect(result).toMatchObject({ status: "applied", subscription: { addOns: [{ quantity: 1 }] } });
      expect((await upgradeExpired())?.pendingChange).toBeNull();
    });

    it("puts the removal back when Stripe refuses the upgrade", async () => {
      await subscribe({ slots: 3 });
      await keep(1);
      const { update } = fake.subscriptions;
      fake.subscriptions.update = async () => {
        throw new Error("Not supported");
      };

      await expect(change(BILLING_PRICE_CODE.GOLD_ANNUAL)).rejects.toThrow("Not supported");
      fake.subscriptions.update = update;

      expect((await upgradeExpired())?.pendingAddOnRemoval).toEqual(slotsEnding(2));
    });
  });

  describe("validation", () => {
    it.each([1, 10])("accepts %i at a time", (quantity) => {
      expect(addOnPreviewBodySchema.validate({ priceCode: SLOT, quantity }).error).toBeUndefined();
      expect(addOnPurchaseBodySchema.validate(input({ quantity })).error).toBeUndefined();
    });

    it.each([0, 11, 1.5])("refuses %d at a time", (quantity) => {
      expect(addOnPreviewBodySchema.validate({ priceCode: SLOT, quantity }).error).toBeDefined();
      expect(addOnPurchaseBodySchema.validate(input({ quantity })).error).toBeDefined();
    });

    it("lets a removal keep none, but not fewer", () => {
      expect(addOnRenewalBodySchema.validate({ priceCode: SLOT, quantity: 0 }).error).toBeUndefined();
      expect(addOnRenewalBodySchema.validate({ priceCode: SLOT, quantity: -1 }).error).toBeDefined();
    });

    it("refuses anything that isn't an add-on", () => {
      const body = { priceCode: BILLING_PRICE_CODE.AI_ASSESSMENTS_100, quantity: 1 };
      expect(addOnPreviewBodySchema.validate(body).error).toBeDefined();
    });
  });

  describe("permissions", () => {
    const member: () => ISession = () => ({
      user: { _id: userId.toString(), type: ACCOUNT_TYPE_ENUMS.EMPLOYER, role: USER_ROLE_ENUMS.MEMBER },
      tenantId: tenant(),
    });

    it.each([
      ["preview an add-on", controller.addOnPreview],
      ["buy an add-on", controller.buyAddOn],
      ["change what renews", controller.setAddOnRenewal],
    ])("doesn't let a tenant member %s", async (_label, handler) => {
      const request = { req: { session: member(), body: input(), params: {} } } as never;
      await expect(handler(request)).rejects.toMatchObject({ httpStatusCode: 403 });
    });
  });
});
