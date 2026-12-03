import { Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ACCOUNT_TYPE_ENUMS,
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  BILLING_PRODUCT_CODE,
  PLAN_TIER,
  SUBSCRIPTION_STATUS,
  USER_ROLE_ENUMS,
} from "@rl/types";
import { useTestDb } from "../helpers/db";
import { BillingSubscription } from "../../src/models/billing-subscription.model";
import { Tenant } from "../../src/models/tenant.model";
import { User } from "../../src/models/user.model";
import { GraceNotice, runGraceSweep } from "../../src/v1/modules/billing/grace.service";
import { canCreateAdverts, hasPaidAccess } from "../../src/v1/modules/billing/entitlement.service";
import { getGraceReminderDays, getLiveAdvertsAfterGrace } from "../../src/v1/modules/billing/billing.config";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const FAILED_AT = new Date("2027-03-01T09:00:00Z");
const at = (days: number, hours = 1) => new Date(FAILED_AT.getTime() + days * DAY + hours * HOUR);

describe("grace period", () => {
  useTestDb();

  let tenantId: Types.ObjectId;
  let notices: GraceNotice[];
  const notify = (notice: GraceNotice) => {
    notices.push(notice);
  };
  const sweep = (now: Date) => runGraceSweep({ notify, now });

  const addUser = (email: string, role: USER_ROLE_ENUMS, type = ACCOUNT_TYPE_ENUMS.EMPLOYER, tenant = tenantId) =>
    User.collection.insertOne({ email, role, type, tenantId: tenant, firstName: "A", lastName: "B" });

  const subscribe = (overrides: Record<string, unknown> = {}) =>
    BillingSubscription.create({
      tenantId,
      tier: PLAN_TIER.SILVER,
      productCode: BILLING_PRODUCT_CODE.SILVER,
      priceCode: BILLING_PRICE_CODE.SILVER_ANNUAL,
      priceVersion: 1,
      interval: BILLING_INTERVAL.YEAR,
      status: SUBSCRIPTION_STATUS.PAST_DUE,
      pastDueAt: FAILED_AT,
      graceEndsAt: new Date(FAILED_AT.getTime() + 7 * DAY),
      stripeSubscriptionId: "sub_1",
      stripeCustomerId: "cus_1",
      ...overrides,
    });

  beforeEach(async () => {
    delete process.env.BILLING_GRACE_REMINDER_DAYS;
    delete process.env.BILLING_LIVE_ADVERTS_AFTER_GRACE;
    notices = [];
    tenantId = new Types.ObjectId();
    await Tenant.collection.insertOne({ _id: tenantId, name: "Acme Ltd" });
    await addUser("admin@acme.test", USER_ROLE_ENUMS.ADMIN);
    await addUser("member@acme.test", USER_ROLE_ENUMS.MEMBER);
  });

  afterEach(() => {
    delete process.env.BILLING_GRACE_REMINDER_DAYS;
  });

  describe("access", () => {
    it("blocks new adverts once the grace period after a failed payment is over", async () => {
      await subscribe();

      expect(await hasPaidAccess(tenantId, at(3))).toBe(true);
      expect(await canCreateAdverts(tenantId, at(3))).toBe(true);

      expect(await hasPaidAccess(tenantId, at(7))).toBe(false);
      expect(await canCreateAdverts(tenantId, at(7))).toBe(false);
    });

    it("gives paid access to an active plan", async () => {
      await subscribe({ status: SUBSCRIPTION_STATUS.ACTIVE, pastDueAt: null, graceEndsAt: null });
      expect(await hasPaidAccess(tenantId)).toBe(true);
      expect(await canCreateAdverts(tenantId)).toBe(true);
    });

    it("lets a tenant without a plan keep posting adverts, as today", async () => {
      expect(await hasPaidAccess(tenantId)).toBe(false);
      expect(await canCreateAdverts(tenantId)).toBe(true);
    });

    it("keeps live adverts by default (TBD-11)", () => {
      expect(getLiveAdvertsAfterGrace()).toBe("keep");
      process.env.BILLING_LIVE_ADVERTS_AFTER_GRACE = "delete";
      expect(() => getLiveAdvertsAfterGrace()).toThrow(/must be one of keep/);
    });
  });

  describe("reminder emails", () => {
    it("emails the tenant admin on the day the payment fails", async () => {
      await subscribe();

      const result = await sweep(at(0));

      expect(result).toEqual({ reminders: 1, paused: 0 });
      expect(notices).toEqual([
        {
          kind: "reminder",
          to: "admin@acme.test",
          organisationName: "Acme Ltd",
          planName: "Silver",
          graceEndsAt: new Date(FAILED_AT.getTime() + 7 * DAY),
          daysLeft: 7,
          billingUrl: "http://localhost:3000/recruiter/upgrade-plan",
        },
      ]);
    });

    it("never sends the same reminder twice", async () => {
      await subscribe();
      await sweep(at(0));
      await sweep(at(0, 2));
      await sweep(at(1));
      expect(notices).toHaveLength(1);
    });

    it("sends reminders on days 0, 3 and 6", async () => {
      await subscribe();
      for (let day = 0; day < 7; day += 1) await sweep(at(day));

      expect(notices.map((n) => n.daysLeft)).toEqual([7, 4, 1]);
      expect((await BillingSubscription.findOne().lean())?.graceRemindersSent).toEqual([0, 3, 6]);
    });

    it("sends one catch-up email if the job missed some runs", async () => {
      await subscribe();
      await sweep(at(4));

      expect(notices).toHaveLength(1);
      expect((await BillingSubscription.findOne().lean())?.graceRemindersSent).toEqual([0, 3]);
    });

    it("tells the admin once when the grace period ends", async () => {
      await subscribe();
      await sweep(at(7));
      await sweep(at(8));

      expect(notices).toHaveLength(1);
      expect(notices[0]).toMatchObject({ kind: "paused", daysLeft: 0 });
    });

    it("stops once the plan is paid again", async () => {
      await subscribe();
      await sweep(at(0));
      await BillingSubscription.updateOne(
        {},
        { $set: { status: SUBSCRIPTION_STATUS.ACTIVE, pastDueAt: null, graceEndsAt: null, graceRemindersSent: [] } }
      );

      await sweep(at(3));
      await sweep(at(8));

      expect(notices).toHaveLength(1);
    });

    it("emails every admin of the tenant and nobody else", async () => {
      await addUser("second-admin@acme.test", USER_ROLE_ENUMS.ADMIN);
      await addUser("other@elsewhere.test", USER_ROLE_ENUMS.ADMIN, ACCOUNT_TYPE_ENUMS.EMPLOYER, new Types.ObjectId());
      await subscribe();

      await sweep(at(0));

      expect(notices.map((n) => n.to).sort()).toEqual(["admin@acme.test", "second-admin@acme.test"]);
    });

    it("skips a tenant with no admin without failing the run", async () => {
      await User.deleteMany({});
      await subscribe();

      await expect(sweep(at(0))).resolves.toEqual({ reminders: 0, paused: 0 });
      expect((await BillingSubscription.findOne().lean())?.graceRemindersSent).toEqual([]);
    });

    it("uses the configured reminder days", async () => {
      process.env.BILLING_GRACE_REMINDER_DAYS = "1, 5, 5, 9, x";
      expect(getGraceReminderDays()).toEqual([1, 5]);

      await subscribe();
      for (let day = 0; day < 7; day += 1) await sweep(at(day));

      expect(notices.map((n) => n.daysLeft)).toEqual([6, 2]);
    });
  });
});
