import mongoose, { Schema } from "mongoose";
import { MongoServerError } from "mongodb";
import { describe, expect, it } from "vitest";
import { BILLING_INTERVAL } from "@rl/types";
import { useTestDb } from "../helpers/db";
import {
  addDays,
  addMonths,
  fromUnix,
  idOf,
  monthlyPeriodEnd,
  monthlyPeriodStart,
  periodMonths,
  runInTransaction,
  unix,
} from "../../src/v1/modules/billing/billing.utils";

const Thing = mongoose.model("UtilsThing", new Schema({ key: String }));

const transient = () => {
  const error = new MongoServerError({ message: "Write conflict" });
  error.addErrorLabel("TransientTransactionError");
  return error;
};

describe("billing utils", () => {
  it("adds calendar months and days in UTC", () => {
    expect(addMonths(new Date("2027-01-31T10:00:00Z"), 1)).toEqual(new Date("2027-02-28T10:00:00Z"));
    expect(addDays(new Date("2027-03-01T09:00:00Z"), 7)).toEqual(new Date("2027-03-08T09:00:00Z"));
  });

  it("knows a year is 12 months and a one-off has no period", () => {
    expect(periodMonths(BILLING_INTERVAL.YEAR)).toBe(12);
    expect(periodMonths(BILLING_INTERVAL.ONE_OFF)).toBe(0);
  });

  it("converts to and from Stripe timestamps", () => {
    const date = new Date("2027-03-01T09:00:00Z");
    expect(fromUnix(unix(date))).toEqual(date);
    expect(fromUnix(null)).toBeNull();
  });

  it("reads an id from a Stripe field either way", () => {
    expect(idOf("sub_1")).toBe("sub_1");
    expect(idOf({ id: "sub_1" })).toBe("sub_1");
    expect(idOf(null)).toBeUndefined();
  });

  describe("monthlyPeriodStart", () => {
    const at = (iso: string) => new Date(iso);

    it("starts each month on the anchor's day", () => {
      const anchor = at("2027-01-14T09:00:00Z");
      expect(monthlyPeriodStart(anchor, at("2027-03-13T23:59:00Z"))).toEqual(at("2027-02-14T09:00:00Z"));
      expect(monthlyPeriodStart(anchor, at("2027-03-14T09:00:00Z"))).toEqual(at("2027-03-14T09:00:00Z"));
      expect(monthlyPeriodStart(anchor, at("2027-12-20T00:00:00Z"))).toEqual(at("2027-12-14T09:00:00Z"));
    });

    it("uses the month's last day when the anchor's day doesn't exist", () => {
      const anchor = at("2027-01-31T10:00:00Z");
      expect(monthlyPeriodStart(anchor, at("2027-02-28T09:59:00Z"))).toEqual(anchor);
      expect(monthlyPeriodStart(anchor, at("2027-02-28T10:00:00Z"))).toEqual(at("2027-02-28T10:00:00Z"));
      expect(monthlyPeriodStart(anchor, at("2027-03-30T00:00:00Z"))).toEqual(at("2027-02-28T10:00:00Z"));
      expect(monthlyPeriodStart(anchor, at("2027-03-31T10:00:00Z"))).toEqual(at("2027-03-31T10:00:00Z"));
    });

    it("keeps the anchor's day after a short month", () => {
      expect(monthlyPeriodStart(at("2027-01-31T10:00:00Z"), at("2027-04-30T12:00:00Z"))).toEqual(
        at("2027-04-30T10:00:00Z")
      );
    });

    it("returns the anchor when now is not past it", () => {
      const anchor = at("2027-05-01T00:00:00Z");
      expect(monthlyPeriodStart(anchor, anchor)).toEqual(anchor);
      expect(monthlyPeriodStart(anchor, at("2027-04-30T00:00:00Z"))).toEqual(anchor);
    });
  });

  describe("monthlyPeriodEnd", () => {
    const at = (iso: string) => new Date(iso);

    it("ends on the anchor's day next month", () => {
      const anchor = at("2027-01-14T09:00:00Z");
      expect(monthlyPeriodEnd(anchor, at("2027-03-13T23:59:00Z"))).toEqual(at("2027-03-14T09:00:00Z"));
      expect(monthlyPeriodEnd(anchor, at("2027-03-14T09:00:00Z"))).toEqual(at("2027-04-14T09:00:00Z"));
    });

    it("goes back to the anchor's day after a short month", () => {
      const anchor = at("2027-01-31T10:00:00Z");
      expect(monthlyPeriodEnd(anchor, at("2027-02-28T10:00:00Z"))).toEqual(at("2027-03-31T10:00:00Z"));
    });

    it("ends a month after the anchor when now is not past it", () => {
      const anchor = at("2027-05-01T00:00:00Z");
      expect(monthlyPeriodEnd(anchor, at("2027-04-30T00:00:00Z"))).toEqual(at("2027-06-01T00:00:00Z"));
    });
  });

  describe("runInTransaction", () => {
    useTestDb();

    it("retries a transient error and commits once", async () => {
      let attempts = 0;
      await runInTransaction(async (session) => {
        attempts += 1;
        await Thing.create([{ key: "a" }], { session });
        if (attempts === 1) throw transient();
      });

      expect(attempts).toBe(2);
      expect(await Thing.countDocuments()).toBe(1);
    });

    it("doesn't retry other errors", async () => {
      let attempts = 0;
      await expect(
        runInTransaction(async () => {
          attempts += 1;
          throw new Error("boom");
        })
      ).rejects.toThrow("boom");
      expect(attempts).toBe(1);
    });
  });
});
