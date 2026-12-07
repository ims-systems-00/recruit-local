import Stripe from "stripe";

let client: Stripe | null = null;

const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
};

export const isLiveKey = (key: string) => key.startsWith("sk_live_") || key.startsWith("rk_live_");

export const getStripe = (): Stripe => {
  if (client) return client;

  const secretKey = requireEnv("STRIPE_SECRET_KEY");
  if (isLiveKey(secretKey) && process.env.STRIPE_ALLOW_LIVE_KEYS !== "true") {
    throw new Error("Live Stripe keys are blocked. Use a test key, or set STRIPE_ALLOW_LIVE_KEYS=true to go live.");
  }

  client = new Stripe(secretKey, { maxNetworkRetries: 2 });
  return client;
};

export const getStripeWebhookSecret = (): string => requireEnv("STRIPE_WEBHOOK_SECRET");

export const resetStripeClient = () => {
  client = null;
};
