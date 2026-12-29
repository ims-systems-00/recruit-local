import Stripe from "stripe";
import { ClientSession } from "mongoose";
import { BILLING_PRICE_CODE, PAYMENT_STATUS, PAYMENT_TYPE, SUBSCRIPTION_STATUS } from "@rl/types";
import { logger } from "../../../common/helper/logger";
import { BillingSubscription } from "../../../models/billing-subscription.model";
import { CataloguePrice } from "../../../models/catalogue-price.model";
import { Payment } from "../../../models/payment.model";
import { getGracePeriodDays } from "./billing.config";
import { isAssessmentPack } from "./assessment-pack.service";
import { invoiceTaxAmount } from "./billing.dto";
import { addDays, fromUnix, idOf } from "./billing.utils";
import { prepareSubscriptionSync, resolveTenantId, retrieveSubscription } from "./subscription-sync.service";

type InvoiceOutcome = "paid" | "failed";

const REFUND_STATUSES = [PAYMENT_STATUS.REFUNDED, PAYMENT_STATUS.PARTIALLY_REFUNDED];

// a late "failed" never undoes a payment, and nothing undoes a refund
const nextPaymentStatus = (current: PAYMENT_STATUS | undefined, outcome: InvoiceOutcome) => {
  if (current && REFUND_STATUSES.includes(current)) return current;
  if (outcome === "failed" && current === PAYMENT_STATUS.PAID) return current;
  return outcome === "paid" ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.FAILED;
};

const paymentTypeFor = (stripeSubscriptionId: string | null, priceCode?: BILLING_PRICE_CODE | null) => {
  if (stripeSubscriptionId) return PAYMENT_TYPE.SUBSCRIPTION;
  if (isAssessmentPack(priceCode)) return PAYMENT_TYPE.AI_ASSESSMENTS;
  return PAYMENT_TYPE.ADVERT;
};

/** Records an invoice as a payment and re-syncs its subscription; a failure starts the grace period once. */
export const prepareInvoiceSync = async (stripe: Stripe, invoiceId: string, now: Date, outcome: InvoiceOutcome) => {
  const invoice = await stripe.invoices.retrieve(invoiceId, { expand: ["payments"] });
  const details = invoice.parent?.subscription_details;
  const stripeSubscriptionId = idOf(details?.subscription) ?? null;

  const tenantId = await resolveTenantId(details?.metadata, idOf(invoice.customer));
  if (!tenantId) {
    logger.warn(`Stripe invoice ${invoice.id} has no RecruitLocal tenant; ignored.`);
    return null;
  }

  const subscriptionSync = stripeSubscriptionId
    ? await prepareSubscriptionSync(await retrieveSubscription(stripe, stripeSubscriptionId), now)
    : null;

  const linePriceIds = invoice.lines.data.map((line) => idOf(line.pricing?.price_details?.price)).filter(Boolean);
  const prices = await CataloguePrice.find({ stripePriceId: { $in: linePriceIds } }).lean();
  // a renewal bills add-ons too, and is recorded under its plan
  const linePrices = linePriceIds.map((id) => prices.find(({ stripePriceId }) => stripePriceId === id));
  const price = linePrices.find((linePrice) => linePrice?.tier) ?? linePrices[0] ?? null;
  const stripePayment = invoice.payments?.data.find((p) => p.status === "paid") ?? invoice.payments?.data[0];
  const paymentIntentId = idOf(stripePayment?.payment.payment_intent);
  const chargeId = idOf(stripePayment?.payment.charge);
  const netAmount = invoice.total_excluding_tax ?? invoice.subtotal;
  const taxAmount = invoiceTaxAmount(invoice);
  const graceEndsAt = addDays(now, getGracePeriodDays());
  const paidAt = fromUnix(invoice.status_transitions.paid_at) ?? now;

  return async (session: ClientSession) => {
    if (subscriptionSync) await subscriptionSync(session);
    const subscription = stripeSubscriptionId
      ? await BillingSubscription.findOne({ stripeSubscriptionId }).session(session)
      : null;

    if (invoice.total < 0) {
      logger.warn(`Stripe invoice ${invoice.id} is a credit (${invoice.total}); no payment recorded.`);
    } else {
      const existing = await Payment.findOne({ stripeInvoiceId: invoice.id }).session(session);
      await Payment.updateOne(
        { stripeInvoiceId: invoice.id },
        {
          $set: {
            tenantId,
            type: paymentTypeFor(stripeSubscriptionId, price?.priceCode),
            status: nextPaymentStatus(existing?.status, outcome),
            currency: invoice.currency,
            netAmount,
            taxAmount,
            grossAmount: invoice.total,
            priceCode: price?.priceCode ?? null,
            priceVersion: price?.version ?? null,
            subscriptionId: subscription?._id ?? null,
            stripeSubscriptionId,
            paidAt: outcome === "paid" ? paidAt : (existing?.paidAt ?? null),
            ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
            ...(chargeId ? { stripeChargeId: chargeId } : {}),
          },
        },
        { upsert: true, session, runValidators: true }
      );
    }

    if (outcome === "failed" && subscription?.status === SUBSCRIPTION_STATUS.PAST_DUE && !subscription.graceEndsAt) {
      await BillingSubscription.updateOne(
        { _id: subscription._id },
        { $set: { pastDueAt: now, graceEndsAt, graceRemindersSent: [], gracePausedNotifiedAt: null } },
        { session }
      );
    }
  };
};

/** Records refunds against the payment. TODO(TBD-09): refund policy; access isn't changed here. */
export const prepareRefundSync = async (stripe: Stripe, chargeId: string) => {
  const charge = await stripe.charges.retrieve(chargeId);
  const refunds = await stripe.refunds.list({ charge: chargeId, limit: 100 }).autoPagingToArray({ limit: 10_000 });
  const paymentIntentId = idOf(charge.payment_intent);
  const recorded = refunds
    .filter((refund) => refund.status === "succeeded" || refund.status === "pending")
    .map((refund) => ({
      stripeRefundId: refund.id,
      amount: refund.amount,
      reason: refund.reason ?? null,
      refundedAt: new Date(refund.created * 1000),
    }));

  return async (session: ClientSession) => {
    const payment = await Payment.findOne({
      $or: [{ stripeChargeId: charge.id }, ...(paymentIntentId ? [{ stripePaymentIntentId: paymentIntentId }] : [])],
    }).session(session);
    if (!payment) {
      logger.warn(`Refund on charge ${charge.id} has no matching payment; ignored.`);
      return;
    }

    const refundedAmount = charge.amount_refunded;
    const status =
      refundedAmount >= payment.grossAmount
        ? PAYMENT_STATUS.REFUNDED
        : refundedAmount > 0
          ? PAYMENT_STATUS.PARTIALLY_REFUNDED
          : payment.status;

    await Payment.updateOne(
      { _id: payment._id },
      { $set: { stripeChargeId: charge.id, refundedAmount, refunds: recorded, status } },
      { session, runValidators: true }
    );
  };
};
