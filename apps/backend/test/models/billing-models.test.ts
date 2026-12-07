import { Types } from "mongoose";
import { beforeAll, describe, expect, it } from "vitest";
import {
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  CATALOGUE_PRICE_STATUS,
  CHECKOUT_STATUS,
  FEATURE_STATUS,
  PAYMENT_STATUS,
  PAYMENT_TYPE,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { CataloguePrice } from "../../src/models/catalogue-price.model";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { BillingCheckout } from "../../src/models/billing-checkout.model";
import { Payment } from "../../src/models/payment.model";
import { StripeEvent } from "../../src/models/stripe-event.model";
import { Feature } from "../../src/models/feature.model";

const DUPLICATE_KEY = /E11000/;

const price = (overrides: Record<string, unknown> = {}) => ({
  productCode: BILLING_PRODUCT_CODE.SILVER,
  priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
  tier: PLAN_TIER.SILVER,
  version: 1,
  unitAmount: 238800,
  taxCode: "txcd_10103001",
  interval: BILLING_INTERVAL.YEAR,
  minimumTermMonths: 12,
  ...overrides,
});

const subscription = (overrides: Record<string, unknown> = {}) => ({
  tenantId: new Types.ObjectId(),
  tier: PLAN_TIER.GOLD,
  productCode: BILLING_PRODUCT_CODE.GOLD,
  priceCode: BILLING_PRICE_CODE.GOLD_ANNUAL,
  priceVersion: 1,
  interval: BILLING_INTERVAL.YEAR,
  status: SUBSCRIPTION_STATUS.ACTIVE,
  stripeSubscriptionId: "sub_1",
  stripeCustomerId: "cus_1",
  ...overrides,
});

const payment = (overrides: Record<string, unknown> = {}) => ({
  tenantId: new Types.ObjectId(),
  type: PAYMENT_TYPE.SUBSCRIPTION,
  status: PAYMENT_STATUS.PAID,
  currency: "gbp",
  netAmount: 238800,
  taxAmount: 47760,
  grossAmount: 286560,
  ...overrides,
});

describe("billing models", () => {
  useTestDb();

  beforeAll(async () => {
    await Promise.all(
      [CataloguePrice, BillingAccount, BillingSubscription, BillingCheckout, Payment, StripeEvent, Feature].map((m) =>
        m.init()
      )
    );
  });

  describe("CataloguePrice", () => {
    it("defaults new prices to draft gbp", async () => {
      const doc = await CataloguePrice.create(price());
      expect(doc.status).toBe(CATALOGUE_PRICE_STATUS.DRAFT);
      expect(doc.currency).toBe("gbp");
    });

    it("rejects the same version twice", async () => {
      await CataloguePrice.create(price());
      await expect(CataloguePrice.create(price())).rejects.toThrow(DUPLICATE_KEY);
    });

    it("allows only one active version per price code", async () => {
      await CataloguePrice.create(price({ version: 1, status: CATALOGUE_PRICE_STATUS.ACTIVE }));
      await CataloguePrice.create(price({ version: 2, status: CATALOGUE_PRICE_STATUS.DRAFT }));
      await expect(CataloguePrice.create(price({ version: 3, status: CATALOGUE_PRICE_STATUS.ACTIVE }))).rejects.toThrow(
        DUPLICATE_KEY
      );
    });

    it("keeps retired versions next to the active one", async () => {
      await CataloguePrice.create(price({ version: 1, status: CATALOGUE_PRICE_STATUS.RETIRED }));
      await CataloguePrice.create(price({ version: 2, status: CATALOGUE_PRICE_STATUS.ACTIVE }));
      expect(await CataloguePrice.countDocuments({ priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL })).toBe(2);
    });

    it("rejects amounts that aren't whole pence", async () => {
      await expect(CataloguePrice.create(price({ unitAmount: 2388.5 }))).rejects.toThrow(/whole number of pence/);
    });

    it("rejects a Stripe price linked twice but allows many unsynced prices", async () => {
      await CataloguePrice.create(price({ version: 1 }));
      await CataloguePrice.create(price({ version: 2 }));
      await CataloguePrice.create(price({ version: 3, stripePriceId: "price_1" }));
      await expect(CataloguePrice.create(price({ version: 4, stripePriceId: "price_1" }))).rejects.toThrow(
        DUPLICATE_KEY
      );
    });

    it("rejects the monthly interval", async () => {
      await expect(CataloguePrice.create(price({ interval: "month" }))).rejects.toThrow(/interval/);
    });
  });

  describe("BillingAccount", () => {
    it("allows one account per tenant", async () => {
      const tenantId = new Types.ObjectId();
      await BillingAccount.create({ tenantId });
      await expect(BillingAccount.create({ tenantId })).rejects.toThrow(DUPLICATE_KEY);
    });

    it("allows many accounts without a Stripe customer yet", async () => {
      await BillingAccount.create({ tenantId: new Types.ObjectId() });
      await BillingAccount.create({ tenantId: new Types.ObjectId() });
      expect(await BillingAccount.countDocuments()).toBe(2);
    });
  });

  describe("BillingSubscription", () => {
    it("rejects the same Stripe subscription twice", async () => {
      await BillingSubscription.create(subscription());
      await expect(BillingSubscription.create(subscription())).rejects.toThrow(DUPLICATE_KEY);
    });

    it("stores a pending downgrade", async () => {
      const effectiveAt = new Date("2027-12-02T00:00:00Z");
      const doc = await BillingSubscription.create(
        subscription({
          pendingChange: {
            tier: PLAN_TIER.SILVER,
            priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
            priceVersion: 1,
            effectiveAt,
          },
        })
      );
      expect(doc.pendingChange?.effectiveAt).toEqual(effectiveAt);
      expect(doc.pendingChange?.stripeScheduleId).toBeNull();
    });
  });

  describe("Payment", () => {
    it("rejects the same invoice twice", async () => {
      await Payment.create(payment({ stripeInvoiceId: "in_1" }));
      await expect(Payment.create(payment({ stripeInvoiceId: "in_1" }))).rejects.toThrow(DUPLICATE_KEY);
    });

    it("rejects the same payment intent twice", async () => {
      await Payment.create(payment({ stripePaymentIntentId: "pi_1" }));
      await expect(Payment.create(payment({ stripePaymentIntentId: "pi_1" }))).rejects.toThrow(DUPLICATE_KEY);
    });

    it("allows many payments without Stripe ids", async () => {
      await Payment.create(payment());
      await Payment.create(payment());
      expect(await Payment.countDocuments()).toBe(2);
    });

    it("starts with nothing refunded", async () => {
      const doc = await Payment.create(payment());
      expect(doc.refundedAmount).toBe(0);
      expect(doc.refunds).toHaveLength(0);
    });
  });

  it("rejects the same checkout session twice", async () => {
    const checkout = {
      tenantId: new Types.ObjectId(),
      userId: new Types.ObjectId(),
      priceCode: BILLING_PRICE_CODE.BRONZE_ANNUAL,
      priceVersion: 1,
      cataloguePriceId: new Types.ObjectId(),
      termsVersion: "2026-12-01",
      termsAcceptedAt: new Date(),
      stripeSessionId: "cs_test_1",
    };
    const doc = await BillingCheckout.create(checkout);
    expect(doc.status).toBe(CHECKOUT_STATUS.OPEN);
    await expect(BillingCheckout.create(checkout)).rejects.toThrow(DUPLICATE_KEY);
  });

  it("rejects the same Stripe event twice", async () => {
    const event = { eventId: "evt_1", type: "invoice.paid", livemode: false, stripeCreatedAt: new Date() };
    await StripeEvent.create(event);
    await expect(StripeEvent.create(event)).rejects.toThrow(DUPLICATE_KEY);
  });

  it("defaults features to coming soon and rejects duplicate keys", async () => {
    const doc = await Feature.create({ key: "careers_page", label: "Careers page" });
    expect(doc.status).toBe(FEATURE_STATUS.COMING_SOON);
    await expect(Feature.create({ key: "careers_page", label: "Again" })).rejects.toThrow(DUPLICATE_KEY);
  });
});
