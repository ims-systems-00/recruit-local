import Stripe from "stripe";
import {
  BILLING_PRICE_CODE,
  InvoiceDetailDto,
  InvoiceDto,
  InvoiceLineDto,
  SubscriptionAddOnDto,
  SubscriptionDto,
} from "@rl/types";
import { IBillingSubscriptionInput } from "../../../models/billing-subscription.model";
import { addOnName, getInvoiceIssuer, TIER_DISPLAY_NAMES } from "./billing.config";

type SubscriptionLike = IBillingSubscriptionInput & { _id: unknown };

const iso = (date?: Date | null) => (date ? date.toISOString() : null);
const fromUnix = (seconds?: number | null) => (seconds ? new Date(seconds * 1000).toISOString() : null);

export const invoiceTaxAmount = (invoice: Pick<Stripe.Invoice, "total_taxes">) =>
  (invoice.total_taxes ?? []).reduce((sum, tax) => sum + tax.amount, 0);

/** One entry per add-on, even when some were bought at an older price. */
export const toAddOnDtos = (
  addOns: Array<{ priceCode: BILLING_PRICE_CODE; quantity: number }> = []
): SubscriptionAddOnDto[] => {
  const totals = new Map<BILLING_PRICE_CODE, number>();
  for (const { priceCode, quantity } of addOns) totals.set(priceCode, (totals.get(priceCode) ?? 0) + quantity);
  return [...totals]
    .filter(([, quantity]) => quantity > 0)
    .map(([priceCode, quantity]) => ({ priceCode, name: addOnName(priceCode), quantity }));
};

const toAddOnRemovalDto = ({ addOns, pendingAddOns }: SubscriptionLike): SubscriptionDto["pendingAddOnRemoval"] => {
  if (!pendingAddOns) return null;
  const kept = pendingAddOns.addOns.map(({ priceCode, quantity }) => ({ priceCode, quantity: -quantity }));
  return { effectiveAt: pendingAddOns.effectiveAt.toISOString(), addOns: toAddOnDtos([...(addOns ?? []), ...kept]) };
};

export const toSubscriptionDto = (doc: SubscriptionLike): SubscriptionDto => ({
  id: String(doc._id),
  tier: doc.tier,
  name: TIER_DISPLAY_NAMES[doc.tier],
  priceCode: doc.priceCode,
  priceVersion: doc.priceVersion,
  interval: doc.interval,
  status: doc.status,
  currentPeriodStart: iso(doc.currentPeriodStart),
  currentPeriodEnd: iso(doc.currentPeriodEnd),
  renewsAt: doc.cancelAtPeriodEnd ? null : iso(doc.currentPeriodEnd),
  commitmentEndAt: iso(doc.commitmentEndAt),
  cancelAtPeriodEnd: Boolean(doc.cancelAtPeriodEnd),
  endsAt: doc.cancelAtPeriodEnd ? iso(doc.cancelAt ?? doc.currentPeriodEnd) : iso(doc.endedAt),
  pastDueAt: iso(doc.pastDueAt),
  graceEndsAt: iso(doc.graceEndsAt),
  pendingChange: doc.pendingChange
    ? {
        tier: doc.pendingChange.tier,
        name: TIER_DISPLAY_NAMES[doc.pendingChange.tier],
        priceCode: doc.pendingChange.priceCode,
        effectiveAt: doc.pendingChange.effectiveAt.toISOString(),
      }
    : null,
  addOns: toAddOnDtos(doc.addOns),
  pendingAddOnRemoval: toAddOnRemovalDto(doc),
});

export const toInvoiceDto = (invoice: Stripe.Invoice): InvoiceDto => ({
  id: invoice.id!,
  number: invoice.number,
  status: invoice.status,
  createdAt: new Date(invoice.created * 1000).toISOString(),
  currency: invoice.currency,
  netAmount: invoice.total_excluding_tax ?? invoice.subtotal,
  taxAmount: invoiceTaxAmount(invoice),
  grossAmount: invoice.total,
  amountPaid: invoice.amount_paid,
  hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
  pdfUrl: invoice.invoice_pdf ?? null,
});

type PaymentSummary = Pick<InvoiceDetailDto, "paymentMethod" | "paymentReference">;

const addressLines = (address: Stripe.Address | null) =>
  address
    ? [address.line1, address.line2, address.city, address.state, address.postal_code, address.country].filter(
        (line): line is string => Boolean(line)
      )
    : [];

const toInvoiceLineDto = (line: Stripe.InvoiceLineItem): InvoiceLineDto => {
  const unitAmount = line.pricing?.unit_amount_decimal;
  return {
    id: line.id,
    description: line.description,
    periodStart: fromUnix(line.period?.start),
    periodEnd: fromUnix(line.period?.end),
    quantity: line.quantity ?? 1,
    unitAmount: unitAmount == null ? null : Math.round(Number(unitAmount.toString())),
    netAmount: line.amount,
    taxAmount: (line.taxes ?? []).reduce((sum, tax) => sum + tax.amount, 0),
  };
};

export const toPaymentMethod = (charge: Stripe.Charge): InvoiceDetailDto["paymentMethod"] => {
  const details = charge.payment_method_details;
  if (!details) return null;
  if (details.card) return { type: details.type, brand: details.card.brand, last4: details.card.last4 };
  if (details.bacs_debit) return { type: details.type, brand: null, last4: details.bacs_debit.last4 };
  return { type: details.type, brand: null, last4: null };
};

export const toInvoiceDetailDto = (invoice: Stripe.Invoice, payment: PaymentSummary): InvoiceDetailDto => {
  const issuer = getInvoiceIssuer();
  return {
    ...toInvoiceDto(invoice),
    paidAt: fromUnix(invoice.status_transitions?.paid_at),
    billedTo: {
      name: invoice.customer_name,
      email: invoice.customer_email,
      address: addressLines(invoice.customer_address),
    },
    issuer: { name: issuer.name ?? invoice.account_name, email: issuer.email, address: issuer.address },
    ...payment,
    lines: invoice.lines.data.map(toInvoiceLineDto),
  };
};
