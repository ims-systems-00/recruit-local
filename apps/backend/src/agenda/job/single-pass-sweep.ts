import { agenda } from "../config";
import { JOB_NAME } from "../constants";
import { logger } from "../../common/helper";
import { closeExpiredSinglePasses } from "../../v1/modules/billing/single-pass.service";

export const defineSinglePassSweepJob = () => {
  agenda.define(JOB_NAME.SINGLE_PASS_SWEEP, async () => {
    try {
      const { closedJobs } = await closeExpiredSinglePasses();
      if (closedJobs) logger.info(`[single-pass-sweep] Closed ${closedJobs} job(s) whose Single pass ended.`);
    } catch (error) {
      logger.error("[single-pass-sweep] Failed:", error);
      throw error;
    }
  });
};

export const scheduleSinglePassSweepJob = async () => {
  await agenda.every("1 hour", JOB_NAME.SINGLE_PASS_SWEEP);
};
