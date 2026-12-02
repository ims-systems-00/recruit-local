import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();
import { connectDB } from "../.config/database";
import { logger } from "../common/helper/logger";
import { syncCatalogue } from "../v1/modules/billing/billing.catalogue.sync";

/**
 * Pushes the billing catalogue (billing.catalogue.data.ts) to the database and Stripe: products,
 * prices, the VAT tax rate and the customer portal configuration. Safe to re-run.
 *
 * Usage:
 *   pnpm --filter @rl/backend stripe:sync:dev               apply
 *   pnpm --filter @rl/backend stripe:sync:dev -- --dry-run  show what would change, write nothing
 */
const run = async () => {
  const dryRun = process.argv.includes("--dry-run");

  await connectDB();
  logger.info(`Syncing billing catalogue to Stripe${dryRun ? " — DRY RUN, nothing will be written" : ""}`);

  const actions = await syncCatalogue({ dryRun });
  for (const { target, ref, action, detail } of actions) {
    const verb = dryRun && action !== "unchanged" ? `would ${action}` : action;
    logger.info(`${target.padEnd(8)} ${ref.padEnd(16)} ${verb}${detail ? ` (${detail})` : ""}`);
  }

  const changes = actions.filter((a) => a.action !== "unchanged").length;
  logger.info(changes ? `${changes} change(s)${dryRun ? " pending" : " applied"}.` : "Everything is up to date.");
};

run()
  .catch((error) => {
    logger.error(`Stripe sync failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.connection.close());
