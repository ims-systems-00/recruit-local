import Stripe from "stripe";
import { ClientSession } from "mongoose";
import { CHECKOUT_STATUS } from "@rl/types";
import { getStripe } from "../../../.config/stripe";
import { logger } from "../../../common/helper/logger";
import { BillingCheckout } from "../../../models/billing-checkout.model";
import { StripeEvent } from "../../../models/stripe-event.model";
import { prepareSubscriptionSync, retrieveSubscription } from "./subscription-sync.service";
import { prepareInvoiceSync, prepareRefundSync } from "./payment.service";
import { restoreHeldRenewal } from "./renewal.service";
import { grantSinglePass } from "./single-pass.service";
import { grantAssessmentPack } from "./assessment-pack.service";
import { fromUnix, idOf, runInTransaction } from "./billing.utils";

export interface WebhookDeps {
  stripe?: Stripe;
  /** When Stripe objects were read; defaults to now. */
  now?: Date;
}

export type WebhookOutcome = "processed" | "duplicate" | "ignored";

type Apply = (session: ClientSession) => Promise<void>;
type Handler = (event: Stripe.Event, ctx: Required<WebhookDeps>) => Promise<Apply | null>;

const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === 11000;

const syncSubscriptionById = async (ctx: Required<WebhookDeps>, subscriptionId: string) => {
  const subscription = await retrieveSubscription(ctx.stripe, subscriptionId);
  return prepareSubscriptionSync(subscription, ctx.now);
};

const onCheckoutSession: Handler = async (event, ctx) => {
  const checkoutSession = event.data.object as Stripe.Checkout.Session;
  const subscriptionId = idOf(checkoutSession.subscription);
  const syncSubscription = subscriptionId ? await syncSubscriptionById(ctx, subscriptionId) : null;

  if (event.type === "checkout.session.async_payment_failed") {
    logger.warn(`Bacs payment failed for checkout ${checkoutSession.id} (subscription ${subscriptionId}).`);
  }

  return async (session) => {
    await BillingCheckout.updateOne(
      { stripeSessionId: checkoutSession.id },
      { $set: { status: CHECKOUT_STATUS.COMPLETED } },
      { session }
    );
    if (syncSubscription) await syncSubscription(session);
    if (checkoutSession.mode === "payment" && checkoutSession.payment_status === "paid") {
      await grantSinglePass(checkoutSession.id, ctx.now, session);
      await grantAssessmentPack(checkoutSession.id, ctx.now, session);
    }
  };
};

const onSubscription: Handler = async (event, ctx) => {
  const subscription = event.data.object as Stripe.Subscription;
  return syncSubscriptionById(ctx, subscription.id);
};

// the unpaid upgrade had dropped whatever was planned for renewal
const onPendingUpdateExpired: Handler = async (event, ctx) => {
  const subscription = event.data.object as Stripe.Subscription;
  await restoreHeldRenewal(ctx.stripe, subscription.id);
  return syncSubscriptionById(ctx, subscription.id);
};

// an abandoned checkout would otherwise show as open until the tenant starts another one
const onCheckoutExpired: Handler = async (event) => {
  const checkoutSession = event.data.object as Stripe.Checkout.Session;
  return async (session) => {
    await BillingCheckout.updateOne(
      { stripeSessionId: checkoutSession.id, status: CHECKOUT_STATUS.OPEN },
      { $set: { status: CHECKOUT_STATUS.EXPIRED } },
      { session }
    );
  };
};

const HANDLERS: Partial<Record<Stripe.Event.Type, Handler>> = {
  "checkout.session.completed": onCheckoutSession,
  "checkout.session.async_payment_succeeded": onCheckoutSession,
  "checkout.session.async_payment_failed": onCheckoutSession,
  "checkout.session.expired": onCheckoutExpired,
  "customer.subscription.created": onSubscription,
  "customer.subscription.updated": onSubscription,
  "customer.subscription.deleted": onSubscription,
  "customer.subscription.pending_update_expired": onPendingUpdateExpired,
  "invoice.paid": (event, ctx) =>
    prepareInvoiceSync(ctx.stripe, (event.data.object as Stripe.Invoice).id!, ctx.now, "paid"),
  "invoice.payment_failed": (event, ctx) =>
    prepareInvoiceSync(ctx.stripe, (event.data.object as Stripe.Invoice).id!, ctx.now, "failed"),
  "charge.refunded": (event, ctx) => prepareRefundSync(ctx.stripe, (event.data.object as Stripe.Charge).id),
};

/** Applies a verified event once: its id is stored in the same transaction as its changes. */
export const processStripeEvent = async (
  event: Stripe.Event,
  { stripe = getStripe(), now = new Date() }: WebhookDeps = {}
): Promise<WebhookOutcome> => {
  if (await StripeEvent.exists({ eventId: event.id })) return "duplicate";

  const handler = HANDLERS[event.type];
  const apply = handler ? await handler(event, { stripe, now }) : null;

  try {
    await runInTransaction(async (session) => {
      await StripeEvent.create(
        [{ eventId: event.id, type: event.type, livemode: event.livemode, stripeCreatedAt: fromUnix(event.created) }],
        { session }
      );
      if (apply) await apply(session);
    });
  } catch (error) {
    // only a duplicate if this event really is stored; any other clash must fail so Stripe retries
    if (isDuplicateKey(error) && (await StripeEvent.exists({ eventId: event.id }))) return "duplicate";
    throw error;
  }

  return handler ? "processed" : "ignored";
};
