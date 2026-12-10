import { Types } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ACCOUNT_TYPE_ENUMS,
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  CATALOGUE_PRICE_STATUS,
  CHECKOUT_STATUS,
  ISession,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
  USER_ROLE_ENUMS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { FakeStripe } from "../helpers/fake-stripe";
import { Tenant } from "../../src/models/tenant.model";
import { User } from "../../src/models/user.model";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingCheckout } from "../../src/models/billing-checkout.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { CataloguePrice } from "../../src/models/catalogue-price.model";
import { syncCatalogue } from "../../src/v1/modules/billing/catalogue-sync.service";
import {
  getCheckoutStatus,
  getQuote,
  startCheckout,
  StartCheckoutInput,
} from "../../src/v1/modules/billing/checkout.service";
import {
  checkout as checkoutController,
  checkoutQuote,
  checkoutStatus,
} from "../../src/v1/modules/billing/billing.controller";
import { checkoutBodySchema } from "../../src/v1/modules/billing/billing.validation";

const NOW = new Date("2026-12-15T10:00:00Z");
const ONE_YEAR_LATER = "2027-12-15T10:00:00.000Z";
const THIRTY_DAYS_LATER = "2027-01-14T10:00:00.000Z";
const TERMS = "2026-12-01";
const ENV_KEYS = [
  "STRIPE_TAX_MODE",
  "STRIPE_ENABLE_BACS",
  "BILLING_INVOICE_PAYMENTS_ENABLED",
  "BILLING_TERMS_VERSION",
  "BILLING_TERMS_URL",
];

describe("checkout", () => {
  useTestDb();

  let fake: FakeStripe;
  let tenantId: Types.ObjectId;
  let userId: Types.ObjectId;

  const session = (type = ACCOUNT_TYPE_ENUMS.EMPLOYER, role = USER_ROLE_ENUMS.ADMIN, tenant: unknown = tenantId) =>
    ({
      user: { _id: userId.toString(), type, role },
      tenantId: tenant ? String(tenant) : undefined,
    }) as ISession;

  const input = (overrides: Partial<StartCheckoutInput> = {}): StartCheckoutInput => ({
    priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
    acceptTerms: true,
    termsVersion: TERMS,
    ...overrides,
  });

  const deps = () => ({ stripe: fake.asStripe(), now: NOW });
  const checkout = (i = input()) =>
    startCheckout({ tenantId: tenantId.toString(), userId: userId.toString(), input: i }, deps());
  const request = (s: ISession, body: object = {}, params: object = {}) =>
    ({ req: { session: s, body, params } }) as never;
  const onlySession = () => [...fake.checkoutSessionStore.values()][0];
  const silverPriceId = async () =>
    (await CataloguePrice.findOne({ priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL }).lean())!.stripePriceId;

  beforeEach(async () => {
    ENV_KEYS.forEach((key) => delete process.env[key]);
    process.env.BILLING_TERMS_VERSION = TERMS;
    process.env.BILLING_TERMS_URL = "https://recruitlocal.test/terms";

    fake = new FakeStripe();
    await syncCatalogue({ stripe: fake.asStripe() });

    tenantId = new Types.ObjectId();
    userId = new Types.ObjectId();
    await Tenant.collection.insertOne({ _id: tenantId, name: "Acme Ltd" });
    await User.collection.insertOne({ _id: userId, email: "admin@acme.test", firstName: "Ada", lastName: "Admin" });
  });

  describe("getQuote", () => {
    it("summarises Silver annual before payment", async () => {
      const quote = await getQuote(BILLING_PRICE_CODE.SILVER_ANNUAL, { now: NOW });
      expect(quote).toEqual({
        tier: PLAN_TIER.SILVER,
        name: "Silver",
        priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
        priceVersion: 1,
        interval: BILLING_INTERVAL.YEAR,
        currency: "gbp",
        netAmount: 238800,
        taxAmount: 47760,
        grossAmount: 286560,
        taxPercentage: 20,
        taxIsEstimate: true,
        startsAt: NOW.toISOString(),
        renewsAt: ONE_YEAR_LATER,
        passEndsAt: null,
        minimumTermMonths: 12,
        commitmentEndAt: ONE_YEAR_LATER,
        terms: { version: TERMS, url: "https://recruitlocal.test/terms" },
      });
    });

    it("shows Gold at £7,185.60 with the 12-month commitment", async () => {
      const quote = await getQuote(BILLING_PRICE_CODE.GOLD_ANNUAL, { now: NOW });
      expect(quote).toMatchObject({ grossAmount: 718560, minimumTermMonths: 12, commitmentEndAt: ONE_YEAR_LATER });
    });

    it("marks VAT as exact in tax rate mode", async () => {
      process.env.STRIPE_TAX_MODE = "tax_rate";
      const quote = await getQuote(BILLING_PRICE_CODE.BRONZE_ANNUAL, { now: NOW });
      expect(quote).toMatchObject({ grossAmount: 142560, taxIsEstimate: false });
    });

    it("refuses a price that isn't on sale", async () => {
      await CataloguePrice.updateOne(
        { priceCode: BILLING_PRICE_CODE.BRONZE_ANNUAL },
        { $set: { status: CATALOGUE_PRICE_STATUS.DRAFT } }
      );
      await expect(getQuote(BILLING_PRICE_CODE.BRONZE_ANNUAL)).rejects.toMatchObject({ httpStatusCode: 400 });
    });

    it("summarises a Single pass as a one-off 30 days", async () => {
      const quote = await getQuote(BILLING_PRICE_CODE.ADVERT, { now: NOW, tenantId: tenantId.toString() });
      expect(quote).toMatchObject({
        tier: PLAN_TIER.PAYG,
        name: "Single",
        interval: BILLING_INTERVAL.ONE_OFF,
        netAmount: 4900,
        grossAmount: 5880,
        renewsAt: null,
        passEndsAt: THIRTY_DAYS_LATER,
        minimumTermMonths: 0,
        commitmentEndAt: null,
      });
    });

    it("adds the 30 days to a Single pass that's still running", async () => {
      await BillingAccount.create({ tenantId, singlePassEndsAt: new Date("2026-12-20T10:00:00Z") });
      const quote = await getQuote(BILLING_PRICE_CODE.ADVERT, { now: NOW, tenantId: tenantId.toString() });
      expect(quote.passEndsAt).toBe("2027-01-19T10:00:00.000Z");
    });
  });

  describe("startCheckout", () => {
    it("creates a Stripe Checkout session and records the accepted terms", async () => {
      const result = await checkout();

      const stripeSession = onlySession();
      const account = (await BillingAccount.findOne({ tenantId }).lean())!;
      expect(result).toEqual({
        method: "checkout",
        url: stripeSession.url,
        sessionId: stripeSession.id,
        subscriptionId: null,
      });

      expect(stripeSession).toMatchObject({
        mode: "subscription",
        customer: account.stripeCustomerId,
        client_reference_id: tenantId.toString(),
        line_items: [{ price: await silverPriceId(), quantity: 1, tax_rates: [fake.taxRateStore[0].id] }],
        allowed_payment_method_types: ["card"],
        billing_address_collection: "required",
        tax_id_collection: { enabled: true },
        subscription_data: {
          metadata: { tenantId: tenantId.toString(), priceCode: "RL-SI-A", priceVersion: "1", termsVersion: TERMS },
        },
      });
      expect(stripeSession.automatic_tax).toBeUndefined();
      expect(stripeSession.success_url).toBe(
        "http://localhost:3000/recruiter/upgrade-plan?checkout=success&session_id={CHECKOUT_SESSION_ID}"
      );

      const record = (await BillingCheckout.findOne({ stripeSessionId: stripeSession.id }).lean())!;
      expect(record).toMatchObject({
        status: CHECKOUT_STATUS.OPEN,
        termsVersion: TERMS,
        termsAcceptedAt: NOW,
        priceVersion: 1,
      });
      expect(String(record.userId)).toBe(userId.toString());
    });

    it("creates the Stripe customer from the tenant and admin", async () => {
      await checkout();
      const customer = [...fake.customerStore.values()][0];
      expect(customer).toMatchObject({
        name: "Acme Ltd",
        email: "admin@acme.test",
        metadata: { tenantId: tenantId.toString() },
      });
    });

    it("activates nothing until the webhook confirms payment", async () => {
      await checkout();
      expect(await BillingSubscription.countDocuments()).toBe(0);
    });

    it("offers Bacs Direct Debit when enabled", async () => {
      process.env.STRIPE_ENABLE_BACS = "true";
      await checkout();
      expect(onlySession().allowed_payment_method_types).toEqual(["card", "bacs_debit"]);
    });

    it("lets Stripe Tax work out VAT when it's active", async () => {
      fake.taxStatus = "active";
      await checkout();
      expect(onlySession().automatic_tax).toEqual({ enabled: true });
      expect(onlySession().line_items[0].tax_rates).toBeUndefined();
    });

    it("reuses the customer and expires the previous open session", async () => {
      const first = await checkout();
      const second = await checkout();

      expect(fake.calls.filter((c) => c === "customers.create")).toHaveLength(1);
      expect(fake.checkoutSessionStore.get(first.sessionId!)?.status).toBe("expired");
      expect((await BillingCheckout.findOne({ stripeSessionId: first.sessionId }).lean())?.status).toBe(
        CHECKOUT_STATUS.EXPIRED
      );
      expect((await BillingCheckout.findOne({ stripeSessionId: second.sessionId }).lean())?.status).toBe(
        CHECKOUT_STATUS.OPEN
      );
    });

    it("refuses while the terms aren't configured", async () => {
      delete process.env.BILLING_TERMS_VERSION;
      await expect(checkout()).rejects.toMatchObject({ httpStatusCode: 503 });
      expect(fake.calls).not.toContain("checkout.sessions.create");
    });

    it("refuses without accepting the terms", async () => {
      await expect(checkout(input({ acceptTerms: false }))).rejects.toMatchObject({ httpStatusCode: 400 });
      expect(fake.calls).not.toContain("checkout.sessions.create");
    });

    it("refuses an out-of-date terms version", async () => {
      await expect(checkout(input({ termsVersion: "2025-01-01" }))).rejects.toMatchObject({
        httpStatusCode: 409,
      });
    });

    it("sells a Single pass as a one-off card payment with an invoice", async () => {
      await checkout(input({ priceCode: BILLING_PRICE_CODE.ADVERT }));

      const stripeSession = onlySession();
      expect(stripeSession).toMatchObject({
        mode: "payment",
        allowed_payment_method_types: ["card"],
        invoice_creation: { enabled: true, invoice_data: { metadata: { priceCode: "RL-AD-30" } } },
        payment_intent_data: { metadata: { tenantId: tenantId.toString(), priceCode: "RL-AD-30" } },
        metadata: { priceCode: "RL-AD-30" },
      });
      expect(stripeSession.subscription_data).toBeUndefined();
      expect(await BillingCheckout.findOne({ stripeSessionId: stripeSession.id }).lean()).toMatchObject({
        status: CHECKOUT_STATUS.OPEN,
        priceCode: BILLING_PRICE_CODE.ADVERT,
      });
    });

    it("keeps a Single pass on card even when Bacs is on", async () => {
      process.env.STRIPE_ENABLE_BACS = "true";
      await checkout(input({ priceCode: BILLING_PRICE_CODE.ADVERT }));
      expect(onlySession().allowed_payment_method_types).toEqual(["card"]);
    });

    it("refuses to bill a Single pass by invoice", async () => {
      await expect(
        checkout(input({ priceCode: BILLING_PRICE_CODE.ADVERT, paymentMethod: "invoice" }))
      ).rejects.toMatchObject({ httpStatusCode: 400 });
      expect(fake.calls).not.toContain("customers.create");
    });

    it("refuses a Single pass to a tenant that has a plan", async () => {
      await BillingSubscription.create({
        tenantId,
        tier: PLAN_TIER.BRONZE,
        productCode: BILLING_PRODUCT_CODE.BRONZE,
        priceCode: BILLING_PRICE_CODE.BRONZE_ANNUAL,
        priceVersion: 1,
        interval: BILLING_INTERVAL.YEAR,
        status: SUBSCRIPTION_STATUS.ACTIVE,
        stripeSubscriptionId: "sub_existing",
        stripeCustomerId: "cus_existing",
      });
      await expect(checkout(input({ priceCode: BILLING_PRICE_CODE.ADVERT }))).rejects.toMatchObject({
        httpStatusCode: 409,
        message: "Your organisation already has a plan, so it doesn't need a Single pass.",
      });
    });

    it("refuses a tenant that already has a plan", async () => {
      await BillingSubscription.create({
        tenantId,
        tier: PLAN_TIER.BRONZE,
        productCode: BILLING_PRODUCT_CODE.BRONZE,
        priceCode: BILLING_PRICE_CODE.BRONZE_ANNUAL,
        priceVersion: 1,
        interval: BILLING_INTERVAL.YEAR,
        status: SUBSCRIPTION_STATUS.ACTIVE,
        stripeSubscriptionId: "sub_existing",
        stripeCustomerId: "cus_existing",
      });
      await expect(checkout()).rejects.toMatchObject({ httpStatusCode: 409 });
    });

    it("fails clearly when the VAT rate is missing from Stripe", async () => {
      process.env.STRIPE_TAX_MODE = "tax_rate";
      fake.taxRateStore.length = 0;
      await expect(checkout()).rejects.toMatchObject({ httpStatusCode: 503 });
    });

    it.each([
      ["candidate", () => session(ACCOUNT_TYPE_ENUMS.CANDIDATE, undefined as never, null)],
      ["tenant member", () => session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.MEMBER)],
      ["employer without a tenant", () => session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.ADMIN, null)],
    ])("gives a %s no payment path", async (_label, makeSession) => {
      await expect(checkoutController(request(makeSession(), input()))).rejects.toMatchObject({ httpStatusCode: 403 });
      await expect(
        checkoutQuote(request(makeSession(), { priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL }))
      ).rejects.toMatchObject({ httpStatusCode: 403 });
      expect(fake.calls).not.toContain("customers.create");
      expect(fake.calls).not.toContain("checkout.sessions.create");
    });
  });

  describe("invoice billing (TBD-13)", () => {
    it("is off by default", async () => {
      await expect(checkout(input({ paymentMethod: "invoice" }))).rejects.toMatchObject({ httpStatusCode: 403 });
    });

    it("needs the tenant to be approved even when switched on", async () => {
      process.env.BILLING_INVOICE_PAYMENTS_ENABLED = "true";
      await expect(checkout(input({ paymentMethod: "invoice" }))).rejects.toMatchObject({ httpStatusCode: 403 });
    });

    it("creates an invoiced subscription for an approved tenant", async () => {
      process.env.BILLING_INVOICE_PAYMENTS_ENABLED = "true";
      await BillingAccount.create({ tenantId, invoiceBillingApproved: true });

      const result = await checkout(input({ paymentMethod: "invoice" }));

      const subscription = [...fake.subscriptionStore.values()][0];
      expect(result).toEqual({ method: "invoice", url: null, sessionId: null, subscriptionId: subscription.id });
      expect(subscription).toMatchObject({ collection_method: "send_invoice", days_until_due: 30 });
      expect(fake.calls).not.toContain("checkout.sessions.create");
      expect((await BillingCheckout.findOne({ stripeSessionId: subscription.id }).lean())?.termsVersion).toBe(TERMS);
    });
  });

  describe("getCheckoutStatus", () => {
    it("reports an open checkout with no subscription yet", async () => {
      const { sessionId } = await checkout();
      const status = await getCheckoutStatus(tenantId.toString(), sessionId!);
      expect(status).toEqual({
        status: CHECKOUT_STATUS.OPEN,
        priceCode: "RL-SI-A",
        subscription: null,
        passEndsAt: null,
      });
    });

    it("lets a tenant member check it", async () => {
      const { sessionId } = await checkout();
      const member = session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.MEMBER);
      const response = await checkoutStatus(request(member, {}, { sessionId }));
      expect(response.checkout.status).toBe(CHECKOUT_STATUS.OPEN);
    });

    it("refuses a candidate", async () => {
      const { sessionId } = await checkout();
      const candidate = session(ACCOUNT_TYPE_ENUMS.CANDIDATE, undefined as never, null);
      await expect(checkoutStatus(request(candidate, {}, { sessionId }))).rejects.toMatchObject({
        httpStatusCode: 403,
      });
    });

    it("hides another tenant's checkout", async () => {
      const { sessionId } = await checkout();
      await expect(getCheckoutStatus(new Types.ObjectId().toString(), sessionId!)).rejects.toMatchObject({
        httpStatusCode: 404,
      });
    });
  });

  describe("checkoutBodySchema", () => {
    it("requires the terms box to be ticked", () => {
      const { error } = checkoutBodySchema.validate({ priceCode: "RL-SI-A", acceptTerms: false, termsVersion: TERMS });
      expect(error?.message).toBe("You must accept the terms to continue.");
    });

    it("defaults to Stripe Checkout", () => {
      const { value } = checkoutBodySchema.validate({ priceCode: "RL-SI-A", acceptTerms: true, termsVersion: TERMS });
      expect(value.paymentMethod).toBe("checkout");
    });
  });
});
