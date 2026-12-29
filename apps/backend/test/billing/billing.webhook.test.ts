import http from "http";
import { AddressInfo } from "net";
import express from "express";
import Stripe from "stripe";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  CHECKOUT_STATUS,
  ENTITLEMENT_ACCESS,
  PAYMENT_STATUS,
  PAYMENT_TYPE,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { FakeStripe } from "../helpers/fake-stripe";
import { logger } from "../../src/common/helper/logger";
import { globalErrorHandler } from "../../src/common/helper/errors/global-error-handler";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingAssessmentPack } from "../../src/models/billing-assessment-pack.model";
import { BillingCheckout } from "../../src/models/billing-checkout.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { CataloguePrice } from "../../src/models/catalogue-price.model";
import { StripeEvent } from "../../src/models/stripe-event.model";
import { Payment } from "../../src/models/payment.model";
import { syncCatalogue } from "../../src/v1/modules/billing/catalogue-sync.service";
import { createStripeWebhookHandler } from "../../src/v1/modules/billing/webhook.controller";
import { processStripeEvent, WebhookDeps } from "../../src/v1/modules/billing/webhook.service";
import { getEntitlements } from "../../src/v1/modules/billing/entitlement.service";

const SECRET = "whsec_test_secret";
const PERIOD_START = new Date("2026-12-15T10:00:00Z");
const PERIOD_END = new Date("2027-12-15T10:00:00Z");
const unix = (date: Date) => Math.floor(date.getTime() / 1000);

describe("Stripe webhook", () => {
  useTestDb();

  const deps: WebhookDeps = {};
  let server: http.Server;
  let baseUrl: string;
  let fake: FakeStripe;
  let tenantId: Types.ObjectId;
  let eventSeq = 0;

  beforeAll(async () => {
    const app = express();
    app.post("/webhook", express.raw({ type: "application/json" }), createStripeWebhookHandler(deps));
    app.use(globalErrorHandler);
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  beforeEach(async () => {
    process.env.STRIPE_WEBHOOK_SECRET = SECRET;
    delete process.env.STRIPE_TAX_MODE;
    fake = new FakeStripe();
    deps.stripe = fake.asStripe();
    await syncCatalogue({ stripe: fake.asStripe() });
    tenantId = new Types.ObjectId();
  });

  const priceIdFor = async (priceCode: BILLING_PRICE_CODE) =>
    (await CataloguePrice.findOne({ priceCode }).lean())!.stripePriceId!;

  const putSubscription = async (
    overrides: Record<string, unknown> = {},
    priceCode = BILLING_PRICE_CODE.SILVER_ANNUAL
  ) => {
    const subscription = {
      id: "sub_1",
      object: "subscription",
      status: "active",
      customer: "cus_1",
      metadata: { tenantId: tenantId.toString() },
      cancel_at_period_end: false,
      cancel_at: null,
      canceled_at: null,
      ended_at: null,
      items: {
        object: "list",
        data: [
          {
            id: "si_1",
            price: { id: await priceIdFor(priceCode) },
            current_period_start: unix(PERIOD_START),
            current_period_end: unix(PERIOD_END),
          },
        ],
      },
      ...overrides,
    };
    fake.subscriptionStore.set(subscription.id, subscription);
    return subscription;
  };

  const event = (type: string, object: Record<string, unknown>, id = `evt_${++eventSeq}`) =>
    ({
      id,
      object: "event",
      type,
      api_version: "2026-11-18.endive",
      created: unix(new Date()),
      livemode: false,
      data: { object },
    }) as unknown as Stripe.Event;

  const checkoutCompleted = (overrides: Record<string, unknown> = {}) =>
    event("checkout.session.completed", {
      id: "cs_test_1",
      object: "checkout.session",
      mode: "subscription",
      subscription: "sub_1",
      payment_status: "paid",
      client_reference_id: tenantId.toString(),
      ...overrides,
    });

  const send = async (
    payloadEvent: Stripe.Event,
    { secret = SECRET, timestamp = unix(new Date()), body = "" } = {}
  ) => {
    const payload = JSON.stringify(payloadEvent);
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp });
    const response = await fetch(`${baseUrl}/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "stripe-signature": signature },
      body: body || payload,
    });
    return { status: response.status, body: await response.json() };
  };

  const subscriptionDoc = () => BillingSubscription.findOne({ stripeSubscriptionId: "sub_1" }).lean();

  describe("signature", () => {
    it("rejects a signature made with the wrong secret", async () => {
      const result = await send(checkoutCompleted(), { secret: "whsec_wrong" });
      expect(result.status).toBe(400);
      expect(await StripeEvent.countDocuments()).toBe(0);
    });

    it("rejects a replayed event signed over five minutes ago", async () => {
      await putSubscription();
      const result = await send(checkoutCompleted(), { timestamp: unix(new Date()) - 600 });
      expect(result.status).toBe(400);
      expect(await subscriptionDoc()).toBeNull();
    });

    it("rejects a body that doesn't match its signature", async () => {
      const tampered = JSON.stringify(checkoutCompleted({ id: "cs_test_other" }));
      const result = await send(checkoutCompleted(), { body: tampered });
      expect(result.status).toBe(400);
    });

    it("rejects a request with no signature header", async () => {
      const response = await fetch(`${baseUrl}/webhook`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(checkoutCompleted()),
      });
      expect(response.status).toBe(400);
    });

    it("fails with 500 when the webhook secret isn't configured", async () => {
      const payload = checkoutCompleted();
      const signature = Stripe.webhooks.generateTestHeaderString({ payload: JSON.stringify(payload), secret: SECRET });
      delete process.env.STRIPE_WEBHOOK_SECRET;
      const response = await fetch(`${baseUrl}/webhook`, {
        method: "POST",
        headers: { "content-type": "application/json", "stripe-signature": signature },
        body: JSON.stringify(payload),
      });
      expect(response.status).toBe(500);
    });
  });

  describe("checkout.session.expired", () => {
    const checkoutRecord = (stripeSessionId: string, status: CHECKOUT_STATUS) =>
      BillingCheckout.create({
        tenantId,
        userId: new Types.ObjectId(),
        priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
        priceVersion: 1,
        cataloguePriceId: new Types.ObjectId(),
        termsVersion: "2026-12-01",
        termsAcceptedAt: new Date(),
        stripeSessionId,
        status,
      });

    it("marks an abandoned checkout as expired", async () => {
      await checkoutRecord("cs_test_1", CHECKOUT_STATUS.OPEN);
      await send(event("checkout.session.expired", { id: "cs_test_1", object: "checkout.session" }));
      expect((await BillingCheckout.findOne({ stripeSessionId: "cs_test_1" }).lean())?.status).toBe(
        CHECKOUT_STATUS.EXPIRED
      );
    });

    it("leaves a completed checkout alone", async () => {
      await checkoutRecord("cs_test_1", CHECKOUT_STATUS.COMPLETED);
      await send(event("checkout.session.expired", { id: "cs_test_1", object: "checkout.session" }));
      expect((await BillingCheckout.findOne({ stripeSessionId: "cs_test_1" }).lean())?.status).toBe(
        CHECKOUT_STATUS.COMPLETED
      );
    });
  });

  describe("checkout.session.completed", () => {
    it("records Silver annual and completes the checkout", async () => {
      await BillingCheckout.create({
        tenantId,
        userId: new Types.ObjectId(),
        priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
        priceVersion: 1,
        cataloguePriceId: new Types.ObjectId(),
        termsVersion: "2026-12-01",
        termsAcceptedAt: new Date(),
        stripeSessionId: "cs_test_1",
      });
      await putSubscription();

      const result = await send(checkoutCompleted());

      expect(result).toEqual({ status: 200, body: { received: true, outcome: "processed" } });
      expect(await subscriptionDoc()).toMatchObject({
        tier: PLAN_TIER.SILVER,
        priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
        priceVersion: 1,
        interval: BILLING_INTERVAL.YEAR,
        status: SUBSCRIPTION_STATUS.ACTIVE,
        currentPeriodStart: PERIOD_START,
        currentPeriodEnd: PERIOD_END,
        stripeCustomerId: "cus_1",
      });
      expect(String((await subscriptionDoc())!.tenantId)).toBe(tenantId.toString());
      expect((await BillingCheckout.findOne({ stripeSessionId: "cs_test_1" }).lean())?.status).toBe(
        CHECKOUT_STATUS.COMPLETED
      );
    });

    it("records Gold with the commitment ending 12 months after the start", async () => {
      await putSubscription({}, BILLING_PRICE_CODE.GOLD_ANNUAL);
      await send(checkoutCompleted());
      expect(await subscriptionDoc()).toMatchObject({
        tier: PLAN_TIER.GOLD,
        commitmentEndAt: new Date("2027-12-15T10:00:00Z"),
      });
    });
  });

  describe("extra live slots", () => {
    const line = async (id: string, priceCode: BILLING_PRICE_CODE, quantity = 1) => ({
      id,
      price: { id: await priceIdFor(priceCode) },
      quantity,
      current_period_start: unix(PERIOD_START),
      current_period_end: unix(PERIOD_END),
    });
    const lines = (...data: unknown[]) => ({ items: { object: "list", data } });

    it("saves the slots and still finds the plan when the slot comes first", async () => {
      const subscription = await putSubscription(
        lines(
          await line("si_slot", BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL, 2),
          await line("si_plan", BILLING_PRICE_CODE.SILVER_ANNUAL)
        )
      );

      await send(event("customer.subscription.updated", subscription));

      expect(await subscriptionDoc()).toMatchObject({
        tier: PLAN_TIER.SILVER,
        priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
        stripePriceId: await priceIdFor(BILLING_PRICE_CODE.SILVER_ANNUAL),
        addOns: [{ priceCode: BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL, priceVersion: 1, quantity: 2 }],
      });
      expect((await getEntitlements(tenantId)).limits.liveJobs).toBe(12);
    });

    it("clears the slots once Stripe no longer has them", async () => {
      const plan = await line("si_plan", BILLING_PRICE_CODE.SILVER_ANNUAL);
      const slots = await line("si_slot", BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL, 2);
      await send(event("customer.subscription.updated", await putSubscription(lines(plan, slots))));
      await send(event("customer.subscription.updated", await putSubscription(lines(plan))));

      expect((await subscriptionDoc())?.addOns).toEqual([]);
    });

    it("reads a scheduled downgrade when the slot comes first", async () => {
      const slotPrice = await priceIdFor(BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL);
      const phase = (start: Date, planPrice: string) => ({
        start_date: unix(start),
        items: [{ price: slotPrice }, { price: planPrice }],
      });
      fake.scheduleStore.set("sub_sched_1", {
        id: "sub_sched_1",
        phases: [
          phase(PERIOD_START, await priceIdFor(BILLING_PRICE_CODE.SILVER_ANNUAL)),
          phase(PERIOD_END, await priceIdFor(BILLING_PRICE_CODE.BRONZE_ANNUAL)),
        ],
      });

      const subscription = await putSubscription({ schedule: "sub_sched_1" });
      await send(event("customer.subscription.updated", subscription));

      expect((await subscriptionDoc())?.pendingChange).toMatchObject({
        tier: PLAN_TIER.BRONZE,
        effectiveAt: PERIOD_END,
        stripeScheduleId: "sub_sched_1",
      });
    });

    it("doesn't report a downgrade when only the slots change", async () => {
      const silver = await priceIdFor(BILLING_PRICE_CODE.SILVER_ANNUAL);
      const slotPrice = await priceIdFor(BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL);
      fake.scheduleStore.set("sub_sched_1", {
        id: "sub_sched_1",
        phases: [
          { start_date: unix(PERIOD_START), items: [{ price: slotPrice }, { price: silver }] },
          { start_date: unix(PERIOD_END), items: [{ price: silver }] },
        ],
      });

      const subscription = await putSubscription({ schedule: "sub_sched_1" });
      await send(event("customer.subscription.updated", subscription));

      expect((await subscriptionDoc())?.pendingChange).toBeNull();
    });
  });

  describe("idempotency", () => {
    it("ignores the same event sent twice", async () => {
      await putSubscription();
      const once = checkoutCompleted();

      const first = await send(once);
      const second = await send(once);

      expect(first.body.outcome).toBe("processed");
      expect(second).toEqual({ status: 200, body: { received: true, outcome: "duplicate" } });
      expect(await BillingSubscription.countDocuments()).toBe(1);
      expect(await StripeEvent.countDocuments({ eventId: once.id })).toBe(1);
    });

    it("keeps one record when several events describe the same subscription", async () => {
      const subscription = await putSubscription();
      await send(event("customer.subscription.created", subscription));
      await send(checkoutCompleted());
      await send(event("customer.subscription.updated", subscription));
      expect(await BillingSubscription.countDocuments()).toBe(1);
    });

    it("never writes an older read of Stripe over a newer one", async () => {
      const t1 = new Date("2027-01-01T00:00:00Z");
      const t2 = new Date("2027-01-01T00:00:05Z");

      const subscription = await putSubscription({ status: "canceled" });
      await processStripeEvent(event("customer.subscription.deleted", subscription), { ...deps, now: t2 });

      await putSubscription({ status: "active" });
      await processStripeEvent(event("customer.subscription.updated", subscription), { ...deps, now: t1 });

      expect((await subscriptionDoc())?.status).toBe(SUBSCRIPTION_STATUS.CANCELED);
    });

    it("stores nothing when processing fails, so Stripe's retry runs it again", async () => {
      await putSubscription({
        items: { object: "list", data: [{ id: "si_1", price: { id: "price_unknown" }, current_period_start: 1 }] },
      });
      const once = checkoutCompleted();

      expect((await send(once)).status).toBe(500);
      expect(await StripeEvent.countDocuments()).toBe(0);

      await putSubscription();
      expect((await send(once)).body.outcome).toBe("processed");
      expect(await subscriptionDoc()).not.toBeNull();
    });

    it("records events it doesn't handle", async () => {
      const result = await send(event("customer.created", { id: "cus_1", object: "customer" }));
      expect(result.body.outcome).toBe("ignored");
      expect(await StripeEvent.countDocuments({ type: "customer.created" })).toBe(1);
    });
  });

  describe("access only after confirmed payment", () => {
    it("keeps a Bacs checkout without access until the payment clears", async () => {
      await putSubscription({ status: "incomplete" });
      await send(checkoutCompleted({ payment_status: "unpaid" }));

      expect((await subscriptionDoc())?.status).toBe(SUBSCRIPTION_STATUS.INCOMPLETE);
      expect((await getEntitlements(tenantId)).access).toBe(ENTITLEMENT_ACCESS.PAYG);

      await putSubscription({ status: "active" });
      await send(event("checkout.session.async_payment_succeeded", { id: "cs_test_1", subscription: "sub_1" }));

      expect((await subscriptionDoc())?.status).toBe(SUBSCRIPTION_STATUS.ACTIVE);
      expect((await getEntitlements(tenantId)).tier).toBe(PLAN_TIER.SILVER);
    });

    it("leaves a failed Bacs payment without access", async () => {
      await putSubscription({ status: "incomplete_expired" });
      await send(event("checkout.session.async_payment_failed", { id: "cs_test_1", subscription: "sub_1" }));

      expect((await subscriptionDoc())?.status).toBe(SUBSCRIPTION_STATUS.EXPIRED);
      expect((await getEntitlements(tenantId)).access).toBe(ENTITLEMENT_ACCESS.PAYG);
    });
  });

  describe("customer.subscription.*", () => {
    it("records cancel at period end", async () => {
      const subscription = await putSubscription({ cancel_at_period_end: true });
      await send(event("customer.subscription.updated", subscription));
      expect(await subscriptionDoc()).toMatchObject({ cancelAtPeriodEnd: true, status: SUBSCRIPTION_STATUS.ACTIVE });
    });

    it("marks a deleted subscription canceled", async () => {
      const subscription = await putSubscription({ status: "canceled", ended_at: unix(PERIOD_END) });
      await send(event("customer.subscription.deleted", subscription));
      expect(await subscriptionDoc()).toMatchObject({ status: SUBSCRIPTION_STATUS.CANCELED, endedAt: PERIOD_END });
    });

    it("finds the tenant from the Stripe customer when metadata is missing", async () => {
      await BillingAccount.create({ tenantId, stripeCustomerId: "cus_known" });
      const subscription = await putSubscription({ metadata: {}, customer: "cus_known" });
      await send(event("customer.subscription.created", subscription));
      expect(String((await subscriptionDoc())?.tenantId)).toBe(tenantId.toString());
    });

    it("ignores a subscription that belongs to no tenant", async () => {
      const subscription = await putSubscription({ metadata: {}, customer: "cus_stranger" });
      const result = await send(event("customer.subscription.created", subscription));
      expect(result.status).toBe(200);
      expect(await BillingSubscription.countDocuments()).toBe(0);
    });

    it("records a second live subscription for a tenant and flags it", async () => {
      const errorSpy = vi.spyOn(logger, "error");
      const first = await putSubscription();
      const second = await putSubscription({ id: "sub_2" });

      await send(event("customer.subscription.created", first));
      await send(event("customer.subscription.created", second));

      expect(await BillingSubscription.countDocuments({ tenantId })).toBe(2);
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("two live subscriptions"));
      errorSpy.mockRestore();
    });
  });

  const DAY_MS = 24 * 60 * 60 * 1000;

  const putInvoice = async (overrides: Record<string, unknown> = {}, priceCode = BILLING_PRICE_CODE.SILVER_ANNUAL) => {
    const amounts: Record<string, [number, number, number]> = {
      [BILLING_PRICE_CODE.SILVER_ANNUAL]: [238800, 47760, 286560],
      [BILLING_PRICE_CODE.GOLD_ANNUAL]: [598800, 119760, 718560],
    };
    const [net, tax, gross] = amounts[priceCode];
    const invoice = {
      id: "in_1",
      object: "invoice",
      customer: "cus_1",
      currency: "gbp",
      status: "paid",
      subtotal: net,
      total_excluding_tax: net,
      total_taxes: [{ amount: tax, tax_behavior: "exclusive" }],
      total: gross,
      status_transitions: { paid_at: unix(PERIOD_START) },
      parent: {
        type: "subscription_details",
        subscription_details: { subscription: "sub_1", metadata: { tenantId: tenantId.toString() } },
      },
      lines: { data: [{ pricing: { type: "price_details", price_details: { price: await priceIdFor(priceCode) } } }] },
      payments: { data: [{ status: "paid", payment: { type: "payment_intent", payment_intent: "pi_1" } }] },
      ...overrides,
    };
    fake.invoiceStore.set(invoice.id, invoice);
    return invoice;
  };

  const putRefunds = (amountRefunded: number, refunds: Array<{ id: string; amount: number }>) => {
    fake.chargeStore.set("ch_1", {
      id: "ch_1",
      object: "charge",
      payment_intent: "pi_1",
      amount_refunded: amountRefunded,
    });
    fake.refundStore.splice(
      0,
      fake.refundStore.length,
      ...refunds.map((r) => ({
        ...r,
        charge: "ch_1",
        status: "succeeded",
        reason: "requested_by_customer",
        created: 1,
      }))
    );
  };

  const paymentDoc = () => Payment.findOne({ stripeInvoiceId: "in_1" }).lean();

  describe("invoice.paid", () => {
    it("charges Silver annual £2,865.60 inc VAT and records it as Silver annual", async () => {
      await putSubscription();
      await putInvoice();

      await send(checkoutCompleted());
      await send(event("invoice.paid", { id: "in_1", object: "invoice" }));

      const subscription = (await subscriptionDoc())!;
      expect(subscription).toMatchObject({
        tier: PLAN_TIER.SILVER,
        interval: BILLING_INTERVAL.YEAR,
        status: SUBSCRIPTION_STATUS.ACTIVE,
      });
      expect(await paymentDoc()).toMatchObject({
        type: PAYMENT_TYPE.SUBSCRIPTION,
        status: PAYMENT_STATUS.PAID,
        currency: "gbp",
        netAmount: 238800,
        taxAmount: 47760,
        grossAmount: 286560,
        priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
        priceVersion: 1,
        paidAt: PERIOD_START,
        stripePaymentIntentId: "pi_1",
        stripeSubscriptionId: "sub_1",
        subscriptionId: subscription._id,
      });
    });

    it("charges Gold annual £7,185.60 inc VAT", async () => {
      await putSubscription({}, BILLING_PRICE_CODE.GOLD_ANNUAL);
      await putInvoice({}, BILLING_PRICE_CODE.GOLD_ANNUAL);
      await send(event("invoice.paid", { id: "in_1" }));
      expect(await paymentDoc()).toMatchObject({ netAmount: 598800, taxAmount: 119760, grossAmount: 718560 });
    });

    it("records a renewal with extra slots under its plan", async () => {
      await putSubscription();
      const line = async (priceCode: BILLING_PRICE_CODE) => ({
        pricing: { type: "price_details", price_details: { price: await priceIdFor(priceCode) } },
      });
      await putInvoice({
        lines: {
          data: [await line(BILLING_PRICE_CODE.EXTRA_LIVE_SLOT_ANNUAL), await line(BILLING_PRICE_CODE.SILVER_ANNUAL)],
        },
      });

      await send(event("invoice.paid", { id: "in_1" }));

      expect(await paymentDoc()).toMatchObject({ priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL });
    });

    it("records one payment however many times the invoice is reported", async () => {
      await putSubscription();
      await putInvoice();
      const once = event("invoice.paid", { id: "in_1" });

      await send(once);
      await send(once);
      await send(event("invoice.paid", { id: "in_1" }));

      expect(await Payment.countDocuments()).toBe(1);
    });
  });

  describe("invoice.payment_failed", () => {
    const failRenewal = async () => {
      await putSubscription({ status: "past_due" });
      await putInvoice({ status: "open", status_transitions: { paid_at: null } });
      return send(event("invoice.payment_failed", { id: "in_1" }));
    };

    it("marks the subscription past due and starts a 7-day grace period", async () => {
      await failRenewal();

      const subscription = (await subscriptionDoc())!;
      expect(subscription.status).toBe(SUBSCRIPTION_STATUS.PAST_DUE);
      expect(subscription.graceEndsAt!.getTime() - subscription.pastDueAt!.getTime()).toBe(7 * DAY_MS);
      expect((await paymentDoc())?.status).toBe(PAYMENT_STATUS.FAILED);
      expect((await getEntitlements(tenantId)).access).toBe(ENTITLEMENT_ACCESS.GRACE);
    });

    it("doesn't extend the grace period when Stripe's retry fails again", async () => {
      await failRenewal();
      const first = (await subscriptionDoc())!.graceEndsAt;

      await send(event("invoice.payment_failed", { id: "in_1" }));

      expect((await subscriptionDoc())!.graceEndsAt).toEqual(first);
    });

    it("blocks paid features once the grace period is over", async () => {
      await failRenewal();
      const { graceEndsAt } = (await subscriptionDoc())!;

      const after = await getEntitlements(tenantId, new Date(graceEndsAt!.getTime() + 1000));

      expect(after).toMatchObject({ access: ENTITLEMENT_ACCESS.BLOCKED, tier: PLAN_TIER.PAYG });
    });

    it("clears the grace period when the invoice is paid after all", async () => {
      await failRenewal();
      await BillingSubscription.updateOne({ stripeSubscriptionId: "sub_1" }, { $set: { graceRemindersSent: [0, 3] } });

      await putSubscription({ status: "active" });
      await putInvoice();
      await send(event("invoice.paid", { id: "in_1" }));

      expect(await subscriptionDoc()).toMatchObject({
        status: SUBSCRIPTION_STATUS.ACTIVE,
        pastDueAt: null,
        graceEndsAt: null,
        graceRemindersSent: [],
        gracePausedNotifiedAt: null,
      });
      expect((await paymentDoc())?.status).toBe(PAYMENT_STATUS.PAID);
    });

    it("never marks a paid invoice as failed when events arrive out of order", async () => {
      await putSubscription();
      await putInvoice();
      await send(event("invoice.paid", { id: "in_1" }));

      await send(event("invoice.payment_failed", { id: "in_1" }));

      expect((await paymentDoc())?.status).toBe(PAYMENT_STATUS.PAID);
    });

    it("gives no grace period when the very first payment fails", async () => {
      await putSubscription({ status: "incomplete" });
      await putInvoice({ status: "open" });
      await send(event("invoice.payment_failed", { id: "in_1" }));

      expect(await subscriptionDoc()).toMatchObject({ status: SUBSCRIPTION_STATUS.INCOMPLETE, graceEndsAt: null });
      expect((await getEntitlements(tenantId)).access).toBe(ENTITLEMENT_ACCESS.PAYG);
    });

    it("uses the configured grace period", async () => {
      process.env.BILLING_GRACE_PERIOD_DAYS = "3";
      await failRenewal();
      delete process.env.BILLING_GRACE_PERIOD_DAYS;

      const subscription = (await subscriptionDoc())!;
      expect(subscription.graceEndsAt!.getTime() - subscription.pastDueAt!.getTime()).toBe(3 * DAY_MS);
    });
  });

  describe("charge.refunded", () => {
    const paidSilver = async () => {
      await putSubscription();
      await putInvoice();
      await send(event("invoice.paid", { id: "in_1" }));
    };

    it("records a full refund without touching access", async () => {
      await paidSilver();
      putRefunds(286560, [{ id: "re_1", amount: 286560 }]);

      await send(event("charge.refunded", { id: "ch_1", object: "charge" }));

      const payment = (await paymentDoc())!;
      expect(payment).toMatchObject({
        status: PAYMENT_STATUS.REFUNDED,
        refundedAmount: 286560,
        stripeChargeId: "ch_1",
      });
      expect(payment.refunds).toEqual([
        { stripeRefundId: "re_1", amount: 286560, reason: "requested_by_customer", refundedAt: new Date(1000) },
      ]);
      expect((await subscriptionDoc())?.status).toBe(SUBSCRIPTION_STATUS.ACTIVE);
    });

    it("records a partial refund", async () => {
      await paidSilver();
      putRefunds(10000, [{ id: "re_1", amount: 10000 }]);

      await send(event("charge.refunded", { id: "ch_1" }));

      expect(await paymentDoc()).toMatchObject({ status: PAYMENT_STATUS.PARTIALLY_REFUNDED, refundedAmount: 10000 });
    });

    it("doesn't double-count a refund reported twice", async () => {
      await paidSilver();
      putRefunds(10000, [{ id: "re_1", amount: 10000 }]);

      await send(event("charge.refunded", { id: "ch_1" }));
      await send(event("charge.refunded", { id: "ch_1" }));

      const payment = (await paymentDoc())!;
      expect(payment.refunds).toHaveLength(1);
      expect(payment.refundedAmount).toBe(10000);
    });

    it("ignores a refund for a charge that isn't ours", async () => {
      putRefunds(500, [{ id: "re_1", amount: 500 }]);
      fake.chargeStore.set("ch_1", { id: "ch_1", payment_intent: "pi_stranger", amount_refunded: 500 });

      const result = await send(event("charge.refunded", { id: "ch_1" }));

      expect(result.status).toBe(200);
      expect(await Payment.countDocuments()).toBe(0);
    });
  });

  describe("Single pass", () => {
    const PAID_AT = new Date("2027-02-01T09:00:00Z");
    const THIRTY_DAYS_ON = new Date("2027-03-03T09:00:00Z");

    const singleCheckout = (stripeSessionId = "cs_single_1") =>
      BillingCheckout.create({
        tenantId,
        userId: new Types.ObjectId(),
        priceCode: BILLING_PRICE_CODE.ADVERT,
        priceVersion: 1,
        cataloguePriceId: new Types.ObjectId(),
        termsVersion: "2026-12-01",
        termsAcceptedAt: PAID_AT,
        stripeSessionId,
        status: CHECKOUT_STATUS.OPEN,
      });

    const paid = (overrides: Record<string, unknown> = {}, type = "checkout.session.completed") =>
      event(type, {
        id: "cs_single_1",
        object: "checkout.session",
        mode: "payment",
        subscription: null,
        payment_status: "paid",
        client_reference_id: tenantId.toString(),
        ...overrides,
      });

    const handle = (stripeEvent: Stripe.Event, now = PAID_AT) => processStripeEvent(stripeEvent, { ...deps, now });
    const passEndsAt = async () => (await BillingAccount.findOne({ tenantId }).lean())?.singlePassEndsAt;

    it("gives 30 days once the payment is in", async () => {
      await BillingAccount.create({ tenantId, stripeCustomerId: "cus_1" });
      await singleCheckout();

      await handle(paid());

      expect(await passEndsAt()).toEqual(THIRTY_DAYS_ON);
      expect(await BillingCheckout.findOne({ stripeSessionId: "cs_single_1" }).lean()).toMatchObject({
        status: CHECKOUT_STATUS.COMPLETED,
        passEndsAt: THIRTY_DAYS_ON,
      });
      expect((await getEntitlements(tenantId, PAID_AT)).singlePassEndsAt).toBe(THIRTY_DAYS_ON.toISOString());
    });

    it("adds 30 days to a pass that's still running", async () => {
      await BillingAccount.create({ tenantId, singlePassEndsAt: new Date("2027-02-11T09:00:00Z") });
      await singleCheckout();

      await handle(paid());

      expect(await passEndsAt()).toEqual(new Date("2027-03-13T09:00:00Z"));
    });

    it("starts again from the payment day once a pass has ended", async () => {
      await BillingAccount.create({ tenantId, singlePassEndsAt: new Date("2027-01-01T00:00:00Z") });
      await singleCheckout();

      await handle(paid());

      expect(await passEndsAt()).toEqual(THIRTY_DAYS_ON);
    });

    it("gives the days only once for a checkout reported more than once", async () => {
      await singleCheckout();

      await handle(paid());
      await handle(paid({}, "checkout.session.async_payment_succeeded"), new Date("2027-02-02T09:00:00Z"));

      expect(await passEndsAt()).toEqual(THIRTY_DAYS_ON);
    });

    it("adds up two separate purchases", async () => {
      await singleCheckout("cs_single_1");
      await singleCheckout("cs_single_2");

      await handle(paid());
      await handle(paid({ id: "cs_single_2" }));

      expect(await passEndsAt()).toEqual(new Date("2027-04-02T09:00:00Z"));
    });

    it("gives nothing while the payment hasn't cleared", async () => {
      await singleCheckout();

      await handle(paid({ payment_status: "unpaid" }));

      expect(await passEndsAt()).toBeFalsy();
    });

    it("records the Single invoice as an advert payment", async () => {
      await BillingAccount.create({ tenantId, stripeCustomerId: "cus_1" });
      fake.invoiceStore.set("in_1", {
        id: "in_1",
        object: "invoice",
        customer: "cus_1",
        currency: "gbp",
        status: "paid",
        subtotal: 4900,
        total_excluding_tax: 4900,
        total_taxes: [{ amount: 980, tax_behavior: "exclusive" }],
        total: 5880,
        status_transitions: { paid_at: unix(PAID_AT) },
        parent: null,
        lines: {
          data: [
            {
              pricing: {
                type: "price_details",
                price_details: { price: await priceIdFor(BILLING_PRICE_CODE.ADVERT) },
              },
            },
          ],
        },
        payments: { data: [{ status: "paid", payment: { type: "payment_intent", payment_intent: "pi_1" } }] },
      });

      await handle(event("invoice.paid", { id: "in_1", object: "invoice" }));

      expect(await paymentDoc()).toMatchObject({
        type: PAYMENT_TYPE.ADVERT,
        status: PAYMENT_STATUS.PAID,
        grossAmount: 5880,
        priceCode: BILLING_PRICE_CODE.ADVERT,
        stripeSubscriptionId: null,
      });
    });
  });

  describe("AI assessment packs", () => {
    const PAID_AT = new Date("2027-02-01T09:00:00Z");

    const packCheckout = (
      stripeSessionId = "cs_pack_1",
      priceCode = BILLING_PRICE_CODE.AI_ASSESSMENTS_100,
      quantity = 1
    ) =>
      BillingCheckout.create({
        tenantId,
        userId: new Types.ObjectId(),
        priceCode,
        priceVersion: 1,
        cataloguePriceId: new Types.ObjectId(),
        termsVersion: "2026-12-01",
        termsAcceptedAt: PAID_AT,
        stripeSessionId,
        quantity,
        status: CHECKOUT_STATUS.OPEN,
      });

    const paid = (overrides: Record<string, unknown> = {}, type = "checkout.session.completed") =>
      event(type, {
        id: "cs_pack_1",
        object: "checkout.session",
        mode: "payment",
        subscription: null,
        payment_status: "paid",
        client_reference_id: tenantId.toString(),
        ...overrides,
      });

    const handle = (stripeEvent: Stripe.Event, now = PAID_AT) => processStripeEvent(stripeEvent, { ...deps, now });
    const packs = () => BillingAssessmentPack.find({ tenantId }).sort({ purchasedAt: 1 }).lean();

    it("adds the pack once the card payment is in", async () => {
      const checkout = await packCheckout();

      await handle(paid());

      expect(await packs()).toEqual([
        expect.objectContaining({
          checkoutId: checkout._id,
          priceCode: BILLING_PRICE_CODE.AI_ASSESSMENTS_100,
          assessments: 100,
          remaining: 100,
          purchasedAt: PAID_AT,
          expiresAt: null,
        }),
      ]);
      expect((await BillingCheckout.findById(checkout._id).lean())?.status).toBe(CHECKOUT_STATUS.COMPLETED);
    });

    it("multiplies by the quantity bought", async () => {
      await packCheckout("cs_pack_1", BILLING_PRICE_CODE.AI_ASSESSMENTS_500, 3);

      await handle(paid());

      expect(await packs()).toEqual([expect.objectContaining({ assessments: 1500, remaining: 1500 })]);
    });

    it("waits for a Bacs payment to clear", async () => {
      await packCheckout();

      await handle(paid({ payment_status: "unpaid" }));
      expect(await packs()).toHaveLength(0);

      await handle(paid({}, "checkout.session.async_payment_succeeded"), new Date("2027-02-04T09:00:00Z"));
      expect(await packs()).toEqual([
        expect.objectContaining({ remaining: 100, purchasedAt: new Date("2027-02-04T09:00:00Z") }),
      ]);
    });

    it("gives nothing when a Bacs payment fails", async () => {
      await packCheckout();

      await handle(paid({ payment_status: "unpaid" }, "checkout.session.async_payment_failed"));

      expect(await packs()).toHaveLength(0);
    });

    it("adds the pack only once for a checkout reported more than once", async () => {
      await packCheckout();

      await handle(paid());
      await handle(paid({}, "checkout.session.async_payment_succeeded"), new Date("2027-02-02T09:00:00Z"));

      expect(await packs()).toEqual([expect.objectContaining({ remaining: 100, purchasedAt: PAID_AT })]);
    });

    it("keeps separate purchases as separate packs", async () => {
      await packCheckout("cs_pack_1");
      await packCheckout("cs_pack_2", BILLING_PRICE_CODE.AI_ASSESSMENTS_500);

      await handle(paid());
      await handle(paid({ id: "cs_pack_2" }), new Date("2027-02-02T09:00:00Z"));

      expect((await packs()).map((p) => p.assessments)).toEqual([100, 500]);
    });

    it("doesn't touch the Single pass", async () => {
      await packCheckout();

      await handle(paid());

      expect((await BillingAccount.findOne({ tenantId }).lean())?.singlePassEndsAt ?? null).toBeNull();
    });

    it("records the pack invoice as an AI assessments payment", async () => {
      await BillingAccount.create({ tenantId, stripeCustomerId: "cus_1" });
      fake.invoiceStore.set("in_1", {
        id: "in_1",
        object: "invoice",
        customer: "cus_1",
        currency: "gbp",
        status: "paid",
        subtotal: 2500,
        total_excluding_tax: 2500,
        total_taxes: [{ amount: 500, tax_behavior: "exclusive" }],
        total: 3000,
        status_transitions: { paid_at: unix(PAID_AT) },
        parent: null,
        lines: {
          data: [
            {
              pricing: {
                type: "price_details",
                price_details: { price: await priceIdFor(BILLING_PRICE_CODE.AI_ASSESSMENTS_100) },
              },
            },
          ],
        },
        payments: { data: [{ status: "paid", payment: { type: "payment_intent", payment_intent: "pi_1" } }] },
      });

      await handle(event("invoice.paid", { id: "in_1", object: "invoice" }));

      expect(await paymentDoc()).toMatchObject({
        type: PAYMENT_TYPE.AI_ASSESSMENTS,
        status: PAYMENT_STATUS.PAID,
        grossAmount: 3000,
        priceCode: BILLING_PRICE_CODE.AI_ASSESSMENTS_100,
        stripeSubscriptionId: null,
      });
    });
  });
});
