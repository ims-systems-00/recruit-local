import { agenda } from "../config";
import { JOB_NAME } from "../constants";
import { logger } from "../../common/helper";
import { BillingPaymentFailedEmail, BillingPlanPausedEmail } from "../../v1/modules/email";
import { GraceNotifier, runGraceSweep } from "../../v1/modules/billing/grace.service";

const sendGraceEmail: GraceNotifier = ({ kind, to, organisationName, planName, graceEndsAt, daysLeft, billingUrl }) => {
  const payload = {
    organisationName,
    planName,
    graceEndsOn: graceEndsAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
    daysLeft,
    link: billingUrl,
  };
  const email = kind === "reminder" ? new BillingPaymentFailedEmail(payload) : new BillingPlanPausedEmail(payload);
  email.to(to).send();
};

export const defineBillingGraceSweepJob = () => {
  agenda.define(JOB_NAME.BILLING_GRACE_SWEEP, async () => {
    try {
      const { reminders, paused } = await runGraceSweep({ notify: sendGraceEmail });
      if (reminders || paused) {
        logger.info(`[billing-grace-sweep] Sent ${reminders} payment reminder(s) and ${paused} paused notice(s).`);
      }
    } catch (error) {
      logger.error("[billing-grace-sweep] Failed:", error);
      throw error;
    }
  });
};

export const scheduleBillingGraceSweepJob = async () => {
  await agenda.every("1 hour", JOB_NAME.BILLING_GRACE_SWEEP);
};
