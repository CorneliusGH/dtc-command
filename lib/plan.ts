// The direct-revenue plan: how each channel is expected to ramp in a region, as a share
// of the region's normal weekly sell-in. A pure function of config, so the generator,
// the talent scoring and any screen read the same plan. Shares, not dollars: multiply
// by a base, or use the shape to phase a person's target across weeks.
import { regionById, synth, waveByNumber, world } from '@/lib/config';

const DAY_MS = 86_400_000;
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

export type DirectChannel = 'ecommerce' | 'advisor_assisted' | 'boutique';
export const DIRECT_CHANNELS: DirectChannel[] = ['ecommerce', 'advisor_assisted', 'boutique'];

/** Planned weekly revenue per channel, as a share of the region's base weekly sell-in. */
export function planShares(regionId: string, weekStartIso: string): Record<DirectChannel, number> {
  const region = regionById(regionId);
  const wave = region ? waveByNumber(region.wave) : undefined;
  if (!region || !wave) throw new Error(`Unknown region ${regionId}`);
  const p = synth.directPlan;
  const mid = dayNumber(weekStartIso) + 3;
  const launch = dayNumber(world.dtcLaunch);
  const none = { ecommerce: 0, advisor_assisted: 0, boutique: 0 };
  if (mid < launch) return none;

  const month = new Date(mid * DAY_MS).getUTCMonth();
  const launchRamp = p.launchFloor + (1 - p.launchFloor) * clamp01((mid - launch) / (p.launchRampWeeks * 7));
  const rampWeeks = p.rampWeeksByWave[String(wave.wave)];
  if (!rampWeeks) throw new Error(`synth.json directPlan.rampWeeksByWave has no wave ${wave.wave}`);
  const ramp = smooth((mid - dayNumber(wave.noticeDate)) / (rampWeeks * 7));
  const boutiques = synth.boutiques.filter((b) => b.regionId === regionId).length;
  const share = (c: { pre: number; post: number }) =>
    (c.pre + (c.post - c.pre) * ramp) * launchRamp * p.holiday[month];
  return {
    ecommerce: share(p.channels.ecommerce),
    advisor_assisted: share(p.channels.advisor_assisted),
    boutique: share(p.channels.boutique) * boutiques,
  };
}

/** Share of a Monday-start week that falls in the current quarter up to (not including) asOf. */
export function qtdShareOfWeek(weekStartIso: string): number {
  const start = dayNumber(weekStartIso);
  const asOf = dayNumber(world.asOf);
  const d = new Date(`${world.asOf}T00:00:00Z`);
  const quarterStart = Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1) / DAY_MS;
  return Math.max(0, Math.min(start + 7, asOf) - Math.max(start, quarterStart)) / 7;
}

/**
 * A person's planned attributed revenue for one full week: their QTD target phased by
 * the region's assisted-revenue plan. `weekStarts` is every week of history (ISO Mondays).
 */
export function weeklyTarget(
  regionId: string,
  targetQtd: number,
  weekStartIso: string,
  weekStarts: readonly string[],
): number {
  let qtd = 0;
  for (const w of weekStarts) {
    const s = qtdShareOfWeek(w);
    if (s > 0) qtd += s * planShares(regionId, w).advisor_assisted;
  }
  if (qtd <= 0) return 0;
  return (targetQtd * planShares(regionId, weekStartIso).advisor_assisted) / qtd;
}
