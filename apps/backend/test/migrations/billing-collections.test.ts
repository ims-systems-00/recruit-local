import mongoose, { Model } from "mongoose";
import { describe, expect, it } from "vitest";
import { useTestDb } from "../helpers/db";
import migration from "../../src/migrations/20261202120000-billing-collections.js";
import planChangesMigration from "../../src/migrations/20261202130000-billing-plan-changes.js";
import limitGuardsMigration from "../../src/migrations/20261204120000-billing-limit-guards.js";
import usageMigration from "../../src/migrations/20261211120000-billing-usage.js";
import addOnChangesMigration from "../../src/migrations/20261229120000-billing-addon-changes.js";
import { BillingAddOnChange } from "../../src/models/billing-addon-change.model";
import { BillingPlanChange } from "../../src/models/billing-plan-change.model";
import { BillingLimitGuard } from "../../src/models/billing-limit-guard.model";
import { BillingUsage } from "../../src/models/billing-usage.model";
import { CataloguePrice } from "../../src/models/catalogue-price.model";
import { BillingAccount } from "../../src/models/billing-account.model";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { BillingCheckout } from "../../src/models/billing-checkout.model";
import { Payment } from "../../src/models/payment.model";
import { StripeEvent } from "../../src/models/stripe-event.model";
import { Feature } from "../../src/models/feature.model";

const MODELS: Model<any>[] = [
  CataloguePrice,
  BillingAccount,
  BillingSubscription,
  BillingCheckout,
  Payment,
  StripeEvent,
  Feature,
  BillingPlanChange,
  BillingLimitGuard,
  BillingUsage,
  BillingAddOnChange,
];

type IndexSpec = { key: unknown; unique?: boolean; partialFilterExpression?: unknown };

const normalise = (specs: IndexSpec[]) =>
  specs
    .map(({ key, unique, partialFilterExpression }) =>
      JSON.stringify({ key, unique: Boolean(unique), partial: partialFilterExpression ?? null })
    )
    .sort();

const db = () => mongoose.connection.db!;

describe("billing collections migration", () => {
  // only the migration may build indexes here
  useTestDb({ autoIndex: false });

  it("creates exactly the indexes the schemas declare", async () => {
    await migration.up(db());
    await planChangesMigration.up(db());
    await limitGuardsMigration.up(db());
    await usageMigration.up(db());
    await addOnChangesMigration.up(db());

    for (const model of MODELS) {
      const fromSchema = model.schema.indexes().map(([key, options]) => ({ key, ...options }) as IndexSpec);
      const fromDb = (await db().collection(model.collection.collectionName).indexes()).filter(
        (index) => index.name !== "_id_"
      ) as IndexSpec[];

      expect(normalise(fromDb), model.modelName).toEqual(normalise(fromSchema));
    }
  });

  it("can run twice", async () => {
    await migration.up(db());
    await expect(migration.up(db())).resolves.not.toThrow();
  });

  it("refuses to roll back while payments hold data", async () => {
    await migration.up(db());
    await db().collection("payments").insertOne({ grossAmount: 1 });
    await expect(migration.down(db())).rejects.toThrow(/Refusing to drop "payments"/);
  });

  it("refuses to roll back plan changes while they hold accepted terms", async () => {
    await planChangesMigration.up(db());
    await db().collection("billingplanchanges").insertOne({ termsVersion: "2026-12-01" });
    await expect(planChangesMigration.down(db())).rejects.toThrow(/Refusing to drop "billingplanchanges"/);
  });

  it("refuses to roll back add-on changes while they hold accepted terms", async () => {
    await addOnChangesMigration.up(db());
    await db().collection("billingaddonchanges").insertOne({ termsVersion: "2026-12-01" });
    await expect(addOnChangesMigration.down(db())).rejects.toThrow(/Refusing to drop "billingaddonchanges"/);
  });

  it("drops the collections when they're empty", async () => {
    await migration.up(db());
    await migration.down(db());
    const names = (await db().listCollections().toArray()).map((c) => c.name);
    expect(names).not.toContain("payments");
    expect(names).not.toContain("catalogueprices");
  });
});
