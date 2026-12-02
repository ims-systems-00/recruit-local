import Stripe from "stripe";
import { NextFunction, Request, Response } from "express";
import { getStripeWebhookSecret } from "../../../.config/stripe";
import { logger } from "../../../common/helper/logger";
import { processStripeEvent, WebhookDeps } from "./billing.webhook.events";

// Stripe's default; anything signed earlier is treated as a replay
const SIGNATURE_TOLERANCE_SECONDS = 300;

/** Needs the raw body: mount with express.raw() before express.json(). */
export const createStripeWebhookHandler =
  (deps: WebhookDeps = {}) =>
  async (req: Request, res: Response, next: NextFunction) => {
    let event: Stripe.Event;
    try {
      event = Stripe.webhooks.constructEvent(
        req.body,
        req.header("stripe-signature") ?? "",
        getStripeWebhookSecret(),
        SIGNATURE_TOLERANCE_SECONDS
      );
    } catch (error) {
      if (error instanceof Stripe.errors.StripeSignatureVerificationError) {
        logger.warn(`Rejected Stripe webhook: ${error.message}`);
        return res.status(400).json({ message: "Invalid Stripe signature." });
      }
      return next(error);
    }

    try {
      const outcome = await processStripeEvent(event, deps);
      return res.status(200).json({ received: true, outcome });
    } catch (error) {
      logger.error(`Stripe webhook ${event.id} (${event.type}) failed: ${(error as Error).message}`);
      return next(error);
    }
  };
