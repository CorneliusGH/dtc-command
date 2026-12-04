// PRD 4.7: weekly metrics. Staff and region rows are built from the doors and the
// orders, so attributed revenue and direct revenue reconcile with orders by construction.
import type { Prisma } from '@prisma/client';
import { synth, world } from '@/lib/config';
import { WHOLESALE_UNIT_USD, isSelling, sellThroughAt, stockAt, type DoorX } from './doors';
import { isAttributed, type OrderX } from './orders';
import { isLead, type StaffX } from './staff';
import {
  ANNOUNCEMENT,
  ASOF,
  LAUNCH,
  LAUNCH_WEEK,
  QUARTER_START,
  WEEKS,
  clamp,
  dateOf,
  lerp,
  stream,
  sum,
  waveOfRegion,
  weekIndexOf,
} from './util';

export type StaffWeek = Prisma.WeeklyStaffMetricCreateManyInput;
export type RegionWeek = Prisma.WeeklyRegionMetricCreateManyInput;
export type DoorWeek = Prisma.WeeklyDoorMetricCreateManyInput;

const key = (id: string, week: number) => `${id}|${week}`;

export function buildStaffWeeks(doors: DoorX[], staff: StaffX[], orders: OrderX[]): StaffWeek[] {
  const cfg = synth.staff;
  const m = synth.metrics;
  const rng = stream('staff-weeks');

  const conversions = new Map<string, number>();
  const attributed = new Map<string, number>();
  const consultFloor = new Map<string, number>();
  const bump = (map: Map<string, number>, k: string, by: number) => map.set(k, (map.get(k) ?? 0) + by);
  for (const o of orders) {
    if (isAttributed(o)) {
      const k = key(o.row.advisorId!, o.week);
      bump(conversions, k, 1);
      bump(attributed, k, o.row.netUsd);
      if (o.row.attribution !== 'personal_link' && !o.dispute) bump(consultFloor, k, 1);
    }
    // The consult behind a dispute was held in its own week, whoever gets the credit.
    if (o.dispute && o.staff) bump(consultFloor, key(o.staff.row.id, weekIndexOf(o.dispute.consultDay)), 1);
  }

  const rows: StaffWeek[] = [];
  for (const s of staff) {
    const own = doors.filter((d) => d.row.accountExecId === s.row.id);
    const { notice, exit } = waveOfRegion(s.row.regionId);
    const visitRange = cfg.doorVisitsPerWeek[s.legacyRole];
    const baseVisits = rng.range(visitRange[0], visitRange[1]);
    const f = cfg.visitFade;

    for (const w of WEEKS) {
      let fade = 1;
      if (w.mid >= ANNOUNCEMENT) {
        if (s.phase === 'open' || w.mid < notice) fade = f.afterAnnouncement;
        else if (w.mid < exit) fade = lerp(f.noticeStart, f.atExit, (w.mid - notice) / (exit - notice));
        else fade = s.newRole === 'market_partner_manager' ? f.mpmAfterExit : f.afterExit;
        if (s.stage === 'resisting') fade = Math.max(fade, f.resistingFloor);
      }
      const k = key(s.row.id, w.index);
      const conv = conversions.get(k) ?? 0;
      const floor = consultFloor.get(k) ?? 0;
      let held = 0;
      if (!isLead(s) && (w.index >= LAUNCH_WEEK || floor > 0)) {
        const trickle = w.mid >= LAUNCH ? Math.floor(rng.next() * (m.trickleConsults[s.stage] + 1) * (w.days / 7)) : 0;
        held = Math.max(floor, Math.round((conv / s.convRate) * rng.jitter(m.noisePct)) + trickle);
      }
      const booked = Math.ceil(held / (m.showRatePct / 100));
      rows.push({
        id: `WS-${s.row.id}-${w.iso}`,
        staffId: s.row.id,
        weekStart: dateOf(w.start),
        sellInUsd: s.legacyRole === 'account_executive' ? sum(own.map((d) => d.sellInWeekly[w.index])) : 0,
        doorVisits: Math.round(baseVisits * fade * rng.jitter(m.noisePct) * (w.days / 7)),
        attributedUsd: attributed.get(k) ?? 0,
        outreach: Math.round((booked / s.bookRate) * rng.jitter(m.noisePct)),
        consultsBooked: booked,
        consultsHeld: held,
        conversions: conv,
        readiness: s.readinessWeekly[w.index],
      });
    }
  }
  return rows;
}

/** QTD targets: each person's target is what their QTD attributed revenue implies at their attainment. */
export function setTargets(staff: StaffX[], orders: OrderX[]): void {
  const qtd = new Map<string, number>();
  for (const o of orders) {
    if (isAttributed(o) && o.day >= QUARTER_START) qtd.set(o.row.advisorId!, (qtd.get(o.row.advisorId!) ?? 0) + o.row.netUsd);
  }
  for (const s of staff) {
    if (isLead(s)) continue;
    s.row.targetQtd = Math.max(1000, Math.round((qtd.get(s.row.id) ?? 0) / s.attain / 1000) * 1000);
  }
  for (const s of staff) {
    if (!isLead(s)) continue;
    s.row.targetQtd = sum(staff.filter((t) => t.row.regionId === s.row.regionId && !isLead(t)).map((t) => t.row.targetQtd));
  }
}

/** One row per door and week: the sell-in written against it and the stock on its shelves. Region rows sum these. */
export function buildDoorWeeks(doors: DoorX[]): DoorWeek[] {
  return doors.flatMap((d) =>
    WEEKS.map((w) => ({
      id: `WD-${d.row.id}-${w.iso}`,
      doorId: d.row.id,
      weekStart: dateOf(w.start),
      sellInUsd: d.sellInWeekly[w.index],
      stockUnits: stockAt(d, w.mid),
    })),
  );
}

export function buildRegionWeeks(doors: DoorX[], orders: OrderX[]): RegionWeek[] {
  const m = synth.metrics;
  const kc = synth.kpi;
  const rows: RegionWeek[] = [];
  for (const region of world.regions) {
    const rng = stream(`region-weeks/${region.id}`);
    // The KPI bridge measures draw from their own stream, so adding one never moves the rest of the world.
    const kpi = stream(`kpi-weeks/${region.id}`);
    const { notice, exit } = waveOfRegion(region.id);
    const between = ([lo, hi]: readonly [number, number]) => kpi.range(lo, hi);
    const mine = doors.filter((d) => d.row.regionId === region.id);
    const byWeek = new Map<number, OrderX[]>();
    for (const o of orders) {
      if (o.row.regionId !== region.id) continue;
      byWeek.set(o.week, [...(byWeek.get(o.week) ?? []), o]);
    }
    for (const w of WEEKS) {
      const os = byWeek.get(w.index) ?? [];
      const usd = (channel: string) => sum(os.filter((o) => o.row.channel === channel).map((o) => o.row.netUsd));
      const ecom = usd('ecommerce');
      const assisted = usd('advisor_assisted');
      const boutique = usd('boutique');
      const sellIn = sum(mine.map((d) => d.sellInWeekly[w.index]));
      const sellThrough = Math.round(
        sum(mine.map((d) => sellThroughAt(d, w))) * rng.jitter(synth.sellThrough.noisePct) * (w.days / 7),
      );
      const weeksSinceLaunch = w.index - LAUNCH_WEEK;
      const launchPush =
        weeksSinceLaunch >= 0 && weeksSinceLaunch < m.launchMarketingWeeks
          ? (m.launchMarketingUsd * (mine.length / world.doors)) * (1 - weeksSinceLaunch / m.launchMarketingWeeks)
          : 0;
      const ecomOrders = os.filter((o) => o.row.channel === 'ecommerce').length;
      const scans = Math.round(
        ((sellThrough * m.dealerScanPct) / 100) * rng.jitter(m.noisePct) + (os.length * m.directScanPct) / 100,
      );
      const direct = ecom + assisted + boutique;
      const coop = Math.round((sellIn * m.coopPctOfSellIn) / 100);
      const linesOrdered = Math.round(sellIn / WHOLESALE_UNIT_USD / kc.unitsPerDealerLine);
      const fillPct = between(w.mid < ANNOUNCEMENT ? kc.dealerFillRatePct.beforeAnnouncement : kc.dealerFillRatePct.afterAnnouncement);
      const onNotice = w.mid >= notice && w.mid < exit;
      const diverted = Math.floor((sellThrough * between(onNotice ? kc.divertedPctOfSellThrough.onNotice : kc.divertedPctOfSellThrough.normal)) / 100 + kpi.next());
      // Direct measures improve from the launch to today as repatriated stock and the waitlist process bed in.
      const sinceLaunch = clamp((w.mid - LAUNCH) / (ASOF - LAUNCH), 0, 1);
      const fromStockPct = clamp(lerp(kc.fromStockPct.atLaunch, kc.fromStockPct.now, sinceLaunch) * kpi.jitter(kc.fromStockPct.noisePct), 0, 100);
      const served = Math.min(os.length, Math.floor((os.length * kc.waitlist.servedPctOfOrders) / 100 + kpi.next()));
      const waitDays = lerp(kc.waitlist.waitDays.atLaunch, kc.waitlist.waitDays.now, sinceLaunch) * kpi.jitter(kc.waitlist.noisePct);
      const within30Pct = clamp(lerp(kc.waitlist.within30Pct.atLaunch, kc.waitlist.within30Pct.now, sinceLaunch) * kpi.jitter(kc.waitlist.noisePct), 0, 100);
      const financed = Math.round((direct * between(kc.financedPctOfDirect)) / 100);
      const returns = Math.round((direct * between(kc.returnsPctOfDirect)) / 100);
      rows.push({
        id: `WR-${region.id}-${w.iso}`,
        regionId: region.id,
        weekStart: dateOf(w.start),
        sellInUsd: sellIn,
        sellThroughUnits: sellThrough,
        channelStockUnits: sum(mine.map((d) => stockAt(d, w.mid))),
        activeDoors: mine.filter((d) => isSelling(d, w.mid)).length,
        dtcEcomUsd: ecom,
        dtcAssistedUsd: assisted,
        boutiqueUsd: boutique,
        sessions: Math.round((ecomOrders / (synth.orders.sessionConversionPct / 100)) * rng.jitter(m.noisePct)),
        orders: os.length,
        newClients: os.filter((o) => o.client.door === null).length,
        marketingUsd: Math.round(
          (sellIn * m.coopPctOfSellIn) / 100 + ((ecom + assisted + boutique) * m.marketingPctOfDirect) / 100 * rng.jitter(m.noisePct) + launchPush,
        ),
        watchIdScans: scans,
        consentCaptures: Math.round((scans * world.consentRatePct) / 100),
        coopUsd: coop,
        dealerLinesOrdered: linesOrdered,
        dealerLinesFilled: Math.min(linesOrdered, Math.round((linesOrdered * fillPct) / 100)),
        divertedUnits: diverted,
        ordersFromStock: Math.min(os.length, Math.round((os.length * fromStockPct) / 100)),
        waitlistServed: served,
        waitlistServed30d: Math.min(served, Math.round((served * within30Pct) / 100)),
        waitlistWaitDays: Math.round(served * waitDays),
        paidAtOrderUsd: direct - financed,
        financedUsd: financed,
        returnsUsd: returns,
      });
    }
  }
  return rows;
}
