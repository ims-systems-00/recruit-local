import { Feature } from "../models/feature.model";
import { logger } from "../common/helper/logger";
import { FEATURE_SEED } from "../v1/modules/billing/billing.features.data";

/** Inserts missing features only, so statuses switched by an admin are kept. */
export const featureSeeder = async () => {
  try {
    const result = await Feature.bulkWrite(
      FEATURE_SEED.map((feature) => ({
        updateOne: { filter: { key: feature.key }, update: { $setOnInsert: feature }, upsert: true },
      }))
    );
    logger.info(`Feature seeding completed (${result.upsertedCount} added).`);
  } catch (error) {
    logger.error("Error seeding features", error);
  }
};
