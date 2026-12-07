import mongoose, { Schema } from "mongoose";
import { describe, expect, it } from "vitest";
import { useTestDb } from "../helpers/db";
import { withTransaction } from "../../src/common/helper/database-transaction";

const Thing = mongoose.model("SmokeThing", new Schema({ key: { type: String, unique: true } }));

describe("test database", () => {
  useTestDb();

  it("commits a transaction", async () => {
    await Thing.init();
    await withTransaction(async (session) => {
      await Thing.create([{ key: "a" }], { session });
    });
    expect(await Thing.countDocuments()).toBe(1);
  });

  it("rolls back a failed transaction", async () => {
    await Thing.init();
    await expect(
      withTransaction(async (session) => {
        await Thing.create([{ key: "b" }], { session });
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");
    expect(await Thing.countDocuments()).toBe(0);
  });
});
