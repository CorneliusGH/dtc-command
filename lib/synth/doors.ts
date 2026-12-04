// PRD 4.2-4.3: regions and the 180 dealer doors.
import type { Prisma } from '@prisma/client';
import { regionPhase, synth, world, type Phase } from '@/lib/config';
import {
  ANNOUNCEMENT,
  ASOF,
  LAST_WEEK,
  WEEKS,
  apportion,
  clamp,
  dateOf,
  lerp,
  miles,
  pad,
  stream,
  sum,
  waveOfRegion,
  type Week,
} from './util';

export type DoorX = {
  row: Prisma.DoorCreateManyInput & { buybackUnits: number };
  market: string;
  cityWeight: number;
  milesToBoutique: number;
  nearestBoutique: string;
  thin: boolean;
  phase: Phase;
  notice: number;
  exit: number;
  /** Wholesale units a year, and the stock the door held before any notice. */
  unitsPerYear: number;
  baseStock: number;
  depletion: number;
  buybackPart: number;
  /** Sell-in written against this door, one figure per week of history. */
  sellInWeekly: number[];
};

export const WHOLESALE_UNIT_USD = Math.round(
  world.avgRetailPriceUsd * (1 - world.dealerMarginPct / 100),
);

/** Share of normal sell-in a door takes at a given day, from its wave dates. */
function sellInFactor(d: DoorX, day: number): number {
  const s = synth.sellIn;
  if (day < ANNOUNCEMENT) return 1;
  if (d.row.format === 'group_owned') return s.groupOwnedAfterAnnouncement;
  if (d.phase === 'open' || day < d.notice) return s.afterAnnouncement;
  if (day >= d.exit) return 0;
  return lerp(s.noticeStart, s.atExit, (day - d.notice) / (d.exit - d.notice));
}

/** Units on the door's shelves at a day: full until notice, run down to the exit. */
export function stockAt(d: DoorX, day: number): number {
  if (d.row.format === 'group_owned' || d.phase === 'open' || day < d.notice) return d.baseStock;
  const p = clamp((day - d.notice) / (d.exit - d.notice), 0, 1);
  return Math.max(0, Math.round(d.baseStock * (1 - p * d.depletion)));
}

/** Dealer sell-through to consumers, units in a week. */
export function sellThroughAt(d: DoorX, week: Week): number {
  const s = synth.sellThrough;
  const season = s.consumerSeasonality[week.month] / (sum(s.consumerSeasonality) / 12);
  let factor = 1;
  if (week.mid >= ANNOUNCEMENT) factor = s.afterAnnouncement;
  if (d.row.format !== 'group_owned' && d.phase !== 'open' && week.mid >= d.notice) {
    factor = week.mid >= d.exit ? 0 : lerp(s.afterAnnouncement, s.atExit, (week.mid - d.notice) / (d.exit - d.notice));
  }
  return (d.unitsPerYear / 52) * season * factor;
}

export function isSelling(d: DoorX, day: number): boolean {
  return d.row.format === 'group_owned' || d.phase === 'open' || day < d.exit;
}

export function buildRegions(): Prisma.RegionCreateManyInput[] {
  return world.regions.map((r) => ({ id: r.id, name: r.name, wave: r.wave, leadId: null }));
}

export function buildDoors(): DoorX[] {
  const cfg = synth.doors;
  const rng = stream('doors');
  const nameRng = stream('door-names');
  const stems = nameRng.shuffle(cfg.names.stems);
  const usedNames = new Set<string>();
  let nationalIdx = 0;
  let deptIdx = 0;
  const doors: DoorX[] = [];

  for (const region of world.regions) {
    const rcfg = synth.regions[region.id];
    const phase = regionPhase(region.id);
    const { notice, exit } = waveOfRegion(region.id);

    // Every city gets a door; the rest follow the city weights.
    const extra = apportion(region.doors - rcfg.cities.length, rcfg.cities.map((c) => c.weight));
    const slots = rcfg.cities.flatMap((city, i) => Array.from({ length: 1 + extra[i] }, () => city));

    // Formats: group-owned in the largest cities, chains in larger ones, thin markets independent.
    const counts = apportion(region.doors, cfg.formats.map((f) => f.sharePct));
    const countOf = (id: string) => counts[cfg.formats.findIndex((f) => f.id === id)];
    const format: (string | null)[] = slots.map(() => null);
    const order = rng.shuffle(slots.map((_, i) => i));
    const place = (id: string, n: number, eligible: (i: number) => boolean, oneCityEach = false) => {
      const cities = new Set<string>();
      const candidates = order
        .filter((i) => format[i] === null && eligible(i))
        .sort((a, b) => (oneCityEach ? slots[b].weight - slots[a].weight : 0));
      for (const i of candidates) {
        if (n === 0) break;
        if (oneCityEach && cities.has(slots[i].city)) continue;
        format[i] = id;
        cities.add(slots[i].city);
        n--;
      }
      // Not enough eligible slots: fall back to any free slot outside thin markets.
      for (const i of order) {
        if (n === 0) break;
        if (format[i] === null && slots[i].weight > cfg.thinMarket.maxCityWeight) {
          format[i] = id;
          n--;
        }
      }
    };
    place('group_owned', countOf('group_owned'), (i) => slots[i].weight >= cfg.groupOwnedMinCityWeight, true);
    place('national_chain', countOf('national_chain'), (i) => slots[i].weight >= cfg.chainMinCityWeight);
    place('department_store', countOf('department_store'), (i) => slots[i].weight >= cfg.chainMinCityWeight);
    place('regional_chain', countOf('regional_chain'), (i) => slots[i].weight > cfg.thinMarket.maxCityWeight);

    let regionalIdx = 0;
    slots.forEach((city, i) => {
      const fmt = format[i] ?? 'independent';
      let name: string;
      if (fmt === 'group_owned') name = cfg.names.groupOwned;
      else if (fmt === 'national_chain') name = cfg.names.nationalChains[nationalIdx++ % cfg.names.nationalChains.length];
      else if (fmt === 'department_store') name = cfg.names.departmentStores[deptIdx++ % cfg.names.departmentStores.length];
      else if (fmt === 'regional_chain') {
        const chains = cfg.names.regionalChains[region.id];
        name = chains[regionalIdx++ % chains.length];
      } else {
        do {
          const stem = stems.pop();
          if (!stem) throw new Error('synth.json doors.names.stems has too few names for the independents');
          name = nameRng.pct(cfg.names.pairSharePct)
            ? `${stem} & ${nameRng.pick(cfg.names.pairSeconds)}`
            : `${stem} ${nameRng.pick(cfg.names.suffixes)}`;
        } while (usedNames.has(name));
        usedNames.add(name);
      }

      const nearest = synth.boutiques
        .map((b) => ({ b, mi: miles(city, b) }))
        .sort((a, b) => a.mi - b.mi)[0];
      const fcfg = cfg.formats.find((f) => f.id === fmt)!;
      const rawSellIn =
        Math.exp(cfg.sellInSigma * rng.normal()) * fcfg.sellInMultiplier * city.weight ** cfg.cityWeightExponent;

      doors.push({
        row: {
          id: `D-${pad(doors.length + 1, 4)}`,
          name,
          city: city.city,
          state: city.state,
          regionId: region.id,
          format: fmt,
          wave: region.wave,
          status: 'active',
          partnerSince: rng.int(cfg.partnerSince[0], cfg.partnerSince[1]),
          annualSellIn: rawSellIn, // scaled below
          stockUnits: 0,
          stockValue: 0,
          buybackUnits: 0,
          noticeDate: null,
          exitDate: null,
          clientsKnown: 0,
          clientsMigrated: 0,
          clientsConsented: 0,
          watchIdActivations: 0,
          trainedStaff: 0,
          displayScore: rng.int(cfg.displayScore[0], cfg.displayScore[1]),
          dsoDays: rng.int(cfg.dsoDays[0], cfg.dsoDays[1]),
          accountExecId: null,
        },
        market: city.market,
        cityWeight: city.weight,
        milesToBoutique: Math.round(nearest.mi),
        nearestBoutique: `${nearest.b.city}, ${nearest.b.state}`,
        thin: city.weight <= cfg.thinMarket.maxCityWeight && nearest.mi >= cfg.thinMarket.minMilesToBoutique,
        phase,
        notice,
        exit,
        unitsPerYear: 0,
        baseStock: 0,
        depletion: 1,
        buybackPart: 0,
        sellInWeekly: [],
      });
    });
  }

  // Scale annual sell-in so the network total equals world.annualSellInUsd exactly.
  const rawTotal = sum(doors.map((d) => d.row.annualSellIn));
  for (const d of doors) {
    d.row.annualSellIn =
      Math.round((d.row.annualSellIn / rawTotal) * world.annualSellInUsd / cfg.sellInRoundUsd) * cfg.sellInRoundUsd;
  }
  const largest = [...doors].sort((a, b) => b.row.annualSellIn - a.row.annualSellIn)[0];
  largest.row.annualSellIn += world.annualSellInUsd - sum(doors.map((d) => d.row.annualSellIn));

  // Wave 1 thin markets furthest from a boutique stay on as service partners (ASM-18).
  const servicePartners = new Set(
    doors
      .filter((d) => d.phase === 'exited' && d.thin && d.row.format !== 'group_owned')
      .sort((a, b) => b.milesToBoutique - a.milesToBoutique || a.row.id.localeCompare(b.row.id))
      .slice(0, cfg.servicePartnersWave1)
      .map((d) => d.row.id),
  );

  const stockRng = stream('door-stock');
  const sellInRng = stream('door-sell-in');
  const seasonMean = sum(synth.sellIn.seasonality) / 12;
  for (const d of doors) {
    const row = d.row;
    const group = row.format === 'group_owned';
    row.status = group
      ? 'group_decision'
      : d.phase === 'exited'
        ? servicePartners.has(row.id) ? 'service_partner' : 'exited'
        : d.phase === 'noticed' ? 'winding_down' : 'active';
    if (!group && d.phase !== 'open') {
      row.noticeDate = dateOf(d.notice);
      row.exitDate = dateOf(d.exit);
    }
    d.unitsPerYear = row.annualSellIn / WHOLESALE_UNIT_USD;
    d.baseStock = Math.round(
      d.unitsPerYear * (cfg.weeksOfStock / 52) * stockRng.range(cfg.stockNoise[0], cfg.stockNoise[1]),
    );
    row.trainedStaff = clamp(
      Math.round(d.unitsPerYear / 40 + stockRng.range(0, 2)),
      cfg.trainedStaff[0],
      cfg.trainedStaff[1],
    );
    const wd = cfg.windDown;
    if (!group && d.phase === 'exited') {
      d.depletion = 1;
      row.buybackUnits = Math.round(d.baseStock * stockRng.range(wd.exitBuybackShare[0], wd.exitBuybackShare[1]));
    } else if (!group && d.phase === 'noticed') {
      d.depletion = stockRng.range(wd.depletion[0], wd.depletion[1]);
      d.buybackPart = stockRng.pct(wd.noBuybackSharePct) ? 0 : stockRng.range(wd.buybackPart[0], wd.buybackPart[1]);
      const p = clamp((ASOF - d.notice) / (d.exit - d.notice), 0, 1);
      row.buybackUnits = Math.round(d.baseStock * p * d.depletion * d.buybackPart);
    }
    row.stockUnits = stockAt(d, LAST_WEEK.mid);
    row.stockValue = row.stockUnits * WHOLESALE_UNIT_USD;

    d.sellInWeekly = WEEKS.map((w) => {
      const season = synth.sellIn.seasonality[w.month] / seasonMean;
      const noise = Math.exp(synth.sellIn.weeklyNoiseSigma * sellInRng.normal());
      const usd = (row.annualSellIn / 52) * season * sellInFactor(d, w.mid) * noise * (w.days / 7);
      return Math.round(usd / synth.sellIn.roundUsd) * synth.sellIn.roundUsd;
    });
  }
  return doors;
}

/** A region's normal weekly sell-in before the announcement: the base every ramp is scaled to. */
export function regionBaseWeekly(doors: DoorX[], regionId: string): number {
  return sum(doors.filter((d) => d.row.regionId === regionId).map((d) => d.row.annualSellIn)) / 52;
}
