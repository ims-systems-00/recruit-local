'use server';

import type {
  AddOnPreviewDto,
  AddOnPurchaseResultDto,
  BILLING_PRICE_CODE,
  BillingOverviewDto,
  CancelSubscriptionResultDto,
  CheckoutQuoteDto,
  CheckoutResultDto,
  CheckoutStatusDto,
  FeatureComparisonDto,
  InvoiceDetailDto,
  InvoiceDto,
  PlanChangePreviewDto,
  PlanChangeResultDto,
  PlanUsageDto,
  PortalSessionDto,
  PricingResponseDto,
  SubscriptionDto,
} from '@rl/types';
import { axiosServer } from '@/lib/http/axios.server';
import { handleServerError } from '@/lib/http/handleServerError';
import type {
  AddOnPurchaseInput,
  AddOnRenewalInput,
  BillingApiResponse,
  CancelSubscriptionInput,
  CheckoutInput,
  PlanChangeInput,
} from './billing.type';
import {
  addOnPreviewSchema,
  addOnPurchaseSchema,
  addOnRenewalSchema,
  cancelSubscriptionSchema,
  checkoutQuoteSchema,
  checkoutSchema,
  checkoutSessionIdSchema,
  invoiceIdSchema,
  planChangeSchema,
  priceCodeSchema,
} from './billing.validation';

const API_ENDPOINT = '/billing';
const PUBLIC_API_ENDPOINT = '/public/pricing';

export async function getPricing(): Promise<
  BillingApiResponse<PricingResponseDto>
> {
  try {
    const res = await axiosServer.get(PUBLIC_API_ENDPOINT);
    return { success: true, data: res.data.pricing, message: res.data.message };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch pricing');
  }
}

export async function getFeatureComparison(): Promise<
  BillingApiResponse<FeatureComparisonDto>
> {
  try {
    const res = await axiosServer.get(`${PUBLIC_API_ENDPOINT}/compare`);
    return {
      success: true,
      data: res.data.comparison,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch plan features');
  }
}

export async function getCheckoutQuote(
  priceCode: BILLING_PRICE_CODE,
  quantity = 1,
): Promise<BillingApiResponse<CheckoutQuoteDto>> {
  try {
    const payload = await checkoutQuoteSchema.validate({ priceCode, quantity });
    const res = await axiosServer.post(
      `${API_ENDPOINT}/checkout/quote`,
      payload,
    );
    return { success: true, data: res.data.quote, message: res.data.message };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch the order summary');
  }
}

export async function startCheckout(
  input: CheckoutInput,
): Promise<BillingApiResponse<CheckoutResultDto>> {
  try {
    const payload = await checkoutSchema.validate(input, {
      abortEarly: false,
      stripUnknown: true,
    });
    const res = await axiosServer.post(`${API_ENDPOINT}/checkout`, payload);
    return {
      success: true,
      data: res.data.checkout,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed to start checkout');
  }
}

export async function getCheckoutStatus(
  sessionId: string,
): Promise<BillingApiResponse<CheckoutStatusDto>> {
  try {
    await checkoutSessionIdSchema.validate(sessionId);
    const res = await axiosServer.get(
      `${API_ENDPOINT}/checkout/${encodeURIComponent(sessionId)}`,
    );
    return {
      success: true,
      data: res.data.checkout,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed to check the payment');
  }
}

export async function getBillingOverview(): Promise<
  BillingApiResponse<BillingOverviewDto>
> {
  try {
    const res = await axiosServer.get(`${API_ENDPOINT}/subscription`);
    return { success: true, data: res.data.billing, message: res.data.message };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch your plan');
  }
}

export async function getInvoices(): Promise<BillingApiResponse<InvoiceDto[]>> {
  try {
    const res = await axiosServer.get(`${API_ENDPOINT}/invoices`);
    return {
      success: true,
      data: res.data.invoices ?? [],
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch invoices');
  }
}

export async function getUsage(): Promise<BillingApiResponse<PlanUsageDto>> {
  try {
    const res = await axiosServer.get(`${API_ENDPOINT}/usage`);
    return { success: true, data: res.data.usage, message: res.data.message };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch your plan usage');
  }
}

export async function getInvoice(
  invoiceId: string,
): Promise<BillingApiResponse<InvoiceDetailDto>> {
  try {
    await invoiceIdSchema.validate(invoiceId);
    const res = await axiosServer.get(
      `${API_ENDPOINT}/invoices/${encodeURIComponent(invoiceId)}`,
    );
    return { success: true, data: res.data.invoice, message: res.data.message };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch the invoice');
  }
}

export async function previewPlanChange(
  priceCode: BILLING_PRICE_CODE,
): Promise<BillingApiResponse<PlanChangePreviewDto>> {
  try {
    const payload = await priceCodeSchema.validate({ priceCode });
    const res = await axiosServer.post(
      `${API_ENDPOINT}/subscription/change/preview`,
      payload,
    );
    return { success: true, data: res.data.preview, message: res.data.message };
  } catch (error) {
    return handleServerError(error, 'Failed to preview the plan change');
  }
}

export async function changePlan(
  input: PlanChangeInput,
): Promise<BillingApiResponse<PlanChangeResultDto>> {
  try {
    const payload = await planChangeSchema.validate(input, {
      abortEarly: false,
      stripUnknown: true,
    });
    const res = await axiosServer.post(
      `${API_ENDPOINT}/subscription/change`,
      payload,
    );
    return { success: true, data: res.data.change, message: res.data.message };
  } catch (error) {
    return handleServerError(error, 'Failed to change your plan');
  }
}

export async function previewAddOn(
  priceCode: BILLING_PRICE_CODE,
  quantity: number,
): Promise<BillingApiResponse<AddOnPreviewDto>> {
  try {
    const payload = await addOnPreviewSchema.validate({ priceCode, quantity });
    const res = await axiosServer.post(
      `${API_ENDPOINT}/subscription/add-ons/preview`,
      payload,
    );
    return { success: true, data: res.data.preview, message: res.data.message };
  } catch (error) {
    return handleServerError(error, 'Failed to price this add-on');
  }
}

export async function buyAddOn(
  input: AddOnPurchaseInput,
): Promise<BillingApiResponse<AddOnPurchaseResultDto>> {
  try {
    const payload = await addOnPurchaseSchema.validate(input, {
      abortEarly: false,
      stripUnknown: true,
    });
    const res = await axiosServer.post(
      `${API_ENDPOINT}/subscription/add-ons`,
      payload,
    );
    return {
      success: true,
      data: res.data.purchase,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed to buy this add-on');
  }
}

export async function setAddOnRenewal(
  input: AddOnRenewalInput,
): Promise<BillingApiResponse<SubscriptionDto>> {
  try {
    const payload = await addOnRenewalSchema.validate(input, {
      abortEarly: false,
      stripUnknown: true,
    });
    const res = await axiosServer.put(
      `${API_ENDPOINT}/subscription/add-ons/renewal`,
      payload,
    );
    return {
      success: true,
      data: res.data.subscription,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed to change your add-ons');
  }
}

export async function cancelPendingChange(): Promise<
  BillingApiResponse<SubscriptionDto>
> {
  try {
    const res = await axiosServer.delete(
      `${API_ENDPOINT}/subscription/pending-change`,
    );
    return {
      success: true,
      data: res.data.subscription,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed to cancel the scheduled change');
  }
}

export async function cancelSubscription(
  input: CancelSubscriptionInput = {},
): Promise<BillingApiResponse<CancelSubscriptionResultDto>> {
  try {
    const payload = await cancelSubscriptionSchema.validate(input, {
      stripUnknown: true,
    });
    const res = await axiosServer.post(
      `${API_ENDPOINT}/subscription/cancel`,
      payload,
    );
    return {
      success: true,
      data: res.data.cancellation,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed to cancel your plan');
  }
}

export async function keepSubscription(): Promise<
  BillingApiResponse<SubscriptionDto>
> {
  try {
    const res = await axiosServer.post(`${API_ENDPOINT}/subscription/keep`);
    return {
      success: true,
      data: res.data.subscription,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed to keep your plan');
  }
}

export async function createBillingPortalSession(): Promise<
  BillingApiResponse<PortalSessionDto>
> {
  try {
    const res = await axiosServer.post(`${API_ENDPOINT}/portal`);
    return { success: true, data: res.data.portal, message: res.data.message };
  } catch (error) {
    return handleServerError(error, 'Failed to open the billing portal');
  }
}
