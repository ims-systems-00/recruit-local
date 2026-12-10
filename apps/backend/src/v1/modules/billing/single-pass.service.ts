import { ClientSession, Types } from "mongoose";
import { BILLING_PRICE_CODE, JOBS_STATUS_ENUMS, SUBSCRIPTION_STATUS } from "@rl/types";
import { logger } from "../../../common/helper/logger";
import { BillingAccount } from "../../../models/billing-account.model";
import { BillingCheckout } from "../../../models/billing-checkout.model";
import { BillingSubscription } from "../../../models/billing-subscription.model";
import { Job } from "../../../models/job.model";
import { SINGLE_PASS_DAYS } from "./billing.config";
import { addDays, runInTransaction } from "./billing.utils";

/** Pass end for a purchase made now. */
export const nextPassEnd = (currentEndsAt: Date | null | undefined, now: Date) =>
  addDays(currentEndsAt && currentEndsAt > now ? currentEndsAt : now, SINGLE_PASS_DAYS);

export const getPassEndsAt = async (tenantId: string | Types.ObjectId) => {
  const account = await BillingAccount.findOne({ tenantId }, { singlePassEndsAt: 1 }).lean();
  return account?.singlePassEndsAt ?? null;
};

/** Adds 30 days to the tenant's pass for a paid Single checkout. A checkout only ever does this once. */
export const grantSinglePass = async (stripeSessionId: string, now: Date, session: ClientSession) => {
  const checkout = await BillingCheckout.findOne({
    stripeSessionId,
    priceCode: BILLING_PRICE_CODE.ADVERT,
    passEndsAt: null,
  }).session(session);
  if (!checkout) return;

  const account = await BillingAccount.findOne({ tenantId: checkout.tenantId }).session(session);
  const passEndsAt = nextPassEnd(account?.singlePassEndsAt, now);

  await BillingAccount.updateOne(
    { tenantId: checkout.tenantId },
    { $set: { singlePassEndsAt: passEndsAt, singlePassClosedAt: null } },
    { upsert: true, session }
  );
  await BillingCheckout.updateOne({ _id: checkout._id }, { $set: { passEndsAt } }, { session });
};

/** Closes the live jobs of tenants whose Single pass has ended. Tenants on a plan keep theirs; each ended pass is handled once. */
export const closeExpiredSinglePasses = async ({ now = new Date() }: { now?: Date } = {}) => {
  const ended = await BillingAccount.find({ singlePassEndsAt: { $lte: now }, singlePassClosedAt: null })
    .select("tenantId singlePassEndsAt")
    .lean();
  let closedJobs = 0;

  for (const account of ended) {
    closedJobs += await runInTransaction(async (session) => {
      // a pass extended since the find no longer matches, so it's left alone
      const claim = await BillingAccount.updateOne(
        { _id: account._id, singlePassEndsAt: account.singlePassEndsAt, singlePassClosedAt: null },
        { $set: { singlePassClosedAt: now } },
        { session }
      );
      if (claim.modifiedCount !== 1) return 0;

      const onPlan = await BillingSubscription.exists({
        tenantId: account.tenantId,
        status: { $in: [SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.PAST_DUE] },
      }).session(session);
      if (onPlan) return 0;

      const { modifiedCount } = await Job.updateMany(
        { tenantId: account.tenantId, status: JOBS_STATUS_ENUMS.OPEN, "deleteMarker.status": false },
        { $set: { status: JOBS_STATUS_ENUMS.CLOSED } },
        { session }
      );
      if (modifiedCount) logger.info(`Closed ${modifiedCount} job(s) for tenant ${account.tenantId}: Single pass ended.`);
      return modifiedCount;
    });
  }

  return { closedJobs };
};
