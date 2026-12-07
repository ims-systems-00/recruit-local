import { ACCOUNT_TYPE_ENUMS, SUBSCRIPTION_STATUS, USER_ROLE_ENUMS } from "@rl/types";
import { Types } from "mongoose";
import { logger } from "../../../common/helper/logger";
import { BillingSubscription, IBillingSubscriptionDoc } from "../../../models/billing-subscription.model";
import { Tenant } from "../../../models/tenant.model";
import { User } from "../../../models/user.model";
import { getBillingPageUrl, getGracePeriodDays, getGraceReminderDays, TIER_DISPLAY_NAMES } from "./billing.config";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface GraceNotice {
  kind: "reminder" | "paused";
  to: string;
  organisationName: string;
  planName: string;
  graceEndsAt: Date;
  daysLeft: number;
  billingUrl: string;
}

export type GraceNotifier = (notice: GraceNotice) => void | Promise<void>;

export interface GraceSweepResult {
  reminders: number;
  paused: number;
}

const adminEmails = async (tenantId: Types.ObjectId) => {
  const admins = await User.find({
    tenantId,
    type: ACCOUNT_TYPE_ENUMS.EMPLOYER,
    role: USER_ROLE_ENUMS.ADMIN,
    "deleteMarker.status": { $ne: true },
  })
    .select("email")
    .lean();
  return admins.map((admin) => admin.email).filter(Boolean);
};

const notifyAdmins = async (
  subscription: IBillingSubscriptionDoc,
  recipients: string[],
  kind: GraceNotice["kind"],
  now: Date,
  notify: GraceNotifier
) => {
  const tenant = await Tenant.findById(subscription.tenantId).select("name").lean();
  const graceEndsAt = subscription.graceEndsAt!;

  for (const to of recipients) {
    await notify({
      kind,
      to,
      organisationName: tenant?.name ?? "your organisation",
      planName: TIER_DISPLAY_NAMES[subscription.tier],
      graceEndsAt,
      daysLeft: Math.max(0, Math.ceil((graceEndsAt.getTime() - now.getTime()) / DAY_MS)),
      billingUrl: getBillingPageUrl(),
    });
  }
};

/** Emails tenant admins on the reminder days and once when grace ends; each email is claimed before sending. */
export const runGraceSweep = async ({
  notify,
  now = new Date(),
}: {
  notify: GraceNotifier;
  now?: Date;
}): Promise<GraceSweepResult> => {
  const reminderDays = getGraceReminderDays();
  const result: GraceSweepResult = { reminders: 0, paused: 0 };
  const pastDue = await BillingSubscription.find({
    status: SUBSCRIPTION_STATUS.PAST_DUE,
    graceEndsAt: { $ne: null },
  }).lean();

  for (const lean of pastDue) {
    const subscription = lean as IBillingSubscriptionDoc;
    const recipients = await adminEmails(subscription.tenantId);
    if (recipients.length === 0) {
      logger.warn(`Tenant ${subscription.tenantId} is past due but has no admin to email.`);
      continue;
    }

    if (subscription.graceEndsAt! <= now) {
      const claim = await BillingSubscription.updateOne(
        { _id: subscription._id, gracePausedNotifiedAt: null },
        { $set: { gracePausedNotifiedAt: now } }
      );
      if (claim.modifiedCount === 1) {
        await notifyAdmins(subscription, recipients, "paused", now, notify);
        result.paused += 1;
      }
      continue;
    }

    const startedAt =
      subscription.pastDueAt ?? new Date(subscription.graceEndsAt!.getTime() - getGracePeriodDays() * DAY_MS);
    const daysIn = Math.floor((now.getTime() - startedAt.getTime()) / DAY_MS);
    const sent = subscription.graceRemindersSent ?? [];
    const due = reminderDays.filter((day) => day <= daysIn && !sent.includes(day));
    if (due.length === 0) continue;

    // if the job missed a run, catch up with one email rather than several
    const claim = await BillingSubscription.updateOne(
      { _id: subscription._id, graceRemindersSent: { $nin: due } },
      { $addToSet: { graceRemindersSent: { $each: due } } }
    );
    if (claim.modifiedCount === 1) {
      await notifyAdmins(subscription, recipients, "reminder", now, notify);
      result.reminders += 1;
    }
  }

  return result;
};
