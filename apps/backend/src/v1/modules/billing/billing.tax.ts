import { getTaxRate } from "./billing.config";

export interface TaxBreakdown {
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
  taxPercentage: number;
}

/** Tax on a net amount in pence, rounded to the nearest penny. Integer maths only. */
export const calculateTax = (netAmount: number, taxPercentage = getTaxRate().percentage): TaxBreakdown => {
  if (!Number.isInteger(netAmount) || netAmount < 0) {
    throw new Error(`Net amount must be a whole, non-negative number of pence; got ${netAmount}.`);
  }

  const basisPoints = Math.round(taxPercentage * 100);
  const taxAmount = Math.round((netAmount * basisPoints) / 10_000);

  return { netAmount, taxAmount, grossAmount: netAmount + taxAmount, taxPercentage };
};
