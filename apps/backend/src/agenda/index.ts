import { logger } from "../common/helper";
import { Express } from "express";
import { agenda } from "./config";
import { defineExpireJob } from "./job/expire-job";
import { defineDevAutoVerifyKycJob } from "./job/dev-auto-verify-kyc";
import { definePurgeAgentConversationsJob, schedulePurgeAgentConversationsJob } from "./job/purge-agent-conversations";
import { defineBillingGraceSweepJob, scheduleBillingGraceSweepJob } from "./job/billing-grace-sweep";
import { defineSinglePassSweepJob, scheduleSinglePassSweepJob } from "./job/single-pass-sweep";

export const setupAgenda = (app: Express) => {
  logger.info("Setting up Agenda", app.name);

  defineExpireJob();
  definePurgeAgentConversationsJob();
  defineBillingGraceSweepJob();
  defineSinglePassSweepJob();

  if (process.env.NODE_ENV === "development") {
    defineDevAutoVerifyKycJob();
  }

  // without a listener, agenda's error event throws and takes the process down
  agenda.on("error", (err: Error) => logger.error(`Agenda error: ${err.stack ?? err.message}`));

  agenda
    .start()
    .then(async () => {
      logger.info("Agenda started");
      // Recurring jobs must be scheduled after start; `every` is idempotent on
      // the job name, so restarts do not stack up duplicates.
      await schedulePurgeAgentConversationsJob();
      await scheduleBillingGraceSweepJob();
      await scheduleSinglePassSweepJob();
    })
    .catch((err) => {
      logger.error("Error starting Agenda", err);
    });
};
