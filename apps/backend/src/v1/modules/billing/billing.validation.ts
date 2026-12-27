import Joi from "joi";
import { BILLING_PRICE_CODE, FEATURE_STATUS } from "@rl/types";
import { ASSESSMENT_PACKS, MAX_PACKS_PER_CHECKOUT } from "./billing.config";

const priceCode = Joi.string()
  .valid(...Object.values(BILLING_PRICE_CODE))
  .required()
  .label("Price code");

// only assessment packs can be bought more than once in a checkout
const quantity = Joi.when("priceCode", {
  is: Joi.valid(...ASSESSMENT_PACKS.map((pack) => pack.priceCode)),
  then: Joi.number().integer().min(1).max(MAX_PACKS_PER_CHECKOUT).default(1),
  otherwise: Joi.number().valid(1).default(1),
}).label("Quantity");

export const checkoutQuoteBodySchema = Joi.object({ priceCode, quantity });

export const checkoutBodySchema = Joi.object({
  priceCode,
  quantity,
  acceptTerms: Joi.boolean()
    .valid(true)
    .required()
    .messages({ "any.only": "You must accept the terms to continue." })
    .label("Accept terms"),
  termsVersion: Joi.string().max(100).required().label("Terms version"),
  paymentMethod: Joi.string().valid("checkout", "invoice").default("checkout").label("Payment method"),
});

export const planChangePreviewBodySchema = Joi.object({ priceCode });

export const cancelSubscriptionBodySchema = Joi.object({
  reason: Joi.string().trim().max(500).allow("").label("Reason"),
});

export const planChangeBodySchema = Joi.object({
  priceCode,
  acceptTerms: Joi.boolean()
    .valid(true)
    .required()
    .messages({ "any.only": "You must accept the terms to continue." })
    .label("Accept terms"),
  termsVersion: Joi.string().max(100).required().label("Terms version"),
  prorationDate: Joi.number().integer().positive().allow(null).label("Proration date"),
});

export const checkoutSessionParamsSchema = Joi.object({
  sessionId: Joi.string()
    .pattern(/^(cs|sub)_[A-Za-z0-9_]+$/)
    .max(255)
    .required()
    .label("Session id"),
});

export const invoiceParamsSchema = Joi.object({
  invoiceId: Joi.string()
    .pattern(/^in_[A-Za-z0-9]+$/)
    .max(255)
    .required()
    .label("Invoice id"),
});

export const featureKeyParamsSchema = Joi.object({
  key: Joi.string()
    .pattern(/^[a-z0-9_]+$/)
    .max(60)
    .required()
    .label("Feature key"),
});

export const updateFeatureBodySchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(FEATURE_STATUS))
    .required()
    .label("Status"),
});
