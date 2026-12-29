import {
  BILLING_INTERVAL,
  BILLING_PRICE_CODE,
  type PlanLimitKey,
  type PricingPlanDto,
  type PricingResponseDto,
  type SubscriptionAddOnDto,
  type SubscriptionDto,
} from '@rl/types';

/** Plural, as each limit reads in counters and prompts. */
export const PLAN_LIMIT_LABELS: Record<PlanLimitKey, string> = {
  liveJobs: 'live vacancies',
  users: 'employer users',
  locations: 'locations',
  aiAssessmentsPerMonth: 'AI assessments this month',
  featuredCreditsPerMonth: 'featured credits this month',
};

const ASSESSMENT_PACK_CODES = [
  BILLING_PRICE_CODE.AI_ASSESSMENTS_100,
  BILLING_PRICE_CODE.AI_ASSESSMENTS_500,
];

export const isAssessmentPack = (priceCode: BILLING_PRICE_CODE) =>
  ASSESSMENT_PACK_CODES.includes(priceCode);

/** Most AI assessment packs of one size in a checkout, same as the backend. */
export const MAX_PACKS_PER_CHECKOUT = 10;

export const BUY_ASSESSMENTS_PARAM = 'ai-assessments';

/** Opens the buy dialog on the Upgrade Plan page. */
export const BUY_ASSESSMENTS_HREF = `/recruiter/upgrade-plan?buy=${BUY_ASSESSMENTS_PARAM}`;

/** Most add-ons in a single purchase, same as the backend. */
export const MAX_ADDONS_PER_PURCHASE = 10;

export const BUY_SLOTS_PARAM = 'extra-live-slot';

/** Opens the slot dialog on the Upgrade Plan page. */
export const BUY_SLOTS_HREF = `/recruiter/upgrade-plan?buy=${BUY_SLOTS_PARAM}`;

/** Such as "2 × Extra Live slot". */
export const addOnsLabel = (addOns: SubscriptionAddOnDto[]) =>
  addOns.map(({ name, quantity }) => `${quantity} × ${name}`).join(', ');

export const addOnsAtRenewal = ({
  addOns,
  pendingAddOnRemoval,
}: SubscriptionDto): SubscriptionAddOnDto[] =>
  addOns
    .map((addOn) => {
      const ending = pendingAddOnRemoval?.addOns.find(
        ({ priceCode }) => priceCode === addOn.priceCode,
      );
      return { ...addOn, quantity: addOn.quantity - (ending?.quantity ?? 0) };
    })
    .filter(({ quantity }) => quantity > 0);

/** Pence to money, e.g. 118800 → "£1,188" and 4950 → "£49.50". fixed always shows pence. */
export function formatPence(
  pence: number,
  { currency = 'gbp', fixed = false }: { currency?: string; fixed?: boolean } = {},
): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: fixed || pence % 100 !== 0 ? 2 : 0,
  }).format(pence / 100);
}

/** A plan's price as the cards show it: annual plans read as a monthly amount plus a billed-upfront note. */
export function planPriceDisplay(
  plan: PricingPlanDto,
  { currency, tax }: Pick<PricingResponseDto, 'currency' | 'tax'>,
) {
  const money = (pence: number) => formatPence(pence, { currency });
  const isAnnual =
    plan.interval === BILLING_INTERVAL.YEAR &&
    plan.monthlyEquivalentNet !== null;

  return {
    price: plan.price
      ? money(isAnnual ? plan.monthlyEquivalentNet! : plan.price.netAmount)
      : null,
    priceUnit: isAnnual ? 'Per Month' : 'Per Year',
    note:
      plan.price && isAnnual
        ? `Billed ${money(plan.price.netAmount)} annually upfront + ${tax.displayName}`
        : null,
  };
}
