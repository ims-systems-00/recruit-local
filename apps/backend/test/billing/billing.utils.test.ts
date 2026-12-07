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
