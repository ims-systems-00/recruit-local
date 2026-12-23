export type PlanId = 'bronze' | 'silver' | 'gold' | 'single';

export interface AddonItem {
  id: string;
  name: string;
  description: string;
  priceLabel: string;
  /** On sale now; the rest show as coming soon. */
  buyable?: boolean;
}

export type AllowanceStatus = 'enough_left' | 'running_low' | 'none_left';

export interface AttentionAllowanceItem {
  id: string;
  title: string;
  statusText: string;
  actionLabel: string;
  actionHref: string;
}

export interface UsageAllowanceItem {
  id: string;
  title: string;
  status: AllowanceStatus;
  remaining: number;
  remainingUnit?: string;
  used: number;
  total: number;
  usedLabel: string;
  actionLabel: string;
  actionHref?: string;
}
