import { ClientSession, Types } from "mongoose";
import { BILLING_PRICE_CODE } from "@rl/types";
import { BillingAssessmentPack } from "../../../models/billing-assessment-pack.model";
import { BillingCheckout } from "../../../models/billing-checkout.model";
import { ASSESSMENT_PACKS } from "./billing.config";

export const findAssessmentPack = (priceCode: BILLING_PRICE_CODE | null | undefined) =>
  ASSESSMENT_PACKS.find((pack) => pack.priceCode === priceCode) ?? null;

/** Assessments in one pack of this price, or null when it isn't a pack. */
export const packSize = (priceCode: BILLING_PRICE_CODE | null | undefined) =>
  findAssessmentPack(priceCode)?.assessments ?? null;

export const isAssessmentPack = (priceCode: BILLING_PRICE_CODE | null | undefined) => packSize(priceCode) !== null;

/** Assessments a pack checkout added, or null until it's paid. */
export const assessmentsFromCheckout = async (checkoutId: string | Types.ObjectId) => {
  const pack = await BillingAssessmentPack.findOne({ checkoutId }, { assessments: 1 }).lean();
  return pack?.assessments ?? null;
};

const usableFilter = (tenantId: string | Types.ObjectId, now: Date) => ({
  tenantId,
  remaining: { $gt: 0 },
  $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
});

/** Bought assessments the tenant can still use. */
export const packBalance = async (
  tenantId: string | Types.ObjectId,
  { now = new Date(), session }: { now?: Date; session?: ClientSession } = {}
) => {
  const packs = await BillingAssessmentPack.find(usableFilter(tenantId, now), { remaining: 1 })
    .session(session ?? null)
    .lean();
  return packs.reduce((total, pack) => total + pack.remaining, 0);
};

/** Takes one assessment from the oldest usable pack. Null when there's none left. */
export const takeFromPack = async (tenantId: string | Types.ObjectId, now: Date, session: ClientSession) => {
  const pack = await BillingAssessmentPack.findOneAndUpdate(
    usableFilter(tenantId, now),
    { $inc: { remaining: -1 } },
    { sort: { purchasedAt: 1, _id: 1 }, projection: { _id: 1 }, session }
  ).lean();
  return pack ? (pack._id as Types.ObjectId) : null;
};

/** Adds the assessments from a paid pack checkout. A checkout only ever does this once. */
export const grantAssessmentPack = async (stripeSessionId: string, now: Date, session: ClientSession) => {
  const checkout = await BillingCheckout.findOne({
    stripeSessionId,
    priceCode: { $in: ASSESSMENT_PACKS.map((pack) => pack.priceCode) },
  }).session(session);
  if (!checkout) return;

  const assessments = packSize(checkout.priceCode)! * (checkout.quantity ?? 1);
  await BillingAssessmentPack.updateOne(
    { checkoutId: checkout._id },
    {
      $setOnInsert: {
        tenantId: checkout.tenantId,
        priceCode: checkout.priceCode,
        assessments,
        remaining: assessments,
        purchasedAt: now,
        expiresAt: null,
      },
    },
    { upsert: true, session }
  );
};
