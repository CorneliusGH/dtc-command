// PRD 4.9: the tie-outs. Each is printed by the seed; any failure stops it before the
// database is touched.
import { listWatch } from '@/lib/research/read';
import { ASSUMPTION_WATCH } from './watch';
import { portal, synth, talent, world } from '@/lib/config';
import { QTD_FROM_ISO, QTD_LAST_DAY_ISO, inQtd, isoDate, qtdShareOfRecordedWeek, qtdWeekRange } from '@/lib/dates';
import { reviewHistory, roleFit, type TrackStatus } from '@/lib/talent';
import { ACTIVITY_FROM_WEEK, CONSULT_TYPES, HELD_OUTCOMES, OUTREACH_TYPES } from './activities';
import type { SynthWorld } from './generate';
import { isAttributed } from './orders';
import { isLead } from './staff';
import { ASOF, LAUNCH_WEEK, QUARTER_START, WEEKS, dn, isoOf, sum, weekIndexOf } from './util';

export type TieOut = { name: string; expected: string; actual: string; ok: boolean };

export function tieOuts(w: SynthWorld): TieOut[] {
  const out: TieOut[] = [];
  const check = (name: string, expected: string | number, actual: string | number, ok: boolean) =>
    out.push({ name, expected: String(expected), actual: String(actual), ok });
  const eq = (name: string, expected: number | string, actual: number | string) => check(name, expected, actual, expected === actual);
  const within = (name: string, [lo, hi]: readonly [number, number], actual: number, unit = '') =>
    check(name, `${lo} to ${hi}${unit}`, `${Math.round(actual * 10) / 10}${unit}`, actual >= lo && actual <= hi);
  const fixed = synth.staff.fixedRegionId;
  const t = synth.tieouts;

  // Doors
  eq('Door count', world.doors, w.doors.length);
  const doorsByRegion = world.regions.map((r) => `${r.id} ${w.doors.filter((d) => d.row.regionId === r.id).length}`).join(', ');
  eq("Regions' doors match config", world.regions.map((r) => `${r.id} ${r.doors}`).join(', '), doorsByRegion);
  eq('Total annual sell-in (USD)', world.annualSellInUsd, sum(w.doors.map((d) => d.row.annualSellIn)));
  eq('Wave 1 service partners', synth.doors.servicePartnersWave1, w.doors.filter((d) => d.row.status === 'service_partner').length);

  // Staff
  eq('Field staff', world.fieldStaff, w.staff.length);
  const split = (key: 'legacyRole' | 'newRole') => {
    const counts = new Map<string, number>();
    for (const s of w.staff) counts.set(s[key], (counts.get(s[key]) ?? 0) + 1);
    return [...counts.entries()].sort().map(([k, n]) => `${k} ${n}`).join(', ');
  };
  const n = world.regions.length;
  const mpm = synth.staff.marketPartnerManagersPerRegion;
  const legacyWant = synth.staff.roles.map((r) => [r.legacy, r.perRegion * n] as const);
  eq('Old role split', [...legacyWant].sort().map(([k, c]) => `${k} ${c}`).join(', '), split('legacyRole'));
  const nextWant = new Map<string, number>();
  for (const r of synth.staff.roles) nextWant.set(r.next, (nextWant.get(r.next) ?? 0) + r.perRegion * n);
  nextWant.set('client_advisor', nextWant.get('client_advisor')! - mpm * n);
  nextWant.set('market_partner_manager', mpm * n);
  eq('New role split (ASM-21)', [...nextWant.entries()].sort().map(([k, c]) => `${k} ${c}`).join(', '), split('newRole'));
  const roster = synth.staff.northeast;
  const rosterOk = roster.every((e) =>
    w.staff.some((s) => s.row.regionId === fixed && s.row.name === e.name && s.legacyRole === e.legacyRole && s.newRole === e.newRole && s.stage === e.stage),
  );
  check('Northeast roster as fixed in PRD 4.4', `${roster.length} people`, rosterOk ? `${roster.length} people` : 'mismatch', rosterOk);
  const personas = portal.personas.filter((p) => p.staffName || p.regionId === fixed);
  eq('Persona staff present', personas.length, personas.filter((p) => w.staff.some((s) => s.row.name === p.name && s.row.persona)).length);

  // Owners
  const known = w.book.clients.filter((c) => c.door);
  eq('Known owners', world.ownersKnown, known.length);

  // Orders reconcile
  const staffIds = new Set(w.staff.map((s) => s.row.id));
  const attributed = w.orders.filter(isAttributed);
  eq("Attributed orders whose advisor exists", attributed.length, attributed.filter((o) => staffIds.has(o.row.advisorId!)).length);
  const staffWeekKey = (id: string, week: number) => `WS-${id}-${WEEKS[week].iso}`;
  const fromOrders = new Map<string, number>();
  for (const o of attributed) fromOrders.set(staffWeekKey(o.row.advisorId!, o.week), (fromOrders.get(staffWeekKey(o.row.advisorId!, o.week)) ?? 0) + o.row.netUsd);
  const staffMismatch = w.staffWeeks.filter((r) => r.attributedUsd !== (fromOrders.get(r.id) ?? 0)).length;
  check('Weekly attributed revenue = attributed orders', `0 of ${w.staffWeeks.length} staff-weeks differ`, `${staffMismatch} differ`, staffMismatch === 0);
  eq('Attributed revenue total (USD)', sum(attributed.map((o) => o.row.netUsd)), sum(w.staffWeeks.map((r) => r.attributedUsd)));
  const regionOrders = new Map<string, number>();
  for (const o of w.orders) {
    const k = `WR-${o.row.regionId}-${WEEKS[o.week].iso}`;
    regionOrders.set(k, (regionOrders.get(k) ?? 0) + o.row.netUsd);
  }
  const regionMismatch = w.regionWeeks.filter((r) => r.dtcEcomUsd + r.dtcAssistedUsd + r.boutiqueUsd !== (regionOrders.get(r.id) ?? 0)).length;
  check('Weekly region direct revenue = orders', `0 of ${w.regionWeeks.length} region-weeks differ`, `${regionMismatch} differ`, regionMismatch === 0);
  eq('Direct revenue total (USD)', sum(w.orders.map((o) => o.row.netUsd)), sum(w.regionWeeks.map((r) => r.dtcEcomUsd + r.dtcAssistedUsd + r.boutiqueUsd)));
  eq('Region sell-in = staff sell-in written (USD)', sum(w.regionWeeks.map((r) => r.sellInUsd)), sum(w.staffWeeks.map((r) => r.sellInUsd)));
  eq('Door sell-in by week = region sell-in (USD)', sum(w.regionWeeks.map((r) => r.sellInUsd)), sum(w.doorWeeks.map((r) => r.sellInUsd)));
  eq('Door stock by week = region channel stock (units)', sum(w.regionWeeks.map((r) => r.channelStockUnits)), sum(w.doorWeeks.map((r) => r.stockUnits)));
  // One quarter-to-date window (lib/dates.ts): the VP home figure is the sum of the regions'.
  const qtdOrders = w.orders.filter((o) => inQtd(o.row.placedAt as Date));
  const qtdNational = sum(qtdOrders.map((o) => o.row.netUsd));
  const qtdByRegion = world.regions.map((r) => sum(qtdOrders.filter((o) => o.row.regionId === r.id).map((o) => o.row.netUsd)));
  eq(`QTD direct revenue, ${QTD_FROM_ISO} to ${QTD_LAST_DAY_ISO}: VP home = sum of the regions (USD)`, sum(qtdByRegion), qtdNational);
  eq('QTD orders = orders dated from the quarter start (generator calendar)', w.orders.filter((o) => o.day >= QUARTER_START).length, qtdOrders.length);
  const weeklyDirect = (r: (typeof w.regionWeeks)[number]) => r.dtcEcomUsd + r.dtcAssistedUsd + r.boutiqueUsd;
  const firstWeek = isoDate(qtdWeekRange().gte);
  const straddle = sum(w.orders.filter((o) => WEEKS[o.week].iso === firstWeek && !inQtd(o.row.placedAt as Date)).map((o) => o.row.netUsd));
  eq(
    'QTD direct revenue = weekly rows from the week the quarter starts in, less the days before it (USD)',
    sum(w.regionWeeks.filter((r) => qtdShareOfRecordedWeek(r.weekStart as Date) > 0).map(weeklyDirect)) - straddle,
    qtdNational,
  );
  eq('Orders dated before launch or after today', 0, w.orders.filter((o) => o.day < dn(world.dtcLaunch) || o.day >= ASOF).length);
  eq('Weeks of history', WEEKS.length, new Set(w.regionWeeks.map((r) => (r.weekStart as Date).getTime())).size);

  // KPI bridge measures hold together week by week
  const kpiBad = w.regionWeeks.filter(
    (r) =>
      r.paidAtOrderUsd! + r.financedUsd! !== weeklyDirect(r) ||
      r.dealerLinesFilled! > r.dealerLinesOrdered! ||
      r.ordersFromStock! > r.orders ||
      r.waitlistServed30d! > r.waitlistServed! ||
      r.waitlistServed! > r.orders ||
      r.coopUsd! > r.marketingUsd,
  ).length;
  check('KPI measures: paid + financed = direct revenue; filled, from-stock, waitlist and co-op within their totals', `0 of ${w.regionWeeks.length} region-weeks differ`, `${kpiBad} differ`, kpiBad === 0);

  // Activity rows reconcile with the weekly metrics in the activity window
  const actual = new Map<string, { outreach: number; booked: number; held: number }>();
  const staffById = new Map(w.staff.map((s) => [s.row.id, s]));
  for (const a of w.activities) {
    const day = dn(isoDate(a.at as Date));
    if (day >= ASOF) continue;
    const week = weekIndexOf(day);
    const k = staffWeekKey(a.staffId, week);
    const e = actual.get(k) ?? { outreach: 0, booked: 0, held: 0 };
    if (OUTREACH_TYPES.has(a.type)) {
      e.outreach++;
      if (a.outcome === 'booked') e.booked++;
    }
    if (CONSULT_TYPES.has(a.type) && HELD_OUTCOMES.has(a.outcome)) e.held++;
    actual.set(k, e);
  }
  let activityMismatch = 0;
  let windowRows = 0;
  for (const r of w.staffWeeks) {
    const s = staffById.get(r.staffId)!;
    const week = WEEKS.findIndex((wk) => r.id.endsWith(wk.iso));
    if (week < ACTIVITY_FROM_WEEK || isLead(s)) continue;
    windowRows++;
    const e = actual.get(r.id) ?? { outreach: 0, booked: 0, held: 0 };
    if (e.outreach !== r.outreach || e.booked !== r.consultsBooked || e.held !== r.consultsHeld) activityMismatch++;
  }
  check(`Activity rows = weekly metrics, last ${synth.activityWeeks} weeks`, `0 of ${windowRows} staff-weeks differ`, `${activityMismatch} differ`, activityMismatch === 0);

  // Northeast gates: just under (PRD 4.4)
  const ne = w.staff.filter((s) => s.row.regionId === fixed);
  const readiness = sum(ne.map((s) => s.row.readiness)) / ne.length;
  check(
    'Northeast readiness just under the gate (ASM-11)',
    `${world.readinessGatePct - t.readinessUnderGateMaxGap} to under ${world.readinessGatePct}`,
    (Math.round(readiness * 10) / 10).toFixed(1),
    readiness < world.readinessGatePct && readiness >= world.readinessGatePct - t.readinessUnderGateMaxGap,
  );
  const neOwners = known.filter((c) => c.row.regionId === fixed && c.door!.row.format !== 'group_owned');
  const coverage = (neOwners.filter((c) => c.advisor).length / neOwners.length) * 100;
  check(
    'Northeast client coverage just under the gate (ASM-12)',
    `${world.clientCoverageGatePct - t.coverageUnderGateMaxGap} to under ${world.clientCoverageGatePct}`,
    (Math.round(coverage * 10) / 10).toFixed(1),
    coverage < world.clientCoverageGatePct && coverage >= world.clientCoverageGatePct - t.coverageUnderGateMaxGap,
  );
  const doorCoverage = sum(w.doors.map((d) => d.row.clientsMigrated));
  eq('Door owner counters = owners with a named advisor', known.filter((c) => c.advisor).length, doorCoverage);

  // The national story: direct revenue crosses wholesale sell-in
  const crossover = (regionIds: string[]) => {
    const series = WEEKS.map((wk) => {
      const rows = w.regionWeeks.filter((r) => regionIds.includes(r.regionId) && r.id.endsWith(wk.iso));
      return { direct: sum(rows.map((r) => r.dtcEcomUsd + r.dtcAssistedUsd + r.boutiqueUsd)), sellIn: sum(rows.map((r) => r.sellInUsd)) };
    });
    // The first week from which direct revenue stays above sell-in.
    let first = -1;
    for (let i = series.length - 1; i >= LAUNCH_WEEK && series[i].direct > series[i].sellIn; i--) first = i;
    return first;
  };
  const wave1 = world.regions.filter((r) => r.wave === 1).map((r) => r.id);
  const w1 = crossover(wave1);
  check(
    'Wave 1 regions: direct revenue crosses sell-in, weeks after launch',
    `${t.wave1CrossoverWeeks[0]} to ${t.wave1CrossoverWeeks[1]}`,
    w1 < 0 ? 'never' : String(w1 - LAUNCH_WEEK),
    w1 >= 0 && w1 - LAUNCH_WEEK >= t.wave1CrossoverWeeks[0] && w1 - LAUNCH_WEEK <= t.wave1CrossoverWeeks[1],
  );
  const neCross = crossover([fixed]);
  check(
    'Northeast: direct revenue crosses sell-in in the most recent weeks',
    `within the last ${t.northeastCrossoverLastWeeks} weeks`,
    neCross < 0 ? 'never' : `week of ${WEEKS[neCross].iso}`,
    neCross >= WEEKS.length - t.northeastCrossoverLastWeeks,
  );

  // Talent: the Northeast story and the national mix (PRD 5.4a)
  const histories = new Map(w.staff.map((s) => [s.row.id, reviewHistory(w.people.get(s.row.id)!)]));
  const fits = w.staff.map((s) => ({
    s,
    fit: roleFit(w.people.get(s.row.id)!, histories.get(s.row.id)!, s.coaching ? isoOf(s.coaching.since) : null),
  }));
  const raised = fits.filter((f) => f.fit.raise);
  const neRaised = raised.filter((f) => f.s.row.regionId === fixed).map((f) => f.s.row.name).join(', ');
  eq('Open role-fit reviews in Northeast', "James O'Connor", neRaised || 'none');
  const reviewProposals = w.proposals.filter((p) => p.agent === 'talent_review');
  const allMeet = reviewProposals.length === raised.length && reviewProposals.every((p) => raised.some((f) => f.s.row.id === p.staffId));
  check(`Every role-fit review meets raiseWhen (${talent.roleFitReview.consecutiveReviews} off-track reviews, academy ${talent.roleFitReview.minAcademyPct}%+, coaching ${talent.roleFitReview.minCoachingWeeks}+ weeks)`, `${raised.length} raised, all meet`, `${reviewProposals.length} raised, ${allMeet ? 'all meet' : 'mismatch'}`, allMeet);
  const latest = (name: string) => histories.get(w.staff.find((s) => s.row.name === name)!.row.id)!;
  const tom = latest('Tom Kessler');
  const tomNow = tom.at(-1)!;
  const tomRising = tomNow.momentum > tom.at(-2)!.momentum && tomNow.inputs.readinessDelta > 0;
  check('Tom Kessler: Needs support, momentum rising since coaching', 'Needs support, rising', `${tomNow.cell}, ${tomRising ? 'rising' : 'not rising'}`, tomNow.cell === 'Needs support' && tomRising);
  const james = latest("James O'Connor").slice(-2).map((h) => h.status).join(', ');
  eq("James O'Connor at the last two reviews", 'off_track, off_track', james);
  for (const name of ['Marcus Bell', 'Lauren Kim']) eq(`${name} now`, 'Leading the change', latest(name).at(-1)!.cell);
  const now = w.staff.map((s) => histories.get(s.row.id)!.at(-1)!.status);
  for (const status of ['on_track', 'watch', 'off_track'] as TrackStatus[]) {
    within(`National ${status.replace('_', ' ')} share`, t.trackSharePct[status], (now.filter((x) => x === status).length / now.length) * 100, '%');
  }

  // The latest review is not a still picture: people moved since the one before, both ways.
  const lastTwo = w.staff.map((s) => ({ name: s.row.name, h: histories.get(s.row.id)!.slice(-2) }));
  const rank: Record<TrackStatus, number> = { off_track: 0, watch: 1, on_track: 2 };
  const up = lastTwo.filter((x) => rank[x.h[1].status] > rank[x.h[0].status]);
  const down = lastTwo.filter((x) => rank[x.h[1].status] < rank[x.h[0].status]);
  const reviewDate = lastTwo[0].h[1].reviewDate;
  check(
    `People whose track status moved at the ${reviewDate} review`,
    `${t.minTrackMovers} or more, some up and some down`,
    `${up.length + down.length} (${up.length} up, ${down.length} down)`,
    up.length + down.length >= t.minTrackMovers && up.length > 0 && down.length > 0,
  );
  const sarah = lastTwo.find((x) => x.name === 'Sarah Lindqvist')!.h.map((h) => h.status).join(' to ');
  eq(`Sarah Lindqvist at the ${reviewDate} review`, 'watch to on_track', sarah);
  const tomBefore = tom.at(-2)!.status;
  eq('Tom Kessler at the review before', 'watch', tomBefore);

  // Wave 1 exited on schedule, so it must have passed its gate
  for (const region of world.regions.filter((r) => r.wave === 1)) {
    const gateWeek = weekIndexOf(dn(world.waves.find((x) => x.wave === 1)!.gateDate));
    const team = w.staff.filter((s) => s.row.regionId === region.id);
    const r = sum(team.map((s) => s.readinessWeekly[gateWeek])) / team.length;
    check(`${region.name} readiness at its gate`, `${world.readinessGatePct} or more`, (Math.round(r * 10) / 10).toFixed(1), r >= world.readinessGatePct);
  }

  // Proposals
  const watch = w.proposals.filter((p) => p.agent === ASSUMPTION_WATCH);
  within('Agent proposals', t.proposals, w.proposals.length - watch.length);
  const flagged = listWatch().filter((x) => x.recording && x.recording.output.verdict !== 'holds');
  eq('Assumption watch proposals = recorded checks that do not hold', flagged.length, watch.length);
  eq('Assumption watch proposals awaiting a decision', watch.length, watch.filter((p) => p.status === 'pending').length);
  const agents = ['outreach', 'attribution', 'allocation', 'stock_buyback', 'service_coverage', 'coaching', 'wave_gate', 'talent_review'];
  eq('Agents with at least one proposal', agents.length, agents.filter((a) => w.proposals.some((p) => p.agent === a)).length);
  const pendingAgents = agents.filter((a) => w.proposals.some((p) => p.agent === a && p.status === 'pending'));
  eq('Agents with a pending proposal', agents.length, pendingAgents.length);
  const waveOf = (regionId: string | null | undefined) => world.regions.find((r) => r.id === regionId)?.wave;
  eq('Wave 1 proposals still pending', 0, w.proposals.filter((p) => waveOf(p.regionId) === 1 && p.status === 'pending').length);
  // A bulk decision is one parent event (batchId = its own id) with one child per item.
  const parents = new Set(w.audits.filter((a) => a.batchId && a.id === a.batchId).map((a) => a.id));
  const children = w.audits.filter((a) => a.batchId && a.id !== a.batchId);
  eq('Decided proposals with an audit event', w.proposals.filter((p) => p.status !== 'pending').length, w.audits.length - children.length);
  eq('Audit child events with a parent event', children.length, children.filter((a) => parents.has(a.batchId!)).length);
  eq('Audit batches with at least one child', parents.size, new Set(children.map((a) => a.batchId)).size);
  const multi = w.proposals.filter((p) => p.status !== 'pending' && (p.agent === 'outreach' || (p.agent === 'allocation' && p.status === 'approved')));
  eq('Bulk decisions (outreach, approved allocation) grouped as a batch', multi.length, multi.filter((p) => parents.has(`AB-${p.id}`)).length);
  return out;
}

export function printTieOuts(rows: TieOut[]): boolean {
  const width = (key: keyof TieOut) => Math.max(...rows.map((r) => String(r[key]).length), key.length);
  const cols = [width('name'), width('expected'), width('actual')];
  const line = (a: string, b: string, c: string, d: string) => `${a.padEnd(cols[0])}  ${b.padEnd(cols[1])}  ${c.padEnd(cols[2])}  ${d}`;
  console.log(line('Tie-out', 'Expected', 'Actual', 'Result'));
  console.log(line('-'.repeat(cols[0]), '-'.repeat(cols[1]), '-'.repeat(cols[2]), '------'));
  for (const r of rows) console.log(line(r.name, r.expected, r.actual, r.ok ? 'ok' : 'FAIL'));
  const failed = rows.filter((r) => !r.ok).length;
  console.log(failed ? `\n${failed} of ${rows.length} tie-outs FAILED.` : `\nAll ${rows.length} tie-outs pass.`);
  return failed === 0;
}
