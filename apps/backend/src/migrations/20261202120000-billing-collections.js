/**
 * Indexes for the billing collections. Dev builds these via mongoose autoIndex;
 * this covers prod. Must stay identical to the schema indexes (a test checks).
 * Idempotent, createIndex is a no-op when the index exists.
 *
 * `down` drops the collections, but refuses while payments or subscriptions
 * hold data so a rollback can't wipe financial records.
 */
const PROTECTED = ["payments", "billingsubscriptions"];
const COLLECTIONS = [
  "catalogueprices",
  "billingaccounts",
  "billingsubscriptions",
  "billingcheckouts",
  "payments",
  "stripeevents",
  "features",
];

const whenString = (field) => ({ partialFilterExpression: { [field]: { $type: "string" } } });

module.exports = {
  async up(db) {
    const prices = db.collection("catalogueprices");
    await prices.createIndex({ priceCode: 1, version: 1 }, { unique: true });
    await prices.createIndex({ priceCode: 1 }, { unique: true, partialFilterExpression: { status: "active" } });
    await prices.createIndex({ stripePriceId: 1 }, { unique: true, ...whenString("stripePriceId") });

    const accounts = db.collection("billingaccounts");
    await accounts.createIndex({ tenantId: 1 }, { unique: true });
    await accounts.createIndex({ stripeCustomerId: 1 }, { unique: true, ...whenString("stripeCustomerId") });

    const subscriptions = db.collection("billingsubscriptions");
    await subscriptions.createIndex({ stripeSubscriptionId: 1 }, { unique: true });
    await subscriptions.createIndex({ tenantId: 1, status: 1 });
    await subscriptions.createIndex({ status: 1, graceEndsAt: 1 });

    const checkouts = db.collection("billingcheckouts");
    await checkouts.createIndex({ stripeSessionId: 1 }, { unique: true });
    await checkouts.createIndex({ tenantId: 1, createdAt: -1 });

    const payments = db.collection("payments");
    await payments.createIndex({ stripeInvoiceId: 1 }, { unique: true, ...whenString("stripeInvoiceId") });
    await payments.createIndex({ stripePaymentIntentId: 1 }, { unique: true, ...whenString("stripePaymentIntentId") });
    await payments.createIndex({ stripeChargeId: 1 });
    await payments.createIndex({ tenantId: 1, createdAt: -1 });

    await db.collection("stripeevents").createIndex({ eventId: 1 }, { unique: true });
    await db.collection("features").createIndex({ key: 1 }, { unique: true });
  },

  async down(db) {
    for (const name of PROTECTED) {
      const count = await db.collection(name).countDocuments({}, { limit: 1 });
      if (count > 0) throw new Error(`Refusing to drop "${name}": it holds data. Export or remove it by hand first.`);
    }

    for (const name of COLLECTIONS) {
      const [exists] = await db.listCollections({ name }).toArray();
      if (exists) await db.collection(name).drop();
    }
  },
};
