// Number formatting. Money is "$4,400 USD" for single amounts; tables that state
// USD once in the header use usdBare.
import { assumptionRawValue, type AssumptionItem } from '@/lib/config';
import { formatDate } from '@/lib/dates';

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function count(n: number): string {
  return integer.format(n);
}

/** $4,400 USD */
export function usd(n: number): string {
  return `${usdBare(n)} USD`;
}

/** $4,400 — only where the column header already says USD. */
export function usdBare(n: number): string {
  const s = `$${integer.format(Math.abs(n))}`;
  return n < 0 ? `-${s}` : s;
}

export function pct(n: number, digits = 0): string {
  return `${n.toFixed(digits)}%`;
}

/** The display value of a register entry; world-backed entries are formatted by their format key. */
export function formatAssumption(item: AssumptionItem): string {
  const raw = assumptionRawValue(item);
  if (item.world === undefined) return String(raw);
  switch (item.format) {
    case 'usd':
      return usd(Number(raw));
    case 'pct':
      return pct(Number(raw));
    case 'date':
      return formatDate(String(raw));
    case 'days':
      return `${count(Number(raw))} days`;
    case 'quarters':
      return `${count(Number(raw))} quarters`;
    case 'count':
    default:
      return count(Number(raw));
  }
}

/** Signed change of now against before: "+4.2%". A dash when there is no base to compare with. */
export function change(now: number, before: number): string {
  if (!before) return '—';
  const d = ((now - before) / before) * 100;
  return `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}%`;
}
