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

// ---------- quarter to date: the ONE definition (PRD 4.1) ----------
// QTD runs from the first day of the calendar quarter that holds "today" up to, but not
// including, "today" (today has only begun). Every QTD figure in lib/data, the generator
// and the plan uses this window; nothing else computes a quarter start.

const dayNo = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
const isoOfDayNo = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** First day of the quarter to date, as 'YYYY-MM-DD'. */
export const QTD_FROM_ISO: string = (() => {
  const [y, m] = world.asOf.split('-').map(Number);
  const first = Math.floor((m - 1) / 3) * 3 + 1;
  return `${y}-${String(first).padStart(2, '0')}-01`;
})();
/** The day the window stops before: "today". */
export const QTD_TO_ISO: string = world.asOf;
/** The last whole day inside the window. */
export const QTD_LAST_DAY_ISO: string = isoOfDayNo(dayNo(QTD_TO_ISO) - 1);

/** The window as instants: from (included) to (excluded). */
export function qtdWindow(): { from: Date; to: Date } {
  return { from: nyDate(QTD_FROM_ISO), to: nyDate(QTD_TO_ISO) };
}

/** A Prisma date filter for rows dated by the instant they happened (orders, activities). */
export function qtdRange(): { gte: Date; lt: Date } {
  const { from, to } = qtdWindow();
  return { gte: from, lt: to };
}

/** A Prisma filter for weekly rows: every Monday-start week that overlaps the window. */
export function qtdWeekRange(): { gte: Date; lt: Date } {
  const { from, to } = qtdWindow();
  return { gte: weekStart(from), lt: to };
}

/** Whether an instant falls inside the window. */
export function inQtd(d: Date): boolean {
  const { from, to } = qtdWindow();
  return d.getTime() >= from.getTime() && d.getTime() < to.getTime();
}

const isoOfWeek = (w: Date | string) => (typeof w === 'string' ? w : isoDate(w));
const qtdDaysOfWeek = (weekStartIso: string) => {
  const start = dayNo(weekStartIso);
  return Math.max(0, Math.min(start + 7, dayNo(QTD_TO_ISO)) - Math.max(start, dayNo(QTD_FROM_ISO)));
};

/** Share of a full Monday-start week that falls inside the window: for plans and for a full week of another year. */
export function qtdShareOfWeek(week: Date | string): number {
  return qtdDaysOfWeek(isoOfWeek(week)) / 7;
}

/**
 * Share of a recorded weekly figure that belongs to the window. Weekly rows hold whole weeks,
 * except the week of "today", which holds only the days so far; the week the quarter starts in
 * is split by days. Figures that exist only by week (sell-in, sessions) are summed with this.
 */
export function qtdShareOfRecordedWeek(week: Date | string): number {
  const iso = isoOfWeek(week);
  const recorded = Math.min(7, Math.max(0, dayNo(QTD_TO_ISO) - dayNo(iso)));
  return recorded > 0 ? qtdDaysOfWeek(iso) / recorded : 0;
}

/** Sum a weekly figure over the window. */
export function qtdSum<T extends { weekStart: Date }>(rows: readonly T[], value: (row: T) => number): number {
  return rows.reduce((t, r) => t + value(r) * qtdShareOfRecordedWeek(r.weekStart), 0);
}
