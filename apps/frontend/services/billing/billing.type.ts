import * as yup from 'yup';
import type { ApiResponse } from '@/types/api';
import {
  cancelSubscriptionSchema,
  checkoutSchema,
  planChangeSchema,
} from './billing.validation';

export type CheckoutInput = yup.InferType<typeof checkoutSchema>;
export type PlanChangeInput = yup.InferType<typeof planChangeSchema>;
export type CancelSubscriptionInput = yup.InferType<
  typeof cancelSubscriptionSchema
>;

export type BillingApiResponse<T> = ApiResponse<T>;
