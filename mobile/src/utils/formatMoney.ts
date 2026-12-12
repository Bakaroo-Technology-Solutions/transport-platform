/** A malformed currency must not prevent a billing screen from rendering. */
export function formatMoney(amount: number | null | undefined, currency?: string | null) {
  if (amount == null || !Number.isFinite(amount)) return '—';
  const code = currency?.trim().toUpperCase();
  if (!code) return amount.toFixed(2);
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}
