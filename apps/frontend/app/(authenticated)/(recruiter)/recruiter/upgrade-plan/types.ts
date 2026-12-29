export type PlanId = 'bronze' | 'silver' | 'gold' | 'single';

export interface AddonItem {
  id: string;
  name: string;
  description: string;
  priceLabel: string;
  /** How it's billed, when the price alone would mislead. */
  priceNote?: string;
  /** On sale now; the rest show as coming soon. */
  buyable?: boolean;
}

export type AllowanceStatus = 'enough_left' | 'running_low' | 'none_left';

/** What the viewer can do about buying more of something. */
export type BuyAccess = 'buy' | 'choose_plan' | 'ask_admin';

export interface UsageAllowanceItem {
  id: string;
  title: string;
  /** Left out when there's nothing to measure yet, so no badge shows. */
  status?: AllowanceStatus;
  remaining: number;
  remainingUnit?: string;
  used: number;
  total: number;
  usedLabel: string;
  actionLabel: string;
  actionHref?: string;
}
