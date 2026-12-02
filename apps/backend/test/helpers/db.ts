import { randomUUID } from "crypto";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, inject } from "vitest";

// one replica set per run (see global-setup.ts), one database per test file
export const useTestDb = ({ autoIndex = true } = {}) => {
  beforeAll(async () => {
    await mongoose.connect(inject("mongoUri"), { dbName: `rl-test-${randomUUID()}`, autoIndex });
  });

  afterEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
};
