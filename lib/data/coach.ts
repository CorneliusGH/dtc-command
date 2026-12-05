// What the coach knows (PRD 6): a compact set of figures for the current persona and scope,
// read from the database, and the prepared answers to the preset questions, computed from
// the same figures. The model, when connected, is handed `data` and nothing else.
import { portal, regionById, regionPhase, talent, world, type CoachScope, type Persona } from '@/lib/config';
import { CLIENT_VIEWS, getBook, listClients, type ClientListRow, type ClientView } from '@/lib/data/clients';
import { getChangeHome } from '@/lib/data/home';
import { listProposals } from '@/lib/data/proposals';
import { getRegionSummaries } from '@/lib/data/regions';
import { RECENT_FULL_WEEKS, listStaff, listStaffNames } from '@/lib/data/staff';
import { getTeam } from '@/lib/data/team';
import { getChannelEconomics } from '@/lib/data/transition';
import { daysFromAsOf, formatDate } from '@/lib/dates';
import { count, pct, usd } from '@/lib/format';
import { gateStatus } from '@/lib/gate';
import { agent, channelPref, clientStatus, consent, risk, role, segment, stage, todayReason, trackStatus } from '@/lib/labels';

export type CoachParams = { scope: CoachScope; regionId?: string; advisorId?: string; view?: string; page?: number };
export type CoachContext = {
  scope: CoachScope;
  /** What the figures cover, in words: "Northeast team", "Tom Kessler's book". */
  subject: string;
  /** The figures sent to the model. */
  data: Record<string, unknown>;
  /** Answers to the preset questions, by preset ID, written by code from the same figures. */
  prepared: Record<string, string>;
};

const LEAD = 'regional_dtc_lead';
const one = (n: number) => n.toFixed(1);
const round1 = (n: number) => Math.round(n * 10) / 10;
const lines = (xs: Array<string | null | false>) => xs.filter(Boolean).join('\n');
const STATUS_RANK: Record<string, number> = { off_track: 0, watch: 1, on_track: 2 };

async function national(): Promise<CoachContext> {
  const [regions, econ, pending] = await Promise.all([getRegionSummaries(), getChannelEconomics(), listProposals({ status: 'pending' })]);
  const rows = regions.map((r) => ({ r, gate: gateStatus(r), phase: regionPhase(r.id) }));
  const under = rows.filter((x) => x.gate.state === 'under_gate');
  const byAgent = new Map<string, number>();
  for (const p of pending) byAgent.set(p.agent, (byAgent.get(p.agent) ?? 0) + 1);
  const top = pending.slice(0, 5);
  const regionName = (id: string | null) => (id ? (regionById(id)?.name ?? id) : 'National');

  return {
    scope: 'national',
    subject: 'National view',
    data: {
      asOf: world.asOf,
      gates: { readinessGatePct: world.readinessGatePct, clientCoverageGatePct: world.clientCoverageGatePct },
      quarterToDate: econ && {
        from: formatDate(econ.from),
        to: formatDate(econ.to),
        directRevenueUsd: econ.direct.rev,
        directGrossProfitUsd: econ.direct.gp,
        wholesaleSellInUsd: econ.legacy.rev,
        wholesaleGrossProfitUsd: econ.legacy.gp,
        sameWeeksLastYear: { directRevenueUsd: econ.direct.priorRev, wholesaleSellInUsd: econ.legacy.priorRev, totalGrossProfitUsd: econ.total.priorGp },
        totalGrossProfitUsd: econ.total.gp,
        directOrders: econ.directOrders,
        dealerMarginRecapturedUsd: econ.dealerMarginRecapturedUsd,
      },
      regions: rows.map(({ r, gate, phase }) => ({
        name: r.name,
        wave: r.wave.wave,
        phase,
        noticeDate: r.wave.noticeDate,
        gateDate: r.wave.gateDate,
        exitDate: r.wave.exitDate,
        gate: gate.label,
        readinessPct: round1(r.readinessPct),
        clientCoveragePct: round1(r.coveragePct),
        ownersKnown: r.ownersKnown,
        ownersWithAdvisor: r.ownersWithAdvisor,
        directRevenueQtdUsd: r.qtd.directUsd,
        wholesaleSellInQtdUsd: r.qtd.sellInUsd,
        proposalsAwaitingDecision: r.pendingProposals,
      })),
      proposalsAwaitingDecision: {
        total: pending.length,
        byAgent: Object.fromEntries([...byAgent.entries()].map(([a, n]) => [agent(a).label, n])),
        largestByImpact: top.map((p) => ({ id: p.id, agent: agent(p.agent).label, title: p.title, region: regionName(p.regionId), impactUsd: p.impactUsd, confidence: p.confidence })),
      },
    },
    prepared: {
      risk: under.length
        ? lines([
            `${under.map((x) => x.r.name).join(' and ')} ${under.length === 1 ? 'is' : 'are'} under the wave gate.`,
            ...under.map(
              ({ r }) =>
                `- ${r.name}: readiness ${pct(r.readinessPct, 1)} against ${pct(world.readinessGatePct)}, client coverage ${pct(r.coveragePct, 1)} against ${pct(world.clientCoverageGatePct)}. Gate review ${formatDate(r.wave.gateDate)}, exit ${formatDate(r.wave.exitDate)}. ${count(r.ownersKnown - r.ownersWithAdvisor)} owners from exiting doors have no named advisor.`,
            ),
          ])
        : 'No region on notice is under its wave gate.',
      economics: econ
        ? lines([
            `Quarter to date (${formatDate(econ.from)} to ${formatDate(econ.to)}), direct revenue is ${usd(econ.direct.rev)} against ${usd(econ.legacy.rev)} of wholesale sell-in.`,
            `- Gross profit: ${usd(econ.direct.gp)} direct and ${usd(econ.legacy.gp)} wholesale, ${usd(econ.total.gp)} in total against ${usd(econ.total.priorGp)} in the same weeks last year.`,
            `- Dealer margin kept on direct sales: ${usd(econ.dealerMarginRecapturedUsd)}, on ${count(econ.directOrders)} direct orders.`,
          ])
        : 'No weekly figures are loaded for this quarter.',
      decisions: pending.length
        ? lines([
            `${count(pending.length)} proposals are awaiting a decision: ${[...byAgent.entries()].map(([a, n]) => `${count(n)} from the ${agent(a).label.toLowerCase()}`).join(', ')}.`,
            'Largest by impact:',
            ...top.filter((p) => p.impactUsd !== null).slice(0, 3).map((p) => `- ${p.id}, ${regionName(p.regionId)}: ${p.title} (${usd(p.impactUsd!)}).`),
          ])
        : 'No proposal is awaiting a decision.',
    },
  };
}

async function region(regionId: string | undefined): Promise<CoachContext> {
  const [team, summaries, pending] = await Promise.all([getTeam(regionId), getRegionSummaries(), listProposals({ regionId, status: 'pending' })]);
  const mine = summaries.filter((r) => !regionId || r.id === regionId);
  const field = team.filter((m) => m.newRole !== LEAD);
  const name = regionId ? (regionById(regionId)?.name ?? regionId) : 'all regions';
  const statusOf = (m: (typeof team)[number]) => (m.talent.current ? trackStatus(m.talent.current.status).label : 'Not yet reviewed');
  const needs = [...field]
    .filter((m) => m.talent.current && m.talent.current.status !== 'on_track')
    .sort((a, b) => STATUS_RANK[a.talent.current!.status] - STATUS_RANK[b.talent.current!.status] || a.talent.current!.performance - b.talent.current!.performance || a.id.localeCompare(b.id));
  const leaders = [...field]
    .filter((m) => m.talent.current?.status === 'on_track')
    .sort((a, b) => b.talent.current!.performance + b.talent.current!.momentum - (a.talent.current!.performance + a.talent.current!.momentum) || a.id.localeCompare(b.id));
  const onNotice = mine.filter((r) => regionPhase(r.id) === 'noticed');
  const below = (id: string) =>
    [...field].filter((m) => m.regionId === id && m.readiness < world.readinessGatePct).sort((a, b) => a.readiness - b.readiness || a.id.localeCompare(b.id)).slice(0, 2);

  return {
    scope: 'region',
    subject: regionId ? `${name} team` : 'All regions',
    data: {
      asOf: world.asOf,
      gates: { readinessGatePct: world.readinessGatePct, clientCoverageGatePct: world.clientCoverageGatePct },
      consultConversionBenchmarkPct: talent.scoring.consultConversionBenchmarkPct,
      regions: mine.map((r) => ({
        name: r.name,
        phase: regionPhase(r.id),
        gate: gateStatus(r).label,
        gateDate: r.wave.gateDate,
        exitDate: r.wave.exitDate,
        readinessPct: round1(r.readinessPct),
        clientCoveragePct: round1(r.coveragePct),
        ownersFromExitingDoors: r.ownersKnown,
        ownersWithoutAdvisor: r.ownersKnown - r.ownersWithAdvisor,
        directRevenueQtdUsd: r.qtd.directUsd,
      })),
      people: team.map((m) => ({
        name: m.name,
        region: regionById(m.regionId)?.name ?? m.regionId,
        was: role(m.legacyRole).label,
        now: role(m.newRole).label,
        stage: stage(m.stage).label,
        readiness: m.readiness,
        trackStatus: statusOf(m),
        position: m.talent.current?.cell ?? null,
        momentum: m.momentumChange === null ? null : m.momentumChange > 0 ? 'rising' : m.momentumChange < 0 ? 'falling' : 'steady',
        attributedRevenueQtdUsd: m.attributedQtd,
        targetQtdUsd: m.targetQtd,
        attainmentPct: m.attainPct === null ? null : Math.round(m.attainPct),
        consultsPerWeek: round1(m.consultsPerWeek),
        consultConversionPct: m.conversionPct === null ? null : Math.round(m.conversionPct),
        bookSize: m.bookSize,
        ownersNeverContacted: m.neverContacted,
        academyPct: m.academyPct,
        attritionRisk: risk(m.attritionRisk).label,
        coachedBy: m.coaching?.since ? m.coaching.coachName : null,
        signal: m.signal,
      })),
      recentWeeksAveraged: RECENT_FULL_WEEKS,
      proposalsAwaitingDecision: { total: pending.length, largestByImpact: pending.slice(0, 5).map((p) => ({ id: p.id, agent: agent(p.agent).label, title: p.title, impactUsd: p.impactUsd })) },
    },
    prepared: {
      attention: needs.length
        ? lines([`${count(needs.length)} of ${count(field.length)} people in ${name} are not on track. Start with:`, ...needs.slice(0, 3).map((m) => `- ${m.name} (${statusOf(m)}): ${m.signal}.`)])
        : `Everyone in ${name} is on track at the latest monthly review.`,
      gate: onNotice.length
        ? lines(
            onNotice.flatMap((r) => {
              const low = below(r.id);
              return [
                `${r.name} is ${gateStatus(r).label.toLowerCase()}: readiness ${pct(r.readinessPct, 1)} against ${pct(world.readinessGatePct)}, client coverage ${pct(r.coveragePct, 1)} against ${pct(world.clientCoverageGatePct)}. The gate review is on ${formatDate(r.wave.gateDate)}, in ${count(daysFromAsOf(r.wave.gateDate))} days.`,
                low.length ? `- Furthest below the readiness gate: ${low.map((m) => `${m.name} (${count(m.readiness)})`).join(' and ')}.` : null,
                `- ${count(r.ownersKnown - r.ownersWithAdvisor)} of ${count(r.ownersKnown)} owners from exiting doors have no named advisor.`,
              ];
            }),
          )
        : 'No region in this view is on notice, so no gate review is coming up.',
      leaders: leaders.length
        ? lines([`On track and furthest along in ${name}:`, ...leaders.slice(0, 3).map((m) => `- ${m.name}, ${role(m.newRole).label.toLowerCase()} (${m.talent.current!.cell}): ${m.signal}.`)])
        : `Nobody in ${name} is on track at the latest monthly review.`,
    },
  };
}

const ownerLine = (c: ClientListRow) => `${c.firstName} ${c.lastName} (${c.id})`;

async function book(advisorId: string, viewParam: string | undefined, page: number): Promise<CoachContext | null> {
  const view = CLIENT_VIEWS.find((v) => v === viewParam) as ClientView | undefined;
  const size = Math.min(portal.clienteling.pageSize, portal.coach.contextRows);
  const who = (await listStaffNames()).find((s) => s.id === advisorId);
  if (!who) return null;
  const [b, me, inView, likely] = await Promise.all([
    getBook(advisorId),
    listStaff(who.regionId).then((rows) => rows.find((r) => r.id === advisorId) ?? null),
    listClients({ advisorId, view, take: size, skip: (Math.max(1, page) - 1) * portal.clienteling.pageSize }),
    listClients({ advisorId, take: 5 }),
  ]);
  if (!me) return null;
  const watch = (c: ClientListRow) => b.products[c.ownerships[0]?.productRef ?? '']?.name ?? null;
  const detail = (reason: string, c: ClientListRow): string => {
    const waiting = c.waitlistRef ? b.products[c.waitlistRef] : undefined;
    if (reason === 'not_contacted') return c.originDoor ? `bought at ${c.originDoor.name}${c.originDoor.exitDate ? `, which exits ${formatDate(c.originDoor.exitDate)}` : ''}` : 'never contacted';
    if (reason === 'waitlist_match') return waiting ? `waitlisted for the ${waiting.name}, ${count(waiting.dtcStock)} in stock` : 'waitlisted';
    if (reason === 'service_due') return c.serviceDue ? `service due ${formatDate(c.serviceDue)}` : 'service due';
    return c.watchIdScannedAt ? `activated Watch ID on ${formatDate(c.watchIdScannedAt)}` : 'activated Watch ID';
  };
  const row = (c: ClientListRow) => ({
    id: c.id,
    name: `${c.firstName} ${c.lastName}`,
    segment: segment(c.segment).label,
    status: clientStatus(c.status).label,
    consent: consent(c.consent).label,
    originDoor: c.originDoor?.name ?? null,
    originDoorExit: c.originDoor?.exitDate ? formatDate(c.originDoor.exitDate) : null,
    watchesOwned: c.watchesOwned,
    latestWatch: watch(c),
    lastContact: c.lastContact ? formatDate(c.lastContact) : 'Never',
    propensity: c.propensity,
    nextBestAction: c.nextBestAction,
    channel: channelPref(c.channelPref).label,
  });
  const firsts = b.today.filter((g) => g.rows.length > 0);
  const regionName = regionById(me.regionId)?.name ?? me.regionId;

  return {
    scope: 'book',
    subject: `${me.name}’s book`,
    data: {
      asOf: world.asOf,
      advisor: { name: me.name, role: role(me.newRole).label, region: regionName, stage: stage(me.stage).label },
      targets: {
        attributedRevenueQtdUsd: me.attributedQtd,
        targetQtdUsd: me.targetQtd,
        attainmentPct: me.attainPct === null ? null : Math.round(me.attainPct),
        consultsPerWeek: round1(me.consultsPerWeek),
        consultConversionPct: me.conversionPct === null ? null : Math.round(me.conversionPct),
        consultConversionBenchmarkPct: talent.scoring.consultConversionBenchmarkPct,
        recentWeeksAveraged: RECENT_FULL_WEEKS,
        readiness: me.readiness,
        readinessGate: world.readinessGatePct,
      },
      bookHealth: {
        owners: b.health.size,
        byStatus: Object.fromEntries(Object.entries(b.health.byStatus).map(([s, n]) => [clientStatus(s).label, n])),
        contactedPct: b.health.contactedPct === null ? null : Math.round(b.health.contactedPct),
        neverContacted: b.health.neverContacted,
        optedInToContact: b.health.optedIn,
        optedOut: b.health.optedOut,
        watchIdActivated: b.health.watchIdActivated,
        onWaitlist: b.health.waitlisted,
        averagePropensity: round1(b.health.avgPropensity),
        expectedRevenueNext90DaysUsd: b.health.expectedUsd,
      },
      todaysList: b.today.map((g) => ({ reason: todayReason(g.reason).label, total: g.total, shown: g.rows.map((c) => ({ ...row(c), why: detail(g.reason, c) })) })),
      ownersInView: { view: view ?? 'whole book', total: inView.total, shown: inView.rows.length, order: 'highest propensity first', rows: inView.rows.map(row) },
      highestPropensityInWholeBook: likely.rows.map(row),
      propensityNote: 'Propensity is a 0 to 100 score of buying in the next 90 days.',
    },
    prepared: {
      first_calls: firsts.length
        ? lines([
            'From today’s list, one owner per reason:',
            ...firsts.map((g) => {
              const c = g.rows[0];
              return `- ${ownerLine(c)}, ${detail(g.reason, c)}: propensity ${count(c.propensity)}, prefers ${channelPref(c.channelPref).label.toLowerCase()}. ${c.nextBestAction}.`;
            }),
            `${count(b.today[0].total)} inherited owners have not been contacted yet.`,
          ])
        : 'Nothing is on today’s list.',
      target: lines([
        `${me.name} has ${usd(me.attributedQtd)} of attributed revenue this quarter against a target of ${usd(me.targetQtd)}${me.attainPct === null ? '' : `, ${pct(me.attainPct)}`}.`,
        `- Consults: ${one(me.consultsPerWeek)} a week over the last ${count(RECENT_FULL_WEEKS)} full weeks${me.conversionPct === null ? '' : `, converting ${pct(me.conversionPct)} against a benchmark of ${pct(talent.scoring.consultConversionBenchmarkPct)}`}.`,
        b.health.contactedPct === null ? null : `- Book: ${pct(b.health.contactedPct)} contacted; ${count(b.health.neverContacted)} of ${count(b.health.size)} owners never contacted.`,
        `- Readiness ${count(me.readiness)} against the gate of ${count(world.readinessGatePct)}.`,
      ]),
      likely: likely.rows.length
        ? lines([
            'Highest propensity to buy in the next 90 days:',
            ...likely.rows.map((c) => `- ${ownerLine(c)}: ${count(c.propensity)}. ${c.nextBestAction}.`),
            `Expected revenue from the whole book over 90 days: ${usd(b.health.expectedUsd)}.`,
          ])
        : 'The book has no owners yet.',
    },
  };
}

async function change(): Promise<CoachContext> {
  const home = await getChangeHome();
  const rows = home.regions.map((r) => ({ r, phase: regionPhase(r.id), gap: world.readinessGatePct - r.readinessPct }));
  const gated = rows.filter((x) => x.phase === 'noticed').sort((a, b) => b.gap - a.gap);
  const resisting = rows.filter((x) => (x.r.stages.resisting ?? 0) > 0).sort((a, b) => b.r.stages.resisting - a.r.stages.resisting || a.r.id.localeCompare(b.r.id));
  const totalResisting = rows.reduce((t, x) => t + (x.r.stages.resisting ?? 0), 0);
  const high = home.atRisk.filter((s) => s.attritionRisk === 'high');

  return {
    scope: 'change',
    subject: 'Readiness, all regions',
    data: {
      asOf: world.asOf,
      readinessGatePct: world.readinessGatePct,
      regions: rows.map(({ r, phase }) => ({
        name: r.name,
        wave: r.wave,
        phase,
        people: r.people,
        readinessPct: round1(r.readinessPct),
        stages: Object.fromEntries(Object.entries(r.stages).map(([s, n]) => [stage(s).label, n])),
      })),
      attritionRisk: home.atRisk.slice(0, portal.coach.contextRows).map((s) => ({
        name: s.name,
        region: s.region.name,
        role: role(s.newRole).label,
        tenureYears: s.tenureYears,
        stage: stage(s.stage).label,
        readiness: s.readiness,
        risk: risk(s.attritionRisk).label,
      })),
      fieldStaff: home.staff,
    },
    prepared: {
      furthest: gated.length
        ? lines([
            `Of the regions on notice, ${gated[0].r.name} is furthest from the readiness gate: ${pct(gated[0].r.readinessPct, 1)} against ${pct(world.readinessGatePct)}.`,
            ...gated.slice(1).map((x) => `- ${x.r.name}: ${pct(x.r.readinessPct, 1)}.`),
            `- In ${gated[0].r.name}, ${count(gated[0].r.stages.resisting ?? 0)} of ${count(gated[0].r.people)} people are at the resisting stage.`,
          ])
        : 'No region is on notice today.',
      leaving: home.atRisk.length
        ? lines([
            `${count(home.atRisk.length)} of ${count(home.staff)} people carry a medium or high attrition risk; ${count(high.length)} are high.`,
            ...home.atRisk.slice(0, 5).map((s) => `- ${s.name}, ${s.region.name}: ${risk(s.attritionRisk).label.toLowerCase()} risk, ${count(s.tenureYears)} years, ${stage(s.stage).label.toLowerCase()}, readiness ${count(s.readiness)}.`),
          ])
        : 'Nobody carries a medium or high attrition risk.',
      stuck: totalResisting
        ? lines([`${count(totalResisting)} of ${count(home.staff)} people are at the resisting stage.`, ...resisting.map((x) => `- ${x.r.name}: ${count(x.r.stages.resisting)} of ${count(x.r.people)}, readiness ${pct(x.r.readinessPct, 1)}.`)])
        : 'Nobody is at the resisting stage.',
    },
  };
}

/** The figures for one scope, checked against the persona: an advisor's book is always their own. */
export async function buildCoachContext(persona: Persona, p: CoachParams): Promise<CoachContext | null> {
  switch (p.scope) {
    case 'national':
      return national();
    case 'change':
      return change();
    case 'region':
      return region(regionById(p.regionId ?? '')?.id);
    case 'book': {
      const names = await listStaffNames();
      const own = persona.staffName ? names.find((s) => s.name === persona.staffName) : undefined;
      const id = own?.id ?? p.advisorId;
      return id ? book(id, p.view, p.page ?? 1) : null;
    }
  }
}
