import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Stripe from "stripe";
import { getStripe, getStripeWebhookSecret, resetStripeClient } from "../../src/.config/stripe";

const ENV_KEYS = ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_ALLOW_LIVE_KEYS"] as const;

describe("stripe config", () => {
  const saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    ENV_KEYS.forEach((key) => {
      saved[key] = process.env[key];
      delete process.env[key];
    });
    resetStripeClient();
  });

  afterEach(() => {
    ENV_KEYS.forEach((key) => {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    });
    resetStripeClient();
  });

  it("throws when the secret key is missing", () => {
    expect(() => getStripe()).toThrow("STRIPE_SECRET_KEY is not set.");
  });

  it("blocks live keys by default", () => {
    process.env.STRIPE_SECRET_KEY = "sk_live_123";
    expect(() => getStripe()).toThrow(/Live Stripe keys are blocked/);
  });

  it("allows live keys only when opted in", () => {
    process.env.STRIPE_SECRET_KEY = "sk_live_123";
    process.env.STRIPE_ALLOW_LIVE_KEYS = "true";
    expect(getStripe()).toBeInstanceOf(Stripe);
  });

  it("returns a cached client for test keys", () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_123";
    const first = getStripe();
    expect(first).toBeInstanceOf(Stripe);
    expect(getStripe()).toBe(first);
  });

  it("requires the webhook secret", () => {
    expect(() => getStripeWebhookSecret()).toThrow("STRIPE_WEBHOOK_SECRET is not set.");
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_123";
    expect(getStripeWebhookSecret()).toBe("whsec_123");
  });
});
