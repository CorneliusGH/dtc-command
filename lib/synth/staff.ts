// PRD 4.4: the 48 field staff, old role and new (ASM-21), with the fixed Northeast roster.
import type { Prisma } from '@prisma/client';
import {
  portal,
  regionPhase,
  synth,
  world,
  type LegacyRole,
  type NewRole,
  type Phase,
  type RosterEntry,
  type Stage,
} from '@/lib/config';
import type { DoorX } from './doors';
import { ANNOUNCEMENT, ASOF, LAUNCH, WEEKS, clamp, dn, pad, stream, sum } from './util';

export type StaffX = {
  row: Prisma.StaffCreateManyInput;
  stage: Stage;
  legacyRole: LegacyRole;
  newRole: NewRole;
  phase: Phase;
  /** The market an account executive covered, or the one a merchandiser works in. */
  market: string | null;
  /** Share of the region's attributed orders this person competes for. */
  weight: number;
  attain: number;
  convRate: number;
  contactRate: number;
  bookRate: number;
  curve: 'steady' | 'coached' | 'stalled';
  coaching?: { since: number; coach: string; readinessBefore: number };
  weakFamily?: { family: string; weight: number };
  repeatBuyerBoost: boolean;
  /** A change of pace (synth.json staff.paceChanges): order share is scaled before and from a day. */
  pace?: { at: number; before: number; after: number };
  readinessWeekly: number[];
};

const STAGE_ORDER: Stage[] = ['champion', 'practicing', 'learning', 'resisting'];

function readinessSeries(s: StaffX, start: number): number[] {
  const cfg = synth.staff;
  const now = s.row.readiness;
  const k = cfg.readinessCurveK[s.phase];
  const rise = (from: number, to: number, t0: number, t1: number, day: number, power: number) =>
    from + (to - from) * (1 - (1 - clamp((day - t0) / (t1 - t0), 0, 1)) ** power);

  return WEEKS.map((w, i) => {
    if (w.mid < ANNOUNCEMENT) return 0;
    if (i === WEEKS.length - 1) return now;
    let r: number;
    if (s.curve === 'coached' && s.coaching) {
      const { since, readinessBefore } = s.coaching;
      r =
        w.mid < since
          ? rise(start, readinessBefore, ANNOUNCEMENT, since, w.mid, 2)
          : readinessBefore + ((now - readinessBefore) * (w.mid - since)) / (ASOF - since);
    } else if (s.curve === 'stalled') {
      const peakDay = LAUNCH + cfg.stalledPeakWeeksAfterLaunch * 7;
      const peak = now + cfg.stalledPeakAbove;
      r =
        w.mid < peakDay
          ? rise(start, peak, ANNOUNCEMENT, peakDay, w.mid, 2)
          : peak + ((now - peak) * (w.mid - peakDay)) / (ASOF - peakDay);
    } else {
      r = rise(start, now, ANNOUNCEMENT, ASOF, w.mid, k);
    }
    return Math.round(r);
  });
}

export function buildStaff(doors: DoorX[]): StaffX[] {
  const cfg = synth.staff;
  const rng = stream('staff');
  const nameRng = stream('staff-names');
  const usedNames = new Set<string>([
    ...portal.personas.map((p) => p.name),
    ...cfg.northeast.map((e) => e.name),
  ]);
  const usedLast = new Set<string>([...usedNames].map((n) => n.split(' ').slice(1).join(' ')));
  const newName = () => {
    for (;;) {
      const first = nameRng.pick(cfg.firstNames);
      const last = nameRng.pick(cfg.lastNames);
      if (usedLast.has(last) || usedNames.has(`${first} ${last}`)) continue;
      usedLast.add(last);
      usedNames.add(`${first} ${last}`);
      return `${first} ${last}`;
    }
  };
  const personaNames = new Set(portal.personas.map((p) => p.name));
  const between = ([lo, hi]: readonly [number, number]) => rng.int(lo, hi);
  const staff: StaffX[] = [];

  for (const region of world.regions) {
    const rcfg = synth.regions[region.id];
    const phase = regionPhase(region.id);
    const fixed = region.id === cfg.fixedRegionId;
    const citiesByWeight = [...rcfg.cities].sort((a, b) => b.weight - a.weight);
    const topCityOf = (market: string) => citiesByWeight.find((c) => c.market === market)!.city;

    // The seats of a region, in order: lead, account executives, trainer, merchandiser.
    const seats: { legacy: LegacyRole; next: NewRole; market: string | null }[] = [];
    for (const role of cfg.roles) {
      for (let i = 0; i < role.perRegion; i++) {
        const isAe = role.legacy === 'account_executive';
        const mpm = isAe && i >= role.perRegion - cfg.marketPartnerManagersPerRegion;
        seats.push({
          legacy: role.legacy,
          next: mpm ? 'market_partner_manager' : role.next,
          market: isAe ? rcfg.markets[i] : null,
        });
      }
    }

    // Stages outside the fixed region: the lead takes the furthest-along stage, the rest are dealt.
    let stages: Stage[] = [];
    if (!fixed) {
      const counts = cfg.stageCounts[region.id];
      const pool = STAGE_ORDER.flatMap((s) => Array.from({ length: counts[s] }, () => s));
      if (pool.length !== seats.length) {
        throw new Error(`synth.json staff.stageCounts.${region.id} must add up to ${seats.length}`);
      }
      stages = [pool[0], ...rng.shuffle(pool.slice(1))];
    }

    seats.forEach((seat, i) => {
      const entry: RosterEntry | undefined = fixed ? cfg.northeast[i] : undefined;
      const stage: Stage = entry?.stage ?? stages[i];
      const sc = cfg.stages[stage];
      const legacyRole = entry?.legacyRole ?? seat.legacy;
      const newRole = entry?.newRole ?? seat.next;
      const market =
        entry !== undefined
          ? entry.market
          : seat.market ?? (legacyRole === 'merchandiser' ? rng.pick(rcfg.markets) : null);
      const tenure = entry?.tenureYears ?? between(cfg.tenureYears[legacyRole]);
      const readiness =
        entry?.readiness ?? clamp(between(sc.readiness) + cfg.phaseReadinessShift[phase], 5, 98);
      const attritionRisk =
        entry?.attritionRisk ??
        (stage === 'resisting'
          ? tenure >= cfg.attrition.highTenureYears ? 'high' : 'medium'
          : stage === 'learning' && tenure >= cfg.attrition.mediumTenureYears ? 'medium' : 'low');
      const name = entry?.name ?? newName();
      const homeCity =
        entry?.homeCity ??
        (market ? topCityOf(market) : citiesByWeight[legacyRole === 'retail_trainer' ? 1 : 0].city);
      const weight =
        cfg.roleWeights[newRole] * (legacyRole === 'merchandiser' ? cfg.merchandiserWeight : 1);

      const s: StaffX = {
        row: {
          id: `S-${pad(staff.length + 1, 3)}`,
          name,
          legacyRole,
          newRole,
          regionId: region.id,
          homeCity,
          tenureYears: tenure,
          stage,
          readiness,
          adoptionPct: entry?.adoptionPct ?? between(sc.adoptionPct),
          academyPct: entry?.academyPct ?? between(sc.academyPct),
          attritionRisk,
          legacyQuota: 0,
          legacyAttain: entry?.legacyAttainPct ?? between(cfg.legacyAttainPct),
          targetQtd: 0,
          bookSize: 0,
          persona: personaNames.has(name),
        },
        stage,
        legacyRole,
        newRole,
        phase,
        market,
        weight,
        attain: (entry?.attainPct ?? between(sc.attainPct)) / 100,
        convRate: (entry?.convRatePct || between(sc.convRatePct)) / 100,
        contactRate: (entry?.contactRatePct || between(sc.contactRatePct)) / 100,
        bookRate: sc.bookRatePct / 100,
        curve: entry?.curve ?? sc.curve,
        coaching: entry?.coaching
          ? { since: dn(entry.coaching.since), coach: entry.coaching.coach, readinessBefore: entry.coaching.readinessBefore }
          : undefined,
        weakFamily: entry?.weakFamily,
        repeatBuyerBoost: entry?.repeatBuyerBoost ?? false,
        readinessWeekly: [],
      };
      s.readinessWeekly = readinessSeries(s, between(cfg.readinessStart));
      staff.push(s);
    });
  }

  for (const change of cfg.paceChanges) {
    const s = staff.find((x) => x.row.name === change.name && x.row.regionId === change.regionId);
    if (!s) throw new Error(`synth.json staff.paceChanges names ${change.name} (${change.regionId}), who is not in the generated staff`);
    s.pace = { at: dn(change.at), before: change.before, after: change.after };
  }

  // Doors point at the account executive who covered their market; quotas follow the doors.
  for (const d of doors) {
    const ae = staff.find(
      (s) => s.row.regionId === d.row.regionId && s.legacyRole === 'account_executive' && s.market === d.market,
    );
    if (!ae) throw new Error(`No account executive covers ${d.market} in ${d.row.regionId}`);
    d.row.accountExecId = ae.row.id;
  }
  const quotaOf = (sellIn: number, attainPct: number) => Math.round(sellIn / (attainPct / 100) / 10_000) * 10_000;
  for (const s of staff) {
    const regionDoors = doors.filter((d) => d.row.regionId === s.row.regionId);
    if (s.legacyRole === 'account_executive') {
      const own = regionDoors.filter((d) => d.row.accountExecId === s.row.id);
      s.row.legacyQuota = quotaOf(sum(own.map((d) => d.row.annualSellIn)), s.row.legacyAttain);
    } else if (s.legacyRole === 'regional_sales_director') {
      s.row.legacyQuota = quotaOf(sum(regionDoors.map((d) => d.row.annualSellIn)), s.row.legacyAttain);
    }
  }
  return staff;
}

/** The pace multiplier on a person's share of attributed orders on a given day; 1 for most people. */
export const paceAt = (s: StaffX, day: number) => (s.pace ? (day < s.pace.at ? s.pace.before : s.pace.after) : 1);

export const isLead = (s: StaffX) => s.newRole === 'regional_dtc_lead';
export const leadOf = (staff: StaffX[], regionId: string) => {
  const lead = staff.find((s) => s.row.regionId === regionId && isLead(s));
  if (!lead) throw new Error(`Region ${regionId} has no lead`);
  return lead;
};
