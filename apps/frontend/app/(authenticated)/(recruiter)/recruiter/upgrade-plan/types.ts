export type PlanId = 'bronze' | 'silver' | 'gold';

export interface AddonItem {
  id: string;
  name: string;
  description: string;
  priceLabel: string;
}
