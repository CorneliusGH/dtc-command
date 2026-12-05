// Talent scoring (PRD 5.4a, ASM-23, ASM-24). Policy comes from config/talent.json.
// Pure functions over weekly metrics, used by the seed tie-outs, the talent_review
// agent and the Organization view. Status history is derived at each monthly review
// date; nothing is stored. The tool scores and flags; leaders decide.
import { regionById, talent, waveByNumber, world, type Stage } from '@/lib/config';
import { weeklyTarget } from '@/lib/plan';

const DAY_MS = 86_400_000;
const toDay = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
const toIso = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const mondayOf = (iso: string) => {
  const day = toDay(iso);
  return toIso(day - ((new Date(day * DAY_MS).getUTCDay() + 6) % 7));
};

export type TalentWeek = {
  weekStart: string; // ISO Monday
  attributedUsd: number;
  consultsHeld: number;
  conversions: number;
  readiness: number;
};
export type TalentPerson = {
  id: string;
  regionId: string;
  stage: Stage;
  adoptionPct: number;
  academyPct: number;
  targetQtd: number;
  /** Share of the assigned book that has been contacted; null when the person holds no book. */
  bookCoveragePct: number | null;
  /** Every week of history, oldest first. A lead carries the team's direct figures. */
  weeks: TalentWeek[];
};
export type Band = 'low' | 'mid' | 'high';
export type TrackStatus = 'on_track' | 'watch' | 'off_track';
export type TalentScore = {
  reviewDate: string;
  performance: number;
  momentum: number;
  performanceBand: Band;
  momentumBand: Band;
  cell: string;
  status: TrackStatus;
  /**
   * False for a review held before the person's region was served notice: the old model was
   * still their job, so the screens say "Not yet in transition" in place of a track status.
   * A region whose notice is still ahead keeps its status as an early read.
   */
  inTransition: boolean;
  inputs: {
    attributedVsTargetPct: number | null;
    bookCoveragePct: number | null;
    consultConversionPct: number | null;
    readinessDelta: number;
  };
};

/** First business day of each month from the direct launch to today. */
export function reviewDates(): string[] {
  const out: string[] = [];
  const start = new Date(`${world.dtcLaunch}T00:00:00Z`);
  for (let y = start.getUTCFullYear(), m = start.getUTCMonth(); ; m++) {
    const d = new Date(Date.UTC(y, m, 1));
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
    const iso = d.toISOString().slice(0, 10);
    if (iso > world.asOf) break;
    if (iso >= world.dtcLaunch) out.push(iso);
  }
  return out;
}

/** Whether a review counts as in transition: see TalentScore.inTransition. */
export function inTransitionAt(regionId: string, reviewDate: string): boolean {
  const region = regionById(regionId);
  const wave = region ? waveByNumber(region.wave) : undefined;
  if (!wave) throw new Error(`Unknown region ${regionId}`);
  return !(wave.noticeDate <= world.asOf && reviewDate < wave.noticeDate);
}

const band = (v: number, b: { mid: number; high: number }): Band => (v >= b.high ? 'high' : v >= b.mid ? 'mid' : 'low');

function weighted(parts: { value: number | null; weight: number }[]): number {
  const present = parts.filter((p): p is { value: number; weight: number } => p.value !== null);
  const total = present.reduce((s, p) => s + p.weight, 0);
  return total > 0 ? present.reduce((s, p) => s + p.value * p.weight, 0) / total : 0;
}

/** A person's position on the grid as of one review date, from the full weeks before it. */
export function scoreAt(person: TalentPerson, reviewDate: string): TalentScore {
  const sc = talent.scoring;
  const reviewWeek = mondayOf(reviewDate);
  const before = person.weeks.filter((w) => w.weekStart < reviewWeek);
  const trailing = before.slice(-sc.trailingWeeks);
  const allWeeks = person.weeks.map((w) => w.weekStart);

  const plan = trailing.reduce((s, w) => s + weeklyTarget(person.regionId, person.targetQtd, w.weekStart, allWeeks), 0);
  const attributed = trailing.reduce((s, w) => s + w.attributedUsd, 0);
  const held = trailing.reduce((s, w) => s + w.consultsHeld, 0);
  const conversions = trailing.reduce((s, w) => s + w.conversions, 0);
  const attributedVsTargetPct = plan > 0 ? (attributed / plan) * 100 : null;
  const consultConversionPct = held > 0 ? (conversions / held) * 100 : plan > 0 ? 0 : null;

  const performance = weighted([
    { value: attributedVsTargetPct === null ? null : Math.min(sc.attributedCapPct, attributedVsTargetPct), weight: talent.performance.weights.attributedVsTargetPct },
    { value: person.bookCoveragePct, weight: talent.performance.weights.bookCoveragePct },
    {
      value: consultConversionPct === null ? null : Math.min(100, (consultConversionPct / sc.consultConversionBenchmarkPct) * 100),
      weight: talent.performance.weights.consultConversionPct,
    },
  ]);

  const now = before.at(-1)?.readiness ?? 0;
  const then = before.at(-1 - sc.readinessDeltaWeeks)?.readiness ?? 0;
  const readinessDelta = now - then;
  const deltaScore = Math.min(100, Math.max(0, 50 + (readinessDelta / sc.readinessDeltaFullPoints) * 50));
  const mw = talent.momentum.weights;
  const momentum =
    deltaScore * mw.readinessDelta8w +
    sc.stageScores[person.stage] * mw.stage +
    person.adoptionPct * mw.adoptionPct +
    person.academyPct * mw.academyPct;

  const performanceBand = band(performance, talent.performance.bands);
  const momentumBand = band(momentum, talent.momentum.bands);
  const cell = talent.grid.cells[`${momentumBand}-${performanceBand}`];
  if (!cell) throw new Error(`config/talent.json grid has no cell ${momentumBand}-${performanceBand}`);
  const status = (Object.keys(talent.trackStatus) as TrackStatus[]).find((s) => talent.trackStatus[s].includes(cell));
  if (!status) throw new Error(`config/talent.json trackStatus does not place "${cell}"`);

  return {
    reviewDate,
    performance: Math.round(performance * 10) / 10,
    momentum: Math.round(momentum * 10) / 10,
    performanceBand,
    momentumBand,
    cell,
    status,
    inTransition: inTransitionAt(person.regionId, reviewDate),
    inputs: {
      attributedVsTargetPct: attributedVsTargetPct === null ? null : Math.round(attributedVsTargetPct),
      bookCoveragePct: person.bookCoveragePct === null ? null : Math.round(person.bookCoveragePct),
      consultConversionPct: consultConversionPct === null ? null : Math.round(consultConversionPct),
      readinessDelta,
    },
  };
}

/** One score per monthly review, oldest first. The last one is the person's current status. */
export function reviewHistory(person: TalentPerson): TalentScore[] {
  return reviewDates().map((d) => scoreAt(person, d));
}

/** The date before which no role or pay change takes effect: the region's exit plus the pay bridge (ASM-14). */
export function payBridgeEnd(regionId: string): string {
  const region = regionById(regionId);
  const wave = region ? waveByNumber(region.wave) : undefined;
  if (!wave) throw new Error(`Unknown region ${regionId}`);
  const d = new Date(`${wave.exitDate}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + world.compBridgeQuarters * 3);
  return d.toISOString().slice(0, 10);
}

export type PayBridge = {
  /** The region's exit: people move to the new role, and the bridge starts. */
  start: string;
  end: string;
  state: 'not_started' | 'running' | 'ended';
  /** Days from today to the end; negative once it has ended. */
  daysLeft: number;
  quarters: number;
};

/** A person's pay bridge (ASM-14): it runs from their region's exit for world.compBridgeQuarters. */
export function payBridge(regionId: string): PayBridge {
  const region = regionById(regionId);
  const wave = region ? waveByNumber(region.wave) : undefined;
  if (!wave) throw new Error(`Unknown region ${regionId}`);
  const end = payBridgeEnd(regionId);
  return {
    start: wave.exitDate,
    end,
    state: world.asOf < wave.exitDate ? 'not_started' : world.asOf < end ? 'running' : 'ended',
    daysLeft: toDay(end) - toDay(world.asOf),
    quarters: world.compBridgeQuarters,
  };
}

export type RoleFit = {
  raise: boolean;
  offTrackReviews: string[];
  academyPct: number;
  coachingSince: string | null;
  coachingWeeks: number;
  payBridgeEnd: string;
};

/** Whether config/talent.json → roleFitReview.raiseWhen holds as of the latest review. */
export function roleFit(person: TalentPerson, history: TalentScore[], coachingSince: string | null): RoleFit {
  const rule = talent.roleFitReview;
  const last = history.slice(-rule.consecutiveReviews);
  const latest = history.at(-1)?.reviewDate ?? world.asOf;
  const coachingWeeks = coachingSince ? Math.floor((toDay(latest) - toDay(coachingSince)) / 7) : 0;
  const offTrack = last.length === rule.consecutiveReviews && last.every((s) => s.inTransition && s.status === 'off_track');
  return {
    raise: offTrack && person.academyPct >= rule.minAcademyPct && coachingWeeks >= rule.minCoachingWeeks,
    offTrackReviews: offTrack ? last.map((s) => s.reviewDate) : [],
    academyPct: person.academyPct,
    coachingSince,
    coachingWeeks,
    payBridgeEnd: payBridgeEnd(person.regionId),
  };
}
