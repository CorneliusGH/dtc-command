// Formatting inside charts. Pure functions of their inputs: ISO dates are calendar days,
// read in UTC, so no clock and no time zone is involved. Client-safe (no config import).
export type ValueFormat = 'usd' | 'count' | 'pct';

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const one = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const day = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
const short = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const month = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' });

export const fmtDay = (iso: string) => day.format(utc(iso));
export const fmtShort = (iso: string) => short.format(utc(iso));
export const fmtMonth = (iso: string) => month.format(utc(iso));
export const yearOf = (iso: string) => iso.slice(0, 4);
export const monthIndex = (iso: string) => Number(iso.slice(5, 7)) - 1;
export const dayNumber = (iso: string) => Math.round(utc(iso).getTime() / 86_400_000);

export function fmtValue(v: number, f: ValueFormat): string {
  if (f === 'usd') return `$${integer.format(v)} USD`;
  if (f === 'pct') return `${one.format(v)}%`;
  return one.format(v);
}

export function fmtTick(v: number, f: ValueFormat): string {
  if (f === 'pct') return `${integer.format(v)}%`;
  if (f === 'count') return one.format(v);
  if (v >= 1_000_000) return `$${one.format(v / 1_000_000)}M`;
  if (v >= 1_000) return `$${integer.format(v / 1_000)}K`;
  return `$${integer.format(v)}`;
}

/** A round axis top at or above max, with the step between its ticks. */
export function niceScale(max: number, ticks = 4): { top: number; step: number } {
  if (max <= 0) return { top: 1, step: 1 };
  const raw = max / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  return { top: Math.ceil(max / step) * step, step };
}
