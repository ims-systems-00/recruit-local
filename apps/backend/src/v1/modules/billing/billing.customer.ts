import Stripe from "stripe";
import { BillingAccount } from "../../../models/billing-account.model";
import { Tenant } from "../../../models/tenant.model";
import { User } from "../../../models/user.model";

/** One Stripe customer per tenant, created on first checkout and reused after. */
export const ensureStripeCustomer = async (stripe: Stripe, tenantId: string, userId: string) => {
  const existing = await BillingAccount.findOne({ tenantId }).lean();
  if (existing?.stripeCustomerId) return existing;

  const [tenant, user] = await Promise.all([
    Tenant.findById(tenantId).select("name").lean(),
    User.findById(userId).select("email").lean(),
  ]);

  // same key for concurrent first checkouts, so Stripe returns one customer
  const customer = await stripe.customers.create(
    { name: tenant?.name, email: user?.email, metadata: { tenantId } },
    { idempotencyKey: `rl-customer-${tenantId}` }
  );

  return BillingAccount.findOneAndUpdate(
    { tenantId },
    { $set: { stripeCustomerId: customer.id } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
};
