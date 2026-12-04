// The KPI bridge (PRD 5.3): every row of config/kpis.json measured on both sides, for the
// nation or one region. Legacy measures are read over the year before the announcement (or
// from the dealer record); direct measures are quarter to date on the one window in
// lib/dates.ts, or as of today. Trends are full weeks, oldest first.
import { world } from '@/lib/config';
import { addDays, asOf, inQtd, isoDate, qtdRange, qtdSum, weekStart } from '@/lib/dates';
import { db } from '@/lib/db';
import { DIRECT_MARGIN_PCT, LEGACY_MARGIN_PCT, directGrossProfit, legacyGrossProfit, perWatch } from '@/lib/economics';
import type { MeasureFormat } from '@/lib/format';
import { ATTRIBUTED } from '@/lib/data/regions';

export type KpiFact = { label: string; value: number | null; format: MeasureFormat };
export type KpiTrend = { label: string; format: MeasureFormat; values: (number | null)[] };
export type KpiSide = {
  value: number | null;
  format: MeasureFormat;
  /** What the value is measured over: a period or a point in time. */
  basis: string;
  facts: KpiFact[];
  target?: KpiFact;
  /** Register entries the figure rests on. */
  cites?: string[];
  trend: KpiTrend | null;
};
export type KpiMeasured = { legacy: KpiSide; direct: KpiSide };

const LEAD = 'regional_dtc_lead';
const BASIS = {
  lastYear: 'Last full year',
  legacyYear: 'Year before the announcement',
  qtd: 'Quarter to date',
  today: 'Today',
  perWatch: 'Per watch',
} as const;

const sumBy = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((t, x) => t + f(x), 0);
const ratio = (a: number, b: number) => (b ? a / b : null);
const pctOf = (a: number, b: number) => (b ? (a / b) * 100 : null);

const REGION_KEYS = [
  'sellInUsd', 'sellThroughUnits', 'channelStockUnits', 'activeDoors', 'dtcEcomUsd', 'dtcAssistedUsd', 'boutiqueUsd', 'sessions', 'orders',
  'newClients', 'marketingUsd', 'consentCaptures', 'coopUsd', 'dealerLinesOrdered', 'dealerLinesFilled', 'divertedUnits', 'ordersFromStock',
  'waitlistServed', 'waitlistServed30d', 'waitlistWaitDays', 'paidAtOrderUsd', 'financedUsd', 'returnsUsd',
] as const;
type RegionKey = (typeof REGION_KEYS)[number];
type Week = { weekStart: Date; iso: string; directUsd: number } & Record<RegionKey, number>;
type StaffWeek = { weekStart: Date; iso: string; doorVisits: number; trainerVisits: number; attributedUsd: number; booked: number; held: number; conversions: number; readiness: number; people: number };

/** The legacy baseline: the 52 full weeks before the announcement week. */
export function legacyYear(): { from: string; to: string } {
  const to = weekStart(world.announcement);
  return { from: isoDate(addDays(to, -364)), to: isoDate(to) };
}

export async function getKpiBridge(regionId?: string) {
  const regionIds = regionId ? [regionId] : world.regions.map((r) => r.id);
  const scope = { regionId: { in: regionIds } };
  const yearAgo = addDays(asOf(), -365);
  const [regionRows, staff, staffRows, doors, noticeStock, orders, activeClients, profiles, consented, scanned, known, waiting] = await Promise.all([
    db.weeklyRegionMetric.findMany({ where: scope, orderBy: { weekStart: 'asc' } }),
    db.staff.findMany({ where: scope }),
    db.weeklyStaffMetric.findMany({
      where: { staff: scope },
      orderBy: { weekStart: 'asc' },
      select: { staffId: true, weekStart: true, doorVisits: true, attributedUsd: true, consultsBooked: true, consultsHeld: true, conversions: true, readiness: true },
    }),
    db.door.findMany({
      where: scope,
      select: { status: true, annualSellIn: true, stockUnits: true, stockValue: true, buybackUnits: true, watchIdActivations: true, trainedStaff: true, displayScore: true, dsoDays: true },
    }),
    db.weeklyDoorMetric.groupBy({ by: ['weekStart'], where: { door: { ...scope, status: 'winding_down' } }, _sum: { stockUnits: true } }),
    db.order.findMany({
      where: scope,
      orderBy: { placedAt: 'asc' },
      select: { placedAt: true, clientId: true, channel: true, daysToShip: true, fulfilledFrom: true, netUsd: true, advisorId: true, attribution: true },
    }),
    // B02: owners who bought or were in contact in the last 12 months.
    db.client.count({ where: { ...scope, OR: [{ lastPurchase: { gte: yearAgo } }, { lastContact: { gte: yearAgo } }] } }),
    db.client.count({ where: scope }),
    db.client.count({ where: { ...scope, consent: 'opted_in' } }),
    db.client.count({ where: { ...scope, watchIdScanned: true } }),
    db.client.count({ where: { ...scope, watchIdScanned: true, consent: 'opted_in' } }),
    db.client.count({ where: { ...scope, waitlistRef: { not: null } } }),
  ]);
  if (regionRows.length === 0) return null;

  // ---- weekly series, summed over the regions in scope ----
  const byWeek = new Map<string, Week>();
  for (const r of regionRows) {
    const iso = isoDate(r.weekStart);
    let w = byWeek.get(iso);
    if (!w) {
      w = { weekStart: r.weekStart, iso, directUsd: 0, ...(Object.fromEntries(REGION_KEYS.map((k) => [k, 0])) as Record<RegionKey, number>) };
      byWeek.set(iso, w);
    }
    for (const k of REGION_KEYS) w[k] += r[k];
    w.directUsd += r.dtcEcomUsd + r.dtcAssistedUsd + r.boutiqueUsd;
  }
  const roleOf = new Map(staff.map((s) => [s.id, s]));
  const staffByWeek = new Map<string, StaffWeek>();
  for (const r of staffRows) {
    const s = roleOf.get(r.staffId);
    if (!s) continue;
    const iso = isoDate(r.weekStart);
    let w = staffByWeek.get(iso);
    if (!w) {
      w = { weekStart: r.weekStart, iso, doorVisits: 0, trainerVisits: 0, attributedUsd: 0, booked: 0, held: 0, conversions: 0, readiness: 0, people: 0 };
      staffByWeek.set(iso, w);
    }
    w.doorVisits += r.doorVisits;
    if (s.legacyRole === 'retail_trainer') w.trainerVisits += r.doorVisits;
    w.attributedUsd += r.attributedUsd;
    w.booked += r.consultsBooked;
    w.held += r.consultsHeld;
    w.conversions += r.conversions;
    w.readiness += r.readiness;
    w.people += 1;
  }
  const allWeeks = [...byWeek.values()];
  const allStaffWeeks = [...staffByWeek.values()];
  const currentIso = isoDate(weekStart(asOf()));
  const full = allWeeks.filter((w) => w.iso < currentIso);
  const fullStaff = allStaffWeeks.filter((w) => w.iso < currentIso);
  const ly = legacyYear();
  const legacy = full.filter((w) => w.iso >= ly.from && w.iso < ly.to);
  const legacyStaff = fullStaff.filter((w) => w.iso >= ly.from && w.iso < ly.to);
  const latest = full.at(-1)!;
  const series = (f: (w: Week) => number | null) => full.map(f);
  const staffSeries = (f: (w: StaffWeek) => number | null) => fullStaff.map(f);
  const qtd = (f: (w: Week) => number) => qtdSum(allWeeks, f);
  const qtdStaff = (f: (w: StaffWeek) => number) => qtdSum(allStaffWeeks, f);

  // ---- quarter to date, from orders ----
  const qtdOrders = orders.filter((o) => inQtd(o.placedAt));
  const directQtd = sumBy(qtdOrders, (o) => o.netUsd);
  const attributedQtd = sumBy(qtdOrders.filter((o) => o.advisorId && ATTRIBUTED.includes(o.attribution)), (o) => o.netUsd);
  const price = world.avgRetailPriceUsd;
  const sellThroughQtdUsd = Math.round(qtd((w) => w.sellThroughUnits) * price);
  const directMarketingQtd = qtd((w) => w.marketingUsd - w.coopUsd);

  // Clients who have bought direct, cumulative by week.
  const buyers = new Set<string>();
  let next = 0;
  const cumulativeBuyers = full.map((w) => {
    const end = addDays(w.weekStart, 7).getTime();
    while (next < orders.length && orders[next].placedAt.getTime() < end) {
      const id = orders[next++].clientId;
      if (id) buyers.add(id);
    }
    return buyers.size;
  });
  const directBuyers = new Set(orders.map((o) => o.clientId).filter(Boolean)).size;

  // ---- people and doors ----
  const carriers = staff.filter((s) => s.newRole !== LEAD);
  const quota = sumBy(staff.filter((s) => s.legacyRole === 'regional_sales_director'), (s) => s.legacyQuota);
  const annualSellIn = sumBy(doors, (d) => d.annualSellIn);
  const onNotice = doors.filter((d) => d.status === 'winding_down');
  const dso = ratio(sumBy(doors, (d) => d.dsoDays * d.annualSellIn), annualSellIn);
  // Receivables a dealer network carries at that DSO: the sell-in of the last DSO days, not yet collected.
  const receivables = full.map((_, i) => {
    if (dso === null) return 0;
    const weeks = dso / 7;
    let total = 0;
    for (let k = 0; k < Math.ceil(weeks); k++) total += (full[i - k]?.sellInUsd ?? 0) * Math.min(1, weeks - k);
    return Math.round(total);
  });
  const noticeStockByWeek = new Map(noticeStock.map((r) => [isoDate(r.weekStart), r._sum.stockUnits ?? 0]));
  const unit = perWatch();
  const legacySold = sumBy(legacy, (w) => w.sellThroughUnits);
  const sinceAnnouncement = full.filter((w) => w.iso >= ly.to);

  const rows: Record<string, KpiMeasured> = {
    B01: {
      legacy: {
        value: annualSellIn,
        format: 'usd',
        basis: BASIS.lastYear,
        facts: [
          { label: 'Quota', value: quota, format: 'usd' },
          { label: 'Attainment', value: pctOf(annualSellIn, quota), format: 'pct' },
        ],
        cites: ['ASM-03'],
        trend: { label: 'Sell-in per week', format: 'usd', values: series((w) => w.sellInUsd) },
      },
      direct: {
        value: directQtd + sellThroughQtdUsd,
        format: 'usd',
        basis: BASIS.qtd,
        facts: [
          { label: 'Direct revenue', value: directQtd, format: 'usd' },
          { label: 'Dealer sell-through at retail value', value: sellThroughQtdUsd, format: 'usd' },
        ],
        cites: ['ASM-05'],
        trend: { label: 'Sell-out per week', format: 'usd', values: series((w) => w.directUsd + w.sellThroughUnits * price) },
      },
    },
    B02: {
      legacy: {
        value: legacy.at(-1)?.activeDoors ?? null,
        format: 'count',
        basis: 'At the announcement',
        facts: [{ label: 'Selling now', value: latest.activeDoors, format: 'count' }],
        cites: ['ASM-02'],
        trend: { label: 'Doors selling', format: 'count', values: series((w) => w.activeDoors) },
      },
      direct: {
        value: activeClients,
        format: 'count',
        basis: 'Last 12 months',
        facts: [
          { label: 'Have bought direct', value: directBuyers, format: 'count' },
          { label: 'Client records', value: profiles, format: 'count' },
        ],
        trend: { label: 'Clients who have bought direct', format: 'count', values: cumulativeBuyers },
      },
    },
    B03: {
      legacy: {
        value: ratio(annualSellIn, doors.length),
        format: 'usd',
        basis: BASIS.lastYear,
        facts: [{ label: 'Doors', value: doors.length, format: 'count' }],
        trend: { label: 'Sell-in per selling door, per week', format: 'usd', values: series((w) => ratio(w.sellInUsd, w.activeDoors)) },
      },
      direct: {
        value: ratio(attributedQtd, carriers.length),
        format: 'usd',
        basis: `${BASIS.qtd}, attributed, per person with a target`,
        target: { label: 'Target', value: ratio(sumBy(carriers, (s) => s.targetQtd), carriers.length), format: 'usd' },
        facts: [
          { label: 'People with a target', value: carriers.length, format: 'count' },
          { label: 'Direct revenue per active client', value: ratio(directQtd, activeClients), format: 'usd' },
        ],
        cites: ['ASM-13'],
        trend: { label: 'Attributed revenue per person, per week', format: 'usd', values: staffSeries((w) => ratio(w.attributedUsd, carriers.length)) },
      },
    },
    B04: {
      legacy: {
        value: ratio(sumBy(legacy, (w) => w.channelStockUnits), legacySold),
        format: 'weeks1',
        basis: BASIS.legacyYear,
        facts: [{ label: 'At dealers now', value: latest.channelStockUnits, format: 'units' }],
        trend: { label: 'Units at dealers', format: 'units', values: series((w) => w.channelStockUnits) },
      },
      direct: {
        value: pctOf(qtd((w) => w.ordersFromStock), qtd((w) => w.orders)),
        format: 'pct1',
        basis: `${BASIS.qtd}, orders shipped from stock`,
        facts: [
          { label: 'Days to ship, average', value: ratio(sumBy(qtdOrders, (o) => o.daysToShip), qtdOrders.length), format: 'days1' },
          { label: 'From repatriated dealer stock', value: pctOf(qtdOrders.filter((o) => o.fulfilledFrom === 'repatriated_stock').length, qtdOrders.length), format: 'pct1' },
        ],
        trend: { label: 'Orders shipped from stock', format: 'pct1', values: series((w) => pctOf(w.ordersFromStock, w.orders)) },
      },
    },
    B05: {
      legacy: {
        value: pctOf(sumBy(legacy, (w) => w.dealerLinesFilled), sumBy(legacy, (w) => w.dealerLinesOrdered)),
        format: 'pct1',
        basis: BASIS.legacyYear,
        facts: [{ label: 'Order lines placed', value: sumBy(legacy, (w) => w.dealerLinesOrdered), format: 'count' }],
        trend: { label: 'Order lines filled', format: 'pct1', values: series((w) => pctOf(w.dealerLinesFilled, w.dealerLinesOrdered)) },
      },
      direct: {
        value: ratio(qtd((w) => w.waitlistWaitDays), qtd((w) => w.waitlistServed)),
        format: 'days1',
        basis: `${BASIS.qtd}, average wait of clients served`,
        facts: [
          { label: 'Served within 30 days', value: pctOf(qtd((w) => w.waitlistServed30d), qtd((w) => w.waitlistServed)), format: 'pct1' },
          { label: 'Waiting now', value: waiting, format: 'count' },
        ],
        trend: { label: 'Days waited by clients served', format: 'days1', values: series((w) => ratio(w.waitlistWaitDays, w.waitlistServed)) },
      },
    },
    B06: {
      legacy: {
        value: ratio(sumBy(doors, (d) => d.displayScore), doors.length),
        format: 'score',
        basis: 'Latest audit, average of doors',
        facts: [{ label: 'Doors audited', value: doors.length, format: 'count' }],
        trend: { label: 'Field visits to doors, per week', format: 'count', values: staffSeries((w) => w.doorVisits) },
      },
      direct: {
        value: pctOf(qtdStaff((w) => w.conversions), qtdStaff((w) => w.held)),
        format: 'pct1',
        basis: `${BASIS.qtd}, consults that end in a purchase`,
        facts: [
          { label: 'Online conversion', value: pctOf(qtdOrders.filter((o) => o.channel === 'ecommerce').length, qtd((w) => w.sessions)), format: 'pct2' },
          { label: 'Consult show rate', value: pctOf(qtdStaff((w) => w.held), qtdStaff((w) => w.booked)), format: 'pct1' },
        ],
        trend: { label: 'Consults that end in a purchase', format: 'pct1', values: staffSeries((w) => pctOf(w.conversions, w.held)) },
      },
    },
    B07: {
      legacy: {
        value: sumBy(legacy, (w) => w.coopUsd),
        format: 'usd',
        basis: BASIS.legacyYear,
        facts: [{ label: 'Share of sell-in', value: pctOf(sumBy(legacy, (w) => w.coopUsd), sumBy(legacy, (w) => w.sellInUsd)), format: 'pct1' }],
        trend: { label: 'Co-op funds per week', format: 'usd', values: series((w) => w.coopUsd) },
      },
      direct: {
        value: ratio(directMarketingQtd, qtd((w) => w.newClients)),
        format: 'usd',
        basis: `${BASIS.qtd}, marketing spend per new client`,
        facts: [
          { label: 'Revenue per marketing dollar', value: ratio(directQtd, directMarketingQtd), format: 'ratio' },
          { label: 'Direct marketing spend', value: directMarketingQtd, format: 'usd' },
        ],
        trend: { label: 'Marketing spend per new client', format: 'usd', values: series((w) => ratio(w.marketingUsd - w.coopUsd, w.newClients)) },
      },
    },
    B08: {
      legacy: {
        value: sumBy(doors, (d) => d.trainedStaff),
        format: 'count',
        basis: 'Dealer staff certified',
        facts: [{ label: 'Per door', value: ratio(sumBy(doors, (d) => d.trainedStaff), doors.length), format: 'rate1' }],
        trend: { label: 'Trainer visits to doors, per week', format: 'count', values: staffSeries((w) => w.trainerVisits) },
      },
      direct: {
        value: ratio(sumBy(staff, (s) => s.readiness), staff.length),
        format: 'pct1',
        basis: `${BASIS.today}, average of ${staff.length} field staff`,
        target: { label: 'Gate', value: world.readinessGatePct, format: 'pct' },
        facts: [{ label: 'Tool adoption', value: ratio(sumBy(staff, (s) => s.adoptionPct), staff.length), format: 'pct1' }],
        cites: ['ASM-11'],
        trend: { label: 'Readiness, average', format: 'pct1', values: staffSeries((w) => ratio(w.readiness, w.people)) },
      },
    },
    B09: {
      legacy: {
        value: sumBy(doors, (d) => d.watchIdActivations),
        format: 'count',
        basis: 'Last 12 months',
        facts: [{ label: 'Per door', value: ratio(sumBy(doors, (d) => d.watchIdActivations), doors.length), format: 'rate1' }],
        trend: { label: 'Dealer sales per week, units', format: 'units', values: series((w) => w.sellThroughUnits) },
      },
      direct: {
        value: known,
        format: 'count',
        basis: `${BASIS.today}, profile, Watch ID scan and consent`,
        facts: [
          { label: 'Client records', value: profiles, format: 'count' },
          { label: 'Consented', value: pctOf(consented, profiles), format: 'pct' },
          { label: 'Watch ID scanned', value: pctOf(scanned, profiles), format: 'pct' },
        ],
        cites: ['ASM-07'],
        trend: { label: 'Consents captured per week', format: 'count', values: series((w) => w.consentCaptures) },
      },
    },
    B10: {
      legacy: {
        value: unit.legacyGpUsd,
        format: 'usd',
        basis: `${BASIS.perWatch}, gross profit`,
        facts: [
          { label: 'Wholesale price', value: unit.legacyRevenueUsd, format: 'usd' },
          { label: 'Gross margin', value: LEGACY_MARGIN_PCT, format: 'pct' },
        ],
        cites: ['ASM-16', 'ASM-04'],
        trend: { label: 'Wholesale gross profit per week', format: 'usd', values: series((w) => legacyGrossProfit(w.sellInUsd)) },
      },
      direct: {
        value: unit.directGpUsd,
        format: 'usd',
        basis: `${BASIS.perWatch}, gross profit`,
        facts: [
          { label: 'Retail price', value: unit.directRevenueUsd, format: 'usd' },
          { label: 'Gross margin', value: DIRECT_MARGIN_PCT, format: 'pct' },
          { label: 'Recaptured per watch', value: unit.recapturedUsd, format: 'usd' },
          {
            label: 'After fulfillment and marketing, quarter to date',
            value: directQtd ? DIRECT_MARGIN_PCT - world.fulfillmentCostPct - (directMarketingQtd / directQtd) * 100 : null,
            format: 'pct1',
          },
        ],
        cites: ['ASM-15', 'ASM-05'],
        trend: { label: 'Direct gross profit per week', format: 'usd', values: series((w) => directGrossProfit(w.directUsd)) },
      },
    },
    B11: {
      legacy: {
        value: dso,
        format: 'days',
        basis: 'Dealer terms, weighted by sell-in',
        facts: [{ label: 'Receivables outstanding now', value: receivables.at(-1) ?? null, format: 'usd' }],
        trend: { label: 'Dealer receivables outstanding', format: 'usd', values: receivables },
      },
      direct: {
        value: pctOf(qtd((w) => w.paidAtOrderUsd), qtd((w) => w.directUsd)),
        format: 'pct1',
        basis: `${BASIS.qtd}, direct revenue paid at order`,
        facts: [
          { label: 'Financed', value: pctOf(qtd((w) => w.financedUsd), qtd((w) => w.directUsd)), format: 'pct1' },
          { label: 'Returned', value: pctOf(qtd((w) => w.returnsUsd), qtd((w) => w.directUsd)), format: 'pct1' },
        ],
        trend: { label: 'Cash collected at order, per week', format: 'usd', values: series((w) => w.paidAtOrderUsd) },
      },
    },
    B12: {
      legacy: {
        value: sumBy(legacy, (w) => w.divertedUnits),
        format: 'units',
        basis: BASIS.legacyYear,
        facts: [
          { label: 'Share of dealer sales', value: pctOf(sumBy(legacy, (w) => w.divertedUnits), legacySold), format: 'pct1' },
          { label: 'Since the announcement', value: sumBy(sinceAnnouncement, (w) => w.divertedUnits), format: 'units' },
        ],
        trend: { label: 'Diverted units per week', format: 'units', values: series((w) => w.divertedUnits) },
      },
      direct: {
        value: sumBy(onNotice, (d) => d.stockUnits),
        format: 'units',
        basis: `${BASIS.today}, at ${onNotice.length} doors on notice`,
        facts: [
          { label: 'Value at wholesale', value: sumBy(onNotice, (d) => d.stockValue), format: 'usd' },
          { label: 'Bought back so far', value: sumBy(onNotice, (d) => d.buybackUnits), format: 'units' },
        ],
        trend: { label: 'Units at doors now on notice', format: 'units', values: full.map((w) => noticeStockByWeek.get(w.iso) ?? 0) },
      },
    },
  };

  return {
    rows,
    weeks: full.map((w) => w.iso),
    /** Position of the announcement week in the trends. */
    announcementIndex: full.findIndex((w) => w.iso >= ly.to),
    legacyYear: ly,
  };
}
export type KpiBridge = NonNullable<Awaited<ReturnType<typeof getKpiBridge>>>;

export type PersonalBridgeRow = KpiMeasured & { id: string; legacyName: string; directName: string };

/** One person's own bridge: what they were measured on, and what it becomes. */
export async function getPersonalBridge(staffId: string) {
  const person = await db.staff.findUnique({ where: { id: staffId }, include: { region: true } });
  if (!person) return null;
  const attributed = { advisorId: staffId, attribution: { in: ATTRIBUTED } };
  const [weekly, formerDoors, sinceLaunch, qtdOrders, book] = await Promise.all([
    db.weeklyStaffMetric.findMany({ where: { staffId }, orderBy: { weekStart: 'asc' } }),
    db.door.aggregate({ where: { accountExecId: staffId }, _count: true, _sum: { annualSellIn: true } }),
    db.order.count({ where: attributed }),
    db.order.aggregate({ where: { ...attributed, placedAt: qtdRange() }, _sum: { netUsd: true } }),
    db.client.groupBy({ by: ['status'], where: { advisorId: staffId }, _count: true }),
  ]);
  const currentIso = isoDate(weekStart(asOf()));
  const full = weekly.filter((w) => isoDate(w.weekStart) < currentIso);
  const ly = legacyYear();
  const legacy = full.filter((w) => isoDate(w.weekStart) >= ly.from && isoDate(w.weekStart) < ly.to);
  const recent = full.slice(-8);
  const attributedQtd = qtdOrders._sum.netUsd ?? 0;
  const heldQtd = qtdSum(weekly, (w) => w.consultsHeld);
  const conversionsQtd = qtdSum(weekly, (w) => w.conversions);
  const never = book.find((b) => b.status === 'assigned')?._count ?? 0;
  const clients = sumBy(book, (b) => b._count);

  const rows: PersonalBridgeRow[] = [
    {
      id: 'P1',
      legacyName: 'Sell-in written',
      directName: 'Attributed revenue',
      legacy: {
        value: sumBy(legacy, (w) => w.sellInUsd),
        format: 'usd',
        basis: BASIS.legacyYear,
        facts: [
          { label: 'Quota, last full year', value: person.legacyQuota || null, format: 'usd' },
          { label: 'Attainment, last full year', value: person.legacyQuota ? person.legacyAttain : null, format: 'pct' },
        ],
        trend: { label: 'Sell-in written per week', format: 'usd', values: full.map((w) => w.sellInUsd) },
      },
      direct: {
        value: attributedQtd,
        format: 'usd',
        basis: BASIS.qtd,
        target: { label: 'Target', value: person.targetQtd, format: 'usd' },
        facts: [
          { label: 'Attainment', value: pctOf(attributedQtd, person.targetQtd), format: 'pct' },
          { label: 'Attributed orders since launch', value: sinceLaunch, format: 'count' },
        ],
        cites: ['ASM-13'],
        trend: { label: 'Attributed revenue per week', format: 'usd', values: full.map((w) => w.attributedUsd) },
      },
    },
    {
      id: 'P2',
      legacyName: 'Door visits per week',
      directName: 'Consults held per week',
      legacy: {
        value: ratio(sumBy(legacy, (w) => w.doorVisits), legacy.length),
        format: 'rate1',
        basis: BASIS.legacyYear,
        facts: [{ label: 'Last 8 full weeks', value: ratio(sumBy(recent, (w) => w.doorVisits), recent.length), format: 'rate1' }],
        trend: { label: 'Door visits per week', format: 'count', values: full.map((w) => w.doorVisits) },
      },
      direct: {
        value: ratio(sumBy(recent, (w) => w.consultsHeld), recent.length),
        format: 'rate1',
        basis: 'Last 8 full weeks',
        facts: [
          { label: 'Consults that end in a purchase, quarter to date', value: pctOf(conversionsQtd, heldQtd), format: 'pct' },
          { label: 'Outreach per week', value: ratio(sumBy(recent, (w) => w.outreach), recent.length), format: 'rate1' },
        ],
        trend: { label: 'Consults held per week', format: 'count', values: full.map((w) => w.consultsHeld) },
      },
    },
    {
      id: 'P3',
      legacyName: 'Doors covered',
      directName: 'Clients in the book',
      legacy: {
        value: formerDoors._count,
        format: 'count',
        basis: 'Dealer accounts held',
        facts: [{ label: 'Their sell-in, last full year', value: formerDoors._sum.annualSellIn ?? 0, format: 'usd' }],
        trend: null,
      },
      direct: {
        value: clients,
        format: 'count',
        basis: BASIS.today,
        facts: [
          { label: 'Never contacted', value: never, format: 'count' },
          { label: 'Contacted', value: pctOf(clients - never, clients), format: 'pct' },
        ],
        trend: null,
      },
    },
  ];
  return { person, rows, weeks: full.map((w) => isoDate(w.weekStart)), announcementIndex: full.findIndex((w) => isoDate(w.weekStart) >= ly.to) };
}
export type PersonalBridge = NonNullable<Awaited<ReturnType<typeof getPersonalBridge>>>;
