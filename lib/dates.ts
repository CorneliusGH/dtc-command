// "Today" is world.asOf in America/New_York. Never new Date() for business logic.
// Calendar dates are stored as the instant of New York midnight (see nyDate), and
// every date on a screen is formatted here.
import { world } from '@/lib/config';

export const TIME_ZONE = 'America/New_York';
const DAY_MS = 86_400_000;

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

const displayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

const displayTimeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

function nyParts(instant: Date) {
  const p: Record<string, number> = {};
  for (const part of partsFormat.formatToParts(instant)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  return p as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** New York wall clock minus UTC, in ms, at the given instant. */
function nyOffsetMs(instant: Date): number {
  const p = nyParts(instant);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(instant.getTime() / 1000) * 1000;
}

/** 'YYYY-MM-DD' → the instant that calendar day starts in New York. */
export function nyDate(iso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`Expected YYYY-MM-DD, got "${iso}"`);
  const utcMidnight = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(utcMidnight - nyOffsetMs(new Date(utcMidnight)));
}

/** An instant → its New York calendar day as 'YYYY-MM-DD'. */
export function isoDate(d: Date): string {
  const p = nyParts(d);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** The fixed "today" of the synthetic world, as 'YYYY-MM-DD'. */
export const AS_OF_ISO: string = world.asOf;

/** The fixed "today" of the synthetic world: start of world.asOf in New York. */
export function asOf(): Date {
  return nyDate(world.asOf);
}

function toDate(d: Date | string): Date {
  return typeof d === 'string' ? nyDate(d) : d;
}

/** Dec 4, 2026 */
export function formatDate(d: Date | string): string {
  return displayFormat.format(toDate(d));
}

/** Dec 4, 2026, 3:21 PM EST — for audit rows, which record real instants. */
export function formatDateTime(d: Date): string {
  return displayTimeFormat.format(d);
}

/** Whole New York calendar days from a to b (positive when b is later). */
export function daysBetween(a: Date | string, b: Date | string): number {
  const ai = isoDate(toDate(a));
  const bi = isoDate(toDate(b));
  return Math.round((Date.parse(`${bi}T00:00:00Z`) - Date.parse(`${ai}T00:00:00Z`)) / DAY_MS);
}

/** Days from "today" to d: positive in the future, negative in the past. */
export function daysFromAsOf(d: Date | string): number {
  return daysBetween(asOf(), d);
}

/** Add calendar days, staying on New York midnight across daylight-saving changes. */
export function addDays(d: Date | string, days: number): Date {
  const iso = isoDate(toDate(d));
  const shifted = new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS);
  return nyDate(shifted.toISOString().slice(0, 10));
}

/** The Monday that starts the week containing d. */
export function weekStart(d: Date | string): Date {
  const iso = isoDate(toDate(d));
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(iso, -((dow + 6) % 7));
}

/** First day of the calendar quarter that contains "today": the start of QTD. */
export function quarterStart(): Date {
  const [y, m] = world.asOf.split('-').map(Number);
  const first = Math.floor((m - 1) / 3) * 3 + 1;
  return nyDate(`${y}-${String(first).padStart(2, '0')}-01`);
}
