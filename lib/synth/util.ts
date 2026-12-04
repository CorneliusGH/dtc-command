// Deterministic helpers for the generator: named random streams, day arithmetic,
// the weekly calendar. No Math.random and no clock anywhere in lib/synth.
import seedrandom from 'seedrandom';
import { synth, world } from '@/lib/config';
import { nyDate } from '@/lib/dates';

// ---------- random ----------
export type Rng = ReturnType<typeof stream>;

/** A named stream off the one seed, so tuning one part of the world does not shift the rest. */
export function stream(name: string) {
  const next = seedrandom(`${synth.seed}/${name}`);
  const api = {
    next,
    /** Uniform in [lo, hi). */
    range: (lo: number, hi: number) => lo + next() * (hi - lo),
    /** Integer in [lo, hi], both included. */
    int: (lo: number, hi: number) => Math.floor(lo + next() * (hi - lo + 1)),
    chance: (p: number) => next() < p,
    pct: (p: number) => next() * 100 < p,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
    normal: () => {
      const u = Math.max(next(), 1e-12);
      const v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    weighted: <T>(items: readonly T[], weight: (item: T) => number): T => {
      let total = 0;
      for (const item of items) total += weight(item);
      let x = next() * total;
      for (const item of items) {
        x -= weight(item);
        if (x < 0) return item;
      }
      return items[items.length - 1];
    },
    /** A key of a { key: weight } record. */
    key: (weights: Record<string, number>): string =>
      api.weighted(Object.entries(weights), ([, w]) => w)[0],
    shuffle: <T>(items: readonly T[]): T[] => {
      const a = [...items];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
    /** 1 ± pct%, uniform. */
    jitter: (pct: number) => 1 + (next() * 2 - 1) * (pct / 100),
  };
  return api;
}

// ---------- numbers ----------
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t, 0, 1);
export const smoothstep = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
export const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
export const pad = (n: number, width: number) => String(n).padStart(width, '0');

/** Split an integer total across weights so the parts add up exactly (largest remainder). */
export function apportion(total: number, weights: readonly number[]): number[] {
  const w = sum(weights);
  if (w <= 0) return weights.map(() => 0);
  const exact = weights.map((x) => (total * x) / w);
  const parts = exact.map(Math.floor);
  let left = total - sum(parts);
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k++, left--) parts[order[k % order.length].i]++;
  return parts;
}

/**
 * Week-by-week apportionment with a running carry per key, so each key's cumulative
 * share tracks its weights closely even when a week has only one or two units.
 */
export function carryApportion() {
  const carry = new Map<string, number>();
  return (total: number, keys: readonly string[], weights: readonly number[]): number[] => {
    const w = sum(weights);
    if (w <= 0 || total <= 0) return keys.map(() => 0);
    const want = keys.map((k, i) => (carry.get(k) ?? 0) + (total * weights[i]) / w);
    const parts = want.map((x) => Math.max(0, Math.floor(x)));
    let left = total - sum(parts);
    const order = want
      .map((x, i) => ({ i, frac: x - Math.floor(x) }))
      .sort((a, b) => b.frac - a.frac || a.i - b.i);
    for (let k = 0; left > 0; k++, left--) parts[order[k % order.length].i]++;
    for (let k = order.length - 1; left < 0; k--) {
      const i = order[(k + order.length) % order.length].i;
      if (parts[i] > 0) {
        parts[i]--;
        left++;
      }
    }
    keys.forEach((k, i) => carry.set(k, want[i] - parts[i]));
    return parts;
  };
}

// ---------- days ----------
const DAY_MS = 86_400_000;
/** Day number (days since 1970-01-01) of a calendar date. */
export const dn = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
export const isoOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const dateCache = new Map<number, Date>();
/** The instant a day number starts in New York. */
export function dateOf(day: number): Date {
  let d = dateCache.get(day);
  if (!d) {
    d = nyDate(isoOf(day));
    dateCache.set(day, d);
  }
  return d;
}
/** A moment inside a day: minutes after New York midnight. */
export const at = (day: number, minutes: number) => new Date(dateOf(day).getTime() + minutes * 60_000);
export const monthOf = (day: number) => new Date(day * DAY_MS).getUTCMonth();
export const yearOf = (day: number) => new Date(day * DAY_MS).getUTCFullYear();
export function addMonths(iso: string, months: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

// ---------- the calendar of the world ----------
export const ASOF = dn(world.asOf);
export const HISTORY_START = dn(world.historyStart);
export const ANNOUNCEMENT = dn(world.announcement);
export const LAUNCH = dn(world.dtcLaunch);
/** Start of the calendar quarter that contains asOf ("QTD" starts here). */
export const QUARTER_START = (() => {
  const d = new Date(`${world.asOf}T00:00:00Z`);
  return dn(`${d.getUTCFullYear()}-${pad(Math.floor(d.getUTCMonth() / 3) * 3 + 1, 2)}-01`);
})();
export const QUARTER_END = dn(addMonths(isoOf(QUARTER_START), 3)) - 1;

export type Week = { index: number; start: number; iso: string; mid: number; month: number; days: number };
/** Monday-start weeks from historyStart to the week of asOf. The last one is partial. */
export const WEEKS: Week[] = (() => {
  const weeks: Week[] = [];
  for (let start = HISTORY_START, index = 0; start <= ASOF; start += 7, index++) {
    // Days of the week that are complete as of "today" (today itself has only begun).
    const days = clamp(ASOF - start, 0, 7);
    weeks.push({ index, start, iso: isoOf(start), mid: start + 3, month: monthOf(start + 3), days });
  }
  return weeks;
})();
export const LAST_WEEK = WEEKS[WEEKS.length - 1];
export const weekIndexOf = (day: number) => Math.floor((day - HISTORY_START) / 7);
export const LAUNCH_WEEK = weekIndexOf(LAUNCH);
/** Share of a week that falls in the current quarter up to today. */
export const qtdShare = (w: Week) =>
  clamp(Math.min(w.start + 7, ASOF) - Math.max(w.start, QUARTER_START), 0, 7) / 7;

export function waveOfRegion(regionId: string) {
  const region = world.regions.find((r) => r.id === regionId);
  const wave = world.waves.find((w) => w.wave === region?.wave);
  if (!region || !wave) throw new Error(`Unknown region ${regionId}`);
  return { wave, notice: dn(wave.noticeDate), exit: dn(wave.exitDate), gate: dn(wave.gateDate) };
}

/** Great-circle distance in miles. */
export function miles(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
