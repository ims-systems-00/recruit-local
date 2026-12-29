import * as yup from 'yup';
import { BILLING_PRICE_CODE } from '@rl/types';
import { MAX_ADDONS_PER_PURCHASE, MAX_PACKS_PER_CHECKOUT } from './billing.format';

const priceCode = yup
  .mixed<BILLING_PRICE_CODE>()
  .oneOf(Object.values(BILLING_PRICE_CODE))
  .required('Price code is required');

const acceptTerms = yup
  .boolean()
  .oneOf([true], 'You must accept the terms to continue.')
  .required('You must accept the terms to continue.');

const termsVersion = yup.string().max(100).required('Terms version is required');

// only assessment packs go above 1, the backend checks which
const quantity = yup
  .number()
  .integer()
  .min(1)
  .max(MAX_PACKS_PER_CHECKOUT)
  .optional();

export const priceCodeSchema = yup.object({ priceCode });

export const checkoutQuoteSchema = yup.object({ priceCode, quantity });

export const checkoutSchema = yup.object({
  priceCode,
  quantity,
  acceptTerms,
  termsVersion,
  paymentMethod: yup
    .mixed<'checkout' | 'invoice'>()
    .oneOf(['checkout', 'invoice'])
    .default('checkout'),
});

export const planChangeSchema = yup.object({
  priceCode,
  acceptTerms,
  termsVersion,
  prorationDate: yup.number().integer().positive().nullable().defined(),
});

export const addOnPreviewSchema = yup.object({
  priceCode,
  quantity: yup
    .number()
    .integer()
    .min(1)
    .max(MAX_ADDONS_PER_PURCHASE)
    .required(),
});

export const addOnPurchaseSchema = addOnPreviewSchema.shape({
  currentQuantity: yup.number().integer().min(0).required(),
  prorationDate: yup.number().integer().positive().required(),
  acceptTerms,
  termsVersion,
});

/** quantity is how many to keep from the next renewal. */
export const addOnRenewalSchema = yup.object({
  priceCode,
  quantity: yup.number().integer().min(0).required(),
});

export const cancelSubscriptionSchema = yup.object({
  reason: yup.string().trim().max(500, 'Keep the reason under 500 characters.'),
});

export const invoiceIdSchema = yup
  .string()
  .matches(/^in_[A-Za-z0-9]+$/, 'Invalid invoice')
  .required();

export const checkoutSessionIdSchema = yup
  .string()
  .matches(/^(cs|sub)_[A-Za-z0-9_]+$/, 'Invalid checkout session')
  .required();
