import {
  BILLING_INTERVAL,
  type PlanLimitKey,
  type PricingPlanDto,
  type PricingResponseDto,
} from '@rl/types';

/** Plural, as each limit reads in counters and prompts. */
export const PLAN_LIMIT_LABELS: Record<PlanLimitKey, string> = {
  liveJobs: 'live vacancies',
  users: 'employer users',
  locations: 'locations',
  aiAssessmentsPerMonth: 'AI assessments this month',
  featuredCreditsPerMonth: 'featured credits this month',
};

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
