import Stripe from "stripe";
import { Types } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ACCOUNT_TYPE_ENUMS,
  BILLING_PRICE_CODE,
  ENTITLEMENT_ACCESS,
  ISession,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
  USER_ROLE_ENUMS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { FakeStripe } from "../helpers/fake-stripe";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { CataloguePrice } from "../../src/models/catalogue-price.model";
import { syncCatalogue } from "../../src/v1/modules/billing/catalogue-sync.service";
import { syncSubscriptionNow } from "../../src/v1/modules/billing/subscription-sync.service";
import {
  cancelSubscription,
  createPortalSession,
  getOverview,
  keepSubscription,
  listInvoices,
} from "../../src/v1/modules/billing/subscription.service";
import * as controller from "../../src/v1/modules/billing/billing.controller";

const PERIOD_START = new Date("2026-12-15T10:00:00Z");
const PERIOD_END = new Date("2027-12-15T10:00:00Z");
const ONE_MONTH_LATER = new Date("2027-01-15T10:00:00Z");
const unix = (date: Date) => Math.floor(date.getTime() / 1000);

describe("subscription management", () => {
  useTestDb();

  let fake: FakeStripe;
  let tenantId: Types.ObjectId;
  const deps = () => ({ stripe: fake.asStripe() });
  const tenant = () => tenantId.toString();

  beforeEach(async () => {
    delete process.env.STRIPE_TAX_MODE;
    delete process.env.BILLING_PORTAL_RETURN_URL;
    fake = new FakeStripe();
    await syncCatalogue({ stripe: fake.asStripe() });
    tenantId = new Types.ObjectId();
    await BillingAccount.create({ tenantId, stripeCustomerId: "cus_1" });
  });

  const subscribe = async (
    overrides: Record<string, unknown> = {},
    priceCode = BILLING_PRICE_CODE.SILVER_ANNUAL,
    periodEnd = PERIOD_END
  ) => {
    const price = (await CataloguePrice.findOne({ priceCode }).lean())!;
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
      items: {
        object: "list",
        data: [
          {
            id: "si_1",
            price: { id: price.stripePriceId },
            current_period_start: unix(PERIOD_START),
            current_period_end: unix(periodEnd),
          },
        ],
      },
      ...overrides,
    };
    fake.subscriptionStore.set(subscription.id, subscription);
    await syncSubscriptionNow(subscription as unknown as Stripe.Subscription);
    return subscription;
  };

  const session = (role = USER_ROLE_ENUMS.ADMIN, type = ACCOUNT_TYPE_ENUMS.EMPLOYER): ISession => ({
    user: { _id: new Types.ObjectId().toString(), type, role },
    tenantId: type === ACCOUNT_TYPE_ENUMS.EMPLOYER ? tenant() : undefined,
  });
  const request = (s: ISession) => ({ req: { session: s, body: {}, params: {} } }) as never;

  describe("getOverview", () => {
    it("shows no plan and PAYG limits before anything is bought", async () => {
      const overview = await getOverview(tenant());
      expect(overview.subscription).toBeNull();
      expect(overview.entitlements.access).toBe(ENTITLEMENT_ACCESS.PAYG);
    });

    it("shows the current plan with its renewal date", async () => {
      await subscribe();
      const { subscription, entitlements } = await getOverview(tenant());

      expect(subscription).toMatchObject({
        tier: PLAN_TIER.SILVER,
        name: "Silver",
        status: SUBSCRIPTION_STATUS.ACTIVE,
        currentPeriodEnd: PERIOD_END.toISOString(),
        renewsAt: PERIOD_END.toISOString(),
        commitmentEndAt: PERIOD_END.toISOString(),
        cancelAtPeriodEnd: false,
        endsAt: null,
        pendingChange: null,
      });
      expect(entitlements.tier).toBe(PLAN_TIER.SILVER);
    });
  });

  describe("listInvoices", () => {
    it("returns nothing before the tenant has a Stripe customer", async () => {
      await BillingAccount.deleteMany({});
      expect(await listInvoices(tenant(), deps())).toEqual([]);
    });

    it("lists this tenant's finalised invoices with VAT split out", async () => {
      const invoice = (id: string, customer: string, status: string) => ({
        id,
        customer,
        status,
        number: `RL-${id}`,
        created: unix(PERIOD_START),
        currency: "gbp",
        subtotal: 238800,
        total_excluding_tax: 238800,
        total_taxes: [{ amount: 47760 }],
        total: 286560,
        amount_paid: 286560,
        hosted_invoice_url: `https://invoice.test/${id}`,
        invoice_pdf: `https://invoice.test/${id}.pdf`,
      });
      fake.invoiceStore.set("in_1", invoice("in_1", "cus_1", "paid"));
      fake.invoiceStore.set("in_2", invoice("in_2", "cus_other", "paid"));
      fake.invoiceStore.set("in_3", invoice("in_3", "cus_1", "draft"));

      expect(await listInvoices(tenant(), deps())).toEqual([
        {
          id: "in_1",
          number: "RL-in_1",
          status: "paid",
          createdAt: PERIOD_START.toISOString(),
          currency: "gbp",
          netAmount: 238800,
          taxAmount: 47760,
          grossAmount: 286560,
          amountPaid: 286560,
          hostedInvoiceUrl: "https://invoice.test/in_1",
          pdfUrl: "https://invoice.test/in_1.pdf",
        },
      ]);
    });

    it("still shows 24 invoices when some of the newest are drafts", async () => {
      for (let i = 0; i < 30; i += 1) {
        const status = i < 4 ? "draft" : "paid";
        fake.invoiceStore.set(`in_${i}`, { id: `in_${i}`, customer: "cus_1", status, created: 1, total: 0 });
      }

      const invoices = await listInvoices(tenant(), deps());

      expect(invoices).toHaveLength(24);
      expect(invoices.every((invoice) => invoice.status === "paid")).toBe(true);
    });
  });

  describe("createPortalSession", () => {
    it("opens the portal with our locked-down configuration", async () => {
      const { url } = await createPortalSession(tenant(), deps());

      const [call] = fake.calls.filter((c) => c === "billingPortal.sessions.create");
      expect(call).toBeDefined();
      expect(url).toMatch(/^https:\/\/billing\.test\//);
    });

    it("passes the configuration and return URL to Stripe", async () => {
      const create = fake.billingPortal.sessions.create;
      let params: Record<string, unknown> = {};
      fake.billingPortal.sessions.create = async (p) => {
        params = p;
        return create(p);
      };

      await createPortalSession(tenant(), deps());

      expect(params).toEqual({
        customer: "cus_1",
        configuration: fake.portalStore[0].id,
        return_url: "http://localhost:3000/recruiter/billing",
      });
    });

    it("needs a billing account", async () => {
      await BillingAccount.deleteMany({});
      await expect(createPortalSession(tenant(), deps())).rejects.toMatchObject({ httpStatusCode: 404 });
    });

    it("fails clearly when the portal isn't configured", async () => {
      fake.portalStore.length = 0;
      await expect(createPortalSession(tenant(), deps())).rejects.toMatchObject({ httpStatusCode: 503 });
    });
  });

  describe("cancelSubscription", () => {
    it("cancels at the end of the paid year and keeps access until then", async () => {
      await subscribe();

      const { subscription, droppedPendingChange } = await cancelSubscription(tenant(), deps());

      expect(subscription).toMatchObject({
        status: SUBSCRIPTION_STATUS.ACTIVE,
        cancelAtPeriodEnd: true,
        endsAt: PERIOD_END.toISOString(),
        renewsAt: null,
      });
      expect(droppedPendingChange).toBe(false);
      expect(fake.subscriptionStore.get("sub_1")?.cancel_at_period_end).toBe(true);
      expect((await getOverview(tenant())).entitlements.tier).toBe(PLAN_TIER.SILVER);
    });

    it("never ends Gold before its 12-month commitment", async () => {
      await subscribe({}, BILLING_PRICE_CODE.GOLD_ANNUAL, ONE_MONTH_LATER);
      const commitmentEnd = new Date("2027-12-15T10:00:00Z");

      const { subscription } = await cancelSubscription(tenant(), deps());

      expect(fake.subscriptionStore.get("sub_1")?.cancel_at).toBe(unix(commitmentEnd));
      expect(subscription).toMatchObject({
        cancelAtPeriodEnd: true,
        endsAt: commitmentEnd.toISOString(),
        commitmentEndAt: commitmentEnd.toISOString(),
      });
    });

    it("drops a scheduled downgrade first, because Stripe won't cancel a scheduled plan", async () => {
      await subscribe({ schedule: "sub_sched_1" });
      await BillingSubscription.updateOne(
        { stripeSubscriptionId: "sub_1" },
        {
          $set: {
            pendingChange: {
              tier: PLAN_TIER.BRONZE,
              priceCode: BILLING_PRICE_CODE.BRONZE_ANNUAL,
              priceVersion: 1,
              effectiveAt: PERIOD_END,
            },
          },
        }
      );

      const { subscription, droppedPendingChange } = await cancelSubscription(tenant(), deps());

      expect(fake.calls.indexOf("subscriptionSchedules.release")).toBeLessThan(
        fake.calls.indexOf("subscriptions.update")
      );
      expect(droppedPendingChange).toBe(true);
      expect(subscription.pendingChange).toBeNull();
      expect(subscription.cancelAtPeriodEnd).toBe(true);
    });

    it("does nothing more when the plan is already cancelling", async () => {
      await subscribe();
      await cancelSubscription(tenant(), deps());
      await cancelSubscription(tenant(), deps());
      expect(fake.calls.filter((c) => c === "subscriptions.update")).toHaveLength(1);
    });

    it("refuses when there's no plan", async () => {
      await expect(cancelSubscription(tenant(), deps())).rejects.toMatchObject({ httpStatusCode: 404 });
    });

    it("refuses a plan whose first payment hasn't cleared", async () => {
      await subscribe({ status: "incomplete" });
      await expect(cancelSubscription(tenant(), deps())).rejects.toMatchObject({ httpStatusCode: 409 });
    });
  });

  describe("keepSubscription", () => {
    it("undoes a cancellation at period end", async () => {
      await subscribe();
      await cancelSubscription(tenant(), deps());

      const subscription = await keepSubscription(tenant(), deps());

      expect(subscription).toMatchObject({
        cancelAtPeriodEnd: false,
        endsAt: null,
        renewsAt: PERIOD_END.toISOString(),
      });
      expect(fake.subscriptionStore.get("sub_1")?.cancel_at_period_end).toBe(false);
    });

    it("undoes a cancellation set at the commitment end", async () => {
      await subscribe({}, BILLING_PRICE_CODE.GOLD_ANNUAL, ONE_MONTH_LATER);
      await cancelSubscription(tenant(), deps());

      const subscription = await keepSubscription(tenant(), deps());

      expect(fake.subscriptionStore.get("sub_1")?.cancel_at).toBeNull();
      expect(subscription.cancelAtPeriodEnd).toBe(false);
    });

    it("leaves a plan that isn't cancelling alone", async () => {
      await subscribe();
      await keepSubscription(tenant(), deps());
      expect(fake.calls).not.toContain("subscriptions.update");
    });
  });

  describe("permissions", () => {
    it("lets a tenant member see the plan", async () => {
      await subscribe();
      const response = await controller.billingOverview(request(session(USER_ROLE_ENUMS.MEMBER)));
      expect(response.billing.subscription.tier).toBe(PLAN_TIER.SILVER);
    });

    it.each([
      ["cancel", controller.cancelSubscription],
      ["keep", controller.keepSubscription],
      ["open the portal", controller.billingPortal],
    ])("doesn't let a tenant member %s", async (_label, handler) => {
      await expect(handler(request(session(USER_ROLE_ENUMS.MEMBER)))).rejects.toMatchObject({
        httpStatusCode: 403,
      });
    });

    it.each([
      ["see the plan", controller.billingOverview],
      ["see invoices", controller.invoices],
      ["cancel", controller.cancelSubscription],
    ])("doesn't let a candidate %s", async (_label, handler) => {
      const candidate = session(undefined as never, ACCOUNT_TYPE_ENUMS.CANDIDATE);
      await expect(handler(request(candidate))).rejects.toMatchObject({ httpStatusCode: 403 });
    });
  });
});
