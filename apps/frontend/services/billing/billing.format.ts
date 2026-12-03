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
