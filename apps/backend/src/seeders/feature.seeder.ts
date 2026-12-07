import { Feature } from "../models/feature.model";
import { logger } from "../common/helper/logger";
import { FEATURE_SEED } from "../v1/modules/billing/billing.features.data";

/** Makes the registry match FEATURE_SEED. Status is only set on insert, so an admin's switch is kept. */
export const featureSeeder = async () => {
  try {
    const result = await Feature.bulkWrite(
      FEATURE_SEED.map(({ status, ...definition }) => ({
        updateOne: {
          filter: { key: definition.key },
          update: { $set: { description: null, limitKey: null, ...definition }, $setOnInsert: { status } },
          upsert: true,
        },
      }))
    );
    const removed = await Feature.deleteMany({ key: { $nin: FEATURE_SEED.map((f) => f.key) } });
    logger.info(
      `Feature seeding completed (${result.upsertedCount} added, ${result.modifiedCount} updated, ${removed.deletedCount} removed).`
    );
  } catch (error) {
    logger.error("Error seeding features", error);
  }
};
