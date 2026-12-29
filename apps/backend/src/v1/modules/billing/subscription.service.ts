import Stripe from "stripe";
import {
  BillingOverviewDto,
  CancelSubscriptionResultDto,
  InvoiceDetailDto,
  InvoiceDto,
  PortalSessionDto,
  PricingAmountDto,
  SUBSCRIPTION_STATUS,
  SubscriptionDto,
} from "@rl/types";
import { getStripe } from "../../../.config/stripe";
import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "../../../common/helper/errors/api-error";
import { BillingAccount } from "../../../models/billing-account.model";
import { BillingSubscription, IBillingSubscriptionInput } from "../../../models/billing-subscription.model";
import { CataloguePrice } from "../../../models/catalogue-price.model";
import { getPortalReturnUrl, LIVE_SUBSCRIPTION_STATUSES } from "./billing.config";
import { toInvoiceDetailDto, toInvoiceDto, toPaymentMethod, toSubscriptionDto } from "./billing.dto";
import { getEntitlements } from "./entitlement.service";
import { toAmount } from "./pricing.service";
import { findPortalConfiguration } from "./stripe-setup.service";
import { syncSubscriptionNow } from "./subscription-sync.service";
import { idOf, unix } from "./billing.utils";

interface Deps {
  stripe?: Stripe;
  now?: Date;
}

const INVOICE_LIMIT = 24;

const findCurrentSubscription = (tenantId: string) =>
  BillingSubscription.findOne({ tenantId, status: { $in: LIVE_SUBSCRIPTION_STATUSES } })
    .sort({ createdAt: -1 })
    .lean();

export const requireCurrentSubscription = async (tenantId: string) => {
  const subscription = await findCurrentSubscription(tenantId);
  if (!subscription) throw new NotFoundException("Your organisation doesn't have a plan.");
  return subscription;
};

export const loadSubscriptionDto = async (id: unknown) =>
  toSubscriptionDto((await BillingSubscription.findById(id).lean())!);

const requireStripeCustomer = async (tenantId: string) => {
  const account = await BillingAccount.findOne({ tenantId }).lean();
  if (!account?.stripeCustomerId) throw new NotFoundException("No billing account yet. Buy a plan first.");
  return account.stripeCustomerId;
};

const getNextPayment = async (subscription: IBillingSubscriptionInput): Promise<PricingAmountDto | null> => {
  if (subscription.cancelAtPeriodEnd) return null;
  const { priceCode, priceVersion } = subscription.pendingChange ?? subscription;
  const addOns = subscription.pendingAddOns?.addOns ?? subscription.addOns ?? [];
  const lines = [{ priceCode, priceVersion, quantity: 1 }, ...addOns];

  const prices = await CataloguePrice.find({
    $or: lines.map((line) => ({ priceCode: line.priceCode, version: line.priceVersion })),
  }).lean();
  let netAmount = 0;
  for (const line of lines) {
    const price = prices.find((entry) => entry.priceCode === line.priceCode && entry.version === line.priceVersion);
    // no total is better than a wrong one
    if (!price) return null;
    netAmount += price.unitAmount * line.quantity;
  }
  return toAmount(netAmount);
};

export const getOverview = async (tenantId: string, { now = new Date() }: Deps = {}): Promise<BillingOverviewDto> => {
  const subscription = await findCurrentSubscription(tenantId);
  const [nextPayment, entitlements] = await Promise.all([
    subscription ? getNextPayment(subscription) : null,
    getEntitlements(tenantId, now),
  ]);
  return {
    subscription: subscription ? toSubscriptionDto(subscription) : null,
    nextPayment,
    entitlements,
  };
};

export const listInvoices = async (tenantId: string, { stripe = getStripe() }: Deps = {}): Promise<InvoiceDto[]> => {
  const account = await BillingAccount.findOne({ tenantId }).lean();
  if (!account?.stripeCustomerId) return [];

  // drafts are dropped after fetching, so ask for a full page and trim
  const invoices = await stripe.invoices.list({ customer: account.stripeCustomerId, limit: 100 });
  return invoices.data
    .filter((invoice) => invoice.status !== "draft")
    .slice(0, INVOICE_LIMIT)
    .map(toInvoiceDto);
};

const isMissing = (error: unknown) => (error as { code?: string })?.code === "resource_missing";

const findPayment = async (stripe: Stripe, invoice: Stripe.Invoice) => {
  const paid = invoice.payments?.data.find((payment) => payment.status === "paid");
  const paymentIntentId = idOf(paid?.payment.payment_intent);
  const chargeId = idOf(paid?.payment.charge);

  if (paymentIntentId) {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] });
    const charge = typeof intent.latest_charge === "object" ? intent.latest_charge : null;
    return { paymentMethod: charge ? toPaymentMethod(charge) : null, paymentReference: paymentIntentId };
  }
  if (chargeId) {
    return { paymentMethod: toPaymentMethod(await stripe.charges.retrieve(chargeId)), paymentReference: chargeId };
  }
  return { paymentMethod: null, paymentReference: null };
};

export const getInvoice = async (
  tenantId: string,
  invoiceId: string,
  { stripe = getStripe() }: Deps = {}
): Promise<InvoiceDetailDto> => {
  const customer = await requireStripeCustomer(tenantId);
  const invoice = await stripe.invoices.retrieve(invoiceId, { expand: ["payments"] }).catch((error) => {
    if (isMissing(error)) return null;
    throw error;
  });

  // another tenant's invoice gets the same answer as a missing one
  if (!invoice || idOf(invoice.customer) !== customer || invoice.status === "draft") {
    throw new NotFoundException("Invoice not found.");
  }
  return toInvoiceDetailDto(invoice, await findPayment(stripe, invoice));
};

/** Stripe-hosted page for payment methods, invoices and billing details. Plan changes go through our API. */
export const createPortalSession = async (
  tenantId: string,
  { stripe = getStripe() }: Deps = {}
): Promise<PortalSessionDto> => {
  const customer = await requireStripeCustomer(tenantId);
  const configuration = await findPortalConfiguration(stripe);
  if (!configuration) {
    throw new ServiceUnavailableException("The billing portal isn't set up yet. Run the stripe:sync script.");
  }

  const session = await stripe.billingPortal.sessions.create({
    customer,
    configuration: configuration.id,
    return_url: getPortalReturnUrl(),
  });
  return { url: session.url };
};

/** Cancels at the end of the paid term, or at the commitment end if that's later. Access continues until then. */
export const cancelSubscription = async (
  tenantId: string,
  reason: string | null = null,
  { stripe = getStripe() }: Deps = {}
): Promise<CancelSubscriptionResultDto> => {
  const local = await requireCurrentSubscription(tenantId);
  if (local.status === SUBSCRIPTION_STATUS.INCOMPLETE) {
    throw new ConflictException("This plan hasn't started yet, so there's nothing to cancel.");
  }
  if (local.cancelAtPeriodEnd) return { subscription: toSubscriptionDto(local), droppedPendingChange: false };

  // anything scheduled has to be dropped before Stripe accepts a cancellation
  const current = await stripe.subscriptions.retrieve(local.stripeSubscriptionId);
  const scheduleId = idOf(current.schedule);
  if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);

  // TODO(TBD-08): early-exit terms; until then a plan never ends before its commitment
  const { currentPeriodEnd, commitmentEndAt } = local;
  const endsAfterPeriod = commitmentEndAt && currentPeriodEnd && commitmentEndAt > currentPeriodEnd;
  const updated = await stripe.subscriptions.update(local.stripeSubscriptionId, {
    ...(endsAfterPeriod ? { cancel_at: unix(commitmentEndAt!) } : { cancel_at_period_end: true }),
    ...(reason ? { cancellation_details: { comment: reason } } : {}),
  });

  await syncSubscriptionNow(updated);
  return { subscription: await loadSubscriptionDto(local._id), droppedPendingChange: Boolean(local.pendingChange) };
};

/** Undoes a cancellation before the plan ends. */
export const keepSubscription = async (
  tenantId: string,
  { stripe = getStripe() }: Deps = {}
): Promise<SubscriptionDto> => {
  const local = await requireCurrentSubscription(tenantId);
  if (!local.cancelAtPeriodEnd) return toSubscriptionDto(local);

  const cancelsAtPeriodEnd =
    !local.cancelAt || !local.currentPeriodEnd || local.cancelAt.getTime() === local.currentPeriodEnd.getTime();
  const updated = await stripe.subscriptions.update(
    local.stripeSubscriptionId,
    cancelsAtPeriodEnd ? { cancel_at_period_end: false } : { cancel_at: "" }
  );

  await syncSubscriptionNow(updated);
  return loadSubscriptionDto(local._id);
};
