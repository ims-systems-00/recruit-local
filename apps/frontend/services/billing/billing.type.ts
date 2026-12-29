import * as yup from 'yup';
import type { ApiResponse } from '@/types/api';
import {
  addOnPurchaseSchema,
  addOnRenewalSchema,
  cancelSubscriptionSchema,
  checkoutSchema,
  planChangeSchema,
} from './billing.validation';

export type CheckoutInput = yup.InferType<typeof checkoutSchema>;
export type PlanChangeInput = yup.InferType<typeof planChangeSchema>;
export type AddOnPurchaseInput = yup.InferType<typeof addOnPurchaseSchema>;
export type AddOnRenewalInput = yup.InferType<typeof addOnRenewalSchema>;
export type CancelSubscriptionInput = yup.InferType<
  typeof cancelSubscriptionSchema
>;

export type BillingApiResponse<T> = ApiResponse<T>;
