// PRD 4.8: agent proposals, each derived from the generated data and carrying the
// data that produced it. Regions whose wave has exited hold decided history; regions
// on notice hold pending proposals. Nothing here is approved by code at runtime:
// "decided" rows are seeded history with a named person.
import type { Prisma } from '@prisma/client';
import { portal, synth, talent, world, type Phase } from '@/lib/config';
import { formatDate } from '@/lib/dates';
import { introDraft } from '@/lib/outreach';
import { reviewHistory, roleFit, type TalentPerson } from '@/lib/talent';
import { productByRef, type ClientBook, type ClientX } from './clients';
import { WHOLESALE_UNIT_USD, sellThroughAt, type DoorX } from './doors';
import { strongEvidence, type OrderX } from './orders';
import { isLead, leadOf, type StaffX } from './staff';
import { ASOF, LAST_WEEK, LAUNCH, QUARTER_END, WEEKS, at, isoOf, pad, stream, sum, waveOfRegion, weekIndexOf } from './util';

export type ProposalRow = Prisma.AgentProposalCreateManyInput;
export type AuditRow = Prisma.AuditEventCreateManyInput;
type Draft = Omit<ProposalRow, 'id' | 'createdAt' | 'status'> & { createdDay: number; decision?: Decision };
type Decision = { day: number; approved: boolean; by: string };

const REJECT_NOTES: Record<string, string[]> = {
  wrong_data: ['Figures did not match the dealer statement', 'Client record was a duplicate'],
  wrong_timing: ['Too close to the exit date to act on', 'Hold until after the holiday period'],
  relationship_risk: ['Dealer owner asked to tell these clients personally first', 'Long-standing relationship; handle in person'],
  policy: ['Outside the attribution window as written', 'Not covered by the buyback terms'],
  other: ['Superseded by a later proposal'],
};
const month = (iso: string) => formatDate(iso).slice(0, 3);
const numberWord = (n: number) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
const phaseOf = (regionId: string, staff: StaffX[]): Phase => leadOf(staff, regionId).phase;

export type CoachingPlan = { staff: StaffX; coach: StaffX; createdDay: number; decision?: Decision };

/** Who gets a coaching pairing: resisting people in regions on notice or exited. Run before activities. */
export function planCoaching(staff: StaffX[]): CoachingPlan[] {
  const rng = stream('coaching');
  const plans: CoachingPlan[] = [];
  for (const region of world.regions) {
    const team = staff.filter((s) => s.row.regionId === region.id && !isLead(s));
    const lead = leadOf(staff, region.id);
    if (lead.phase === 'open') continue;
    const coachPool = [...team].sort((a, b) => b.readinessWeekly.at(-1)! - a.readinessWeekly.at(-1)! || a.row.id.localeCompare(b.row.id));
    for (const s of team) {
      if (s.stage !== 'resisting') continue;
      if (s.coaching) {
        // Fixed roster: the pairing was approved on the date in config.
        const coach = team.find((t) => t.row.name === s.coaching!.coach);
        if (!coach) throw new Error(`Coach ${s.coaching.coach} is not in ${region.id}`);
        plans.push({ staff: s, coach, createdDay: s.coaching.since - 3, decision: { day: s.coaching.since, approved: true, by: lead.row.name } });
        continue;
      }
      const coach = coachPool.find((t) => t !== s)!;
      if (lead.phase === 'exited') {
        const createdDay = LAUNCH + synth.agents.coaching.wave1ProposedDaysAfterLaunch + rng.int(0, 6);
        const approved = !rng.pct(synth.agents.rejectSharePct);
        plans.push({ staff: s, coach, createdDay, decision: { day: createdDay + 2, approved, by: lead.row.name } });
        if (approved) s.coaching = { since: createdDay + 2, coach: coach.row.name, readinessBefore: s.row.readiness };
      } else {
        plans.push({ staff: s, coach, createdDay: ASOF - rng.int(1, synth.agents.pendingWindowDays) });
      }
    }
  }
  return plans;
}

export function buildProposals(input: {
  doors: DoorX[];
  staff: StaffX[];
  book: ClientBook;
  orders: OrderX[];
  people: Map<string, TalentPerson>;
  coaching: CoachingPlan[];
}): { proposals: ProposalRow[]; audits: AuditRow[] } {
  const { doors, staff, book, orders, people, coaching } = input;
  const cfg = synth.agents;
  const rng = stream('proposals');
  const drafts: Draft[] = [];
  const vp = portal.personas[0].name;
  const pendingDay = () => ASOF - rng.int(1, cfg.pendingWindowDays);
  const personRef = (s: StaffX) => ({ id: s.row.id, name: s.row.name, role: s.newRole, stage: s.stage });
  const doorRef = (d: DoorX) => ({
    id: d.row.id,
    name: d.row.name,
    city: d.row.city,
    state: d.row.state,
    status: d.row.status,
    exitDate: d.row.exitDate ? isoOf(d.exit) : null,
  });
  const clientName = (c: ClientX) => `${c.row.firstName} ${c.row.lastName}`;
  const expectedUsd = (cs: ClientX[]) => Math.round(sum(cs.map((c) => c.row.propensity / 100)) * world.avgRetailPriceUsd);
  const decide = (day: number, by: string): Decision => ({ day, approved: !rng.pct(cfg.rejectSharePct), by });

  for (const region of world.regions) {
    const phase = phaseOf(region.id, staff);
    if (phase === 'open') continue;
    const pending = phase === 'noticed';
    const lead = leadOf(staff, region.id);
    const { notice, exit, gate } = waveOfRegion(region.id);
    const regionDoors = doors.filter((d) => d.row.regionId === region.id);
    const exiting = regionDoors.filter((d) => d.row.format !== 'group_owned');
    const team = staff.filter((s) => s.row.regionId === region.id);

    // ---- outreach: introduce an advisor to a door's owners before it exits ----
    const groups = new Map<string, { door: DoorX; advisor: StaffX; owners: ClientX[] }>();
    for (const c of book.clients) {
      if (!c.door || !c.advisor || c.row.regionId !== region.id || c.door.row.format === 'group_owned') continue;
      if (c.row.consent === 'opted_out') continue;
      if (pending ? c.funnel !== 'assigned' : c.funnel === 'assigned') continue;
      const k = `${c.door.row.id}|${c.advisor.row.id}`;
      const g = groups.get(k) ?? { door: c.door, advisor: c.advisor, owners: [] };
      g.owners.push(c);
      groups.set(k, g);
    }
    [...groups.values()]
      .filter((g) => g.owners.length >= cfg.outreach.minOwners)
      .sort((a, b) => b.owners.length - a.owners.length || a.door.row.id.localeCompare(b.door.row.id))
      .slice(0, pending ? cfg.outreach.pendingPerRegion : cfg.outreach.decidedPerRegion)
      .forEach((g, i) => {
        const exitIso = isoOf(g.door.exit);
        const shown = [...g.owners].sort((a, b) => b.row.propensity - a.row.propensity).slice(0, cfg.outreach.maxOwnersInPayload);
        const createdDay = pending ? pendingDay() : notice + 14 + i * 3;
        drafts.push({
          agent: 'outreach',
          title: `Introduce ${g.advisor.row.name} to ${g.owners.length} owners from ${g.door.row.name} before ${formatDate(exitIso)}`,
          summary: `${g.owners.length} owners from ${g.door.row.name}, ${g.door.row.city} are assigned to ${g.advisor.row.name} and have not been contacted. A first message is drafted for each.`,
          rationale: `The door exits on ${formatDate(exitIso)}. Owners who hear from a named advisor before the exit are the ones the brand keeps.`,
          payload: {
            door: doorRef(g.door),
            advisor: personRef(g.advisor),
            ownersTotal: g.owners.length,
            owners: shown.map((c) => ({
              clientId: c.row.id,
              name: clientName(c),
              watch: productByRef(c.lastRef).name,
              lastPurchase: isoOf(c.lastPurchaseDay),
              propensity: c.row.propensity,
              consent: c.row.consent,
              channel: c.row.channelPref,
              draft: introDraft({ firstName: c.row.firstName, advisorName: g.advisor.row.name, watchName: productByRef(c.lastRef).name, doorName: g.door.row.name, exitIso }),
            })),
          },
          regionId: region.id,
          staffId: g.advisor.row.id,
          doorId: g.door.row.id,
          impactUsd: expectedUsd(g.owners),
          confidence: g.owners.length >= cfg.outreach.minOwners * 2 ? 'high' : 'medium',
          createdDay,
          decision: pending ? undefined : decide(createdDay + 2, lead.row.name),
        });
      });

    // ---- attribution: credit a disputed order, with the evidence timeline ----
    orders
      .filter((o) => o.row.regionId === region.id && o.dispute && o.staff && strongEvidence(o) && (pending ? !o.dispute.resolved : !!o.dispute.resolved))
      .sort((a, b) => b.row.netUsd - a.row.netUsd || b.day - a.day || a.row.id.localeCompare(b.row.id))
      .slice(0, pending ? cfg.attribution.maxPendingPerRegion : cfg.attribution.maxDecidedPerRegion)
      .forEach((o) => {
        const d = o.dispute!;
        const s = o.staff!;
        const product = productByRef(o.row.productRef);
        const createdDay = Math.min(ASOF - 1, o.day + 1);
        drafts.push({
          agent: 'attribution',
          title: `Online order ${o.row.id}, ${product.name.split(',')[0]}, ${d.gapDays} ${d.gapDays === 1 ? 'day' : 'days'} after ${s.row.name.split(' ')[0]}'s video consult; no link used`,
          summary: `Credit order ${o.row.id} to ${s.row.name}: the client checked out online ${d.gapDays} ${d.gapDays === 1 ? 'day' : 'days'} after a video consult on the same watch, without the personal link.`,
          rationale: `The consult falls inside the ${world.attributionWindowDays}-day attribution window (ASM-13) and was about the watch that was bought.`,
          payload: {
            order: { id: o.row.id, placedAt: isoOf(o.day), product: product.name, netUsd: o.row.netUsd, channel: o.row.channel },
            client: { id: o.client.row.id, name: clientName(o.client) },
            advisor: personRef(s),
            gapDays: d.gapDays,
            windowDays: world.attributionWindowDays,
            personalLinkUsed: false,
            timeline: [
              { date: isoOf(d.consultDay), event: `Video consult with ${s.row.name} on the ${productByRef(d.discussedRef).name}` },
              { date: isoOf(o.day), event: `Online order ${o.row.id} for the ${product.name}, no personal link` },
            ],
          },
          regionId: region.id,
          staffId: s.row.id,
          clientId: o.client.row.id,
          impactUsd: o.row.netUsd,
          confidence: d.gapDays <= cfg.attribution.proposeWithinDays / 2 ? 'high' : 'medium',
          createdDay,
          decision: d.resolved ? { day: Math.min(ASOF - 1, createdDay + 2), approved: d.resolved === 'approved', by: lead.row.name } : undefined,
        });
      });

    // ---- allocation: serve waitlisted clients from repatriated stock ----
    const waitGroups = new Map<string, ClientX[]>();
    for (const c of book.clients) {
      if (c.row.regionId !== region.id || !c.row.waitlistRef || c.row.consent === 'opted_out') continue;
      const k = `${c.row.state}|${c.row.waitlistRef}`;
      waitGroups.set(k, [...(waitGroups.get(k) ?? []), c]);
    }
    const boughtBack = sum(doors.map((d) => d.row.buybackUnits));
    const mixTotal = sum(world.products.map((p) => p.mix));
    const repatriatedLeft = (ref: string) =>
      Math.round((boughtBack * productByRef(ref).mix) / mixTotal) -
      orders.filter((o) => o.row.productRef === ref && o.row.fulfilledFrom === 'repatriated_stock').length;
    [...waitGroups.entries()]
      .map(([k, cs]) => ({ state: k.split('|')[0], ref: k.split('|')[1], cs, left: repatriatedLeft(k.split('|')[1]) }))
      .filter((g) => g.cs.length >= cfg.allocation.minClients && g.left >= g.cs.length)
      .sort((a, b) => b.cs.length - a.cs.length || a.state.localeCompare(b.state) || a.ref.localeCompare(b.ref))
      .slice(0, pending ? cfg.allocation.pendingPerRegion : cfg.allocation.decidedPerRegion)
      .forEach((g) => {
        const product = productByRef(g.ref);
        const createdDay = pending ? pendingDay() : exit + 20;
        drafts.push({
          agent: 'allocation',
          title: `${g.cs.length} ${g.state} waitlist clients for the ${product.name.split(',')[0]} can be served from repatriated stock`,
          summary: `${g.left} units of the ${product.name} bought back from exiting doors are unallocated. ${g.cs.length} waitlisted clients in ${g.state} can be served now.`,
          rationale: 'Stock returned from dealers reaches waiting clients before it is released to general sale.',
          payload: {
            product: { ref: product.ref, name: product.name, priceUsd: product.priceUsd },
            state: g.state,
            repatriatedUnitsAvailable: g.left,
            clients: g.cs.map((c) => ({ clientId: c.row.id, name: clientName(c), city: c.row.city, advisor: c.advisor?.row.name ?? null, propensity: c.row.propensity })),
          },
          regionId: region.id,
          impactUsd: g.cs.length * product.priceUsd,
          confidence: g.left >= g.cs.length * 2 ? 'high' : 'medium',
          createdDay,
          decision: pending ? undefined : decide(createdDay + 3, lead.row.name),
        });
      });

    // ---- stock buyback: stock at doors on notice that will not sell through ----
    const deadline = isoOf(Math.min(exit, QUARTER_END));
    if (pending) {
      exiting
        .map((d) => {
          const weeksLeft = (d.exit - ASOF) / 7;
          const perWeek = sellThroughAt(d, LAST_WEEK);
          return { d, perWeek, units: Math.round(d.row.stockUnits - perWeek * weeksLeft) };
        })
        .filter((x) => x.units >= cfg.stockBuyback.minUnits)
        .sort((a, b) => b.units - a.units || a.d.row.id.localeCompare(b.d.row.id))
        .slice(0, cfg.stockBuyback.pendingPerRegion)
        .forEach(({ d, perWeek, units }) => {
          drafts.push({
            agent: 'stock_buyback',
            title: `Buy back ${units} units from ${d.row.name} at cost before ${formatDate(deadline)}`,
            summary: `${d.row.name}, ${d.row.city} holds ${d.row.stockUnits} units and sells about ${perWeek.toFixed(1)} a week. ${units} would be left at exit.`,
            rationale: 'Stock left at an exiting door is likely to be discounted or diverted. Buying it back at cost protects price (B12).',
            payload: {
              door: doorRef(d),
              stockUnits: d.row.stockUnits,
              stockValueUsd: d.row.stockValue,
              sellThroughPerWeek: Math.round(perWeek * 10) / 10,
              weeksToExit: Math.round(((d.exit - ASOF) / 7) * 10) / 10,
              unitsLeftAtExit: units,
              alreadyBoughtBack: d.row.buybackUnits,
              unitCostUsd: WHOLESALE_UNIT_USD,
            },
            regionId: region.id,
            doorId: d.row.id,
            impactUsd: units * WHOLESALE_UNIT_USD,
            confidence: d.row.buybackUnits === 0 ? 'high' : 'medium',
            createdDay: pendingDay(),
          });
        });
    } else {
      exiting
        .filter((d) => d.row.buybackUnits >= cfg.stockBuyback.minUnits)
        .sort((a, b) => b.row.buybackUnits - a.row.buybackUnits || a.row.id.localeCompare(b.row.id))
        .slice(0, cfg.stockBuyback.decidedPerRegion)
        .forEach((d, i) => {
          const createdDay = notice + 30 + i * 4;
          drafts.push({
            agent: 'stock_buyback',
            title: `Buy back ${d.row.buybackUnits} units from ${d.row.name} at cost before ${formatDate(isoOf(exit))}`,
            summary: `${d.row.name}, ${d.row.city} was projected to hold ${d.row.buybackUnits} units at exit.`,
            rationale: 'Stock left at an exiting door is likely to be discounted or diverted. Buying it back at cost protects price (B12).',
            payload: { door: doorRef(d), unitsBoughtBack: d.row.buybackUnits, unitCostUsd: WHOLESALE_UNIT_USD },
            regionId: region.id,
            doorId: d.row.id,
            impactUsd: d.row.buybackUnits * WHOLESALE_UNIT_USD,
            confidence: 'high',
            createdDay,
            decision: { day: createdDay + 3, approved: true, by: lead.row.name },
          });
        });
    }

    // ---- service coverage: keep a thin-market door as a service intake partner ----
    const thin = exiting.filter((d) => d.thin).sort((a, b) => b.milesToBoutique - a.milesToBoutique || a.row.id.localeCompare(b.row.id));
    const partners = thin.filter((d) => d.row.status === 'service_partner');
    const candidates = pending
      ? thin.slice(0, cfg.serviceCoverage.pendingPerRegion)
      : [...partners, ...thin.filter((d) => d.row.status !== 'service_partner').slice(0, partners.length ? cfg.serviceCoverage.rejectedWave1 : 0)];
    candidates.forEach((d, i) => {
      const owners = book.clients.filter((c) => c.door === d);
      const createdDay = pending ? pendingDay() : notice + 21 + i * 2;
      drafts.push({
        agent: 'service_coverage',
        title: `Retain ${d.row.name}, ${d.row.city} ${d.row.state}: nearest boutique ${d.milesToBoutique} miles`,
        summary: `${owners.length} known owners bought at ${d.row.name}. The nearest boutique is ${d.nearestBoutique}, ${d.milesToBoutique} miles away.`,
        rationale: 'Keeping the door as a service intake partner means these owners are not stranded when sales end (ASM-18).',
        payload: {
          door: doorRef(d),
          nearestBoutique: d.nearestBoutique,
          milesToBoutique: d.milesToBoutique,
          ownersKnown: owners.length,
          serviceDueNext12Months: owners.filter((c) => c.serviceDueDay - ASOF <= 365).length,
          trainedStaff: d.row.trainedStaff,
        },
        regionId: region.id,
        doorId: d.row.id,
        impactUsd: null,
        confidence: d.milesToBoutique >= synth.doors.thinMarket.minMilesToBoutique * 1.5 ? 'high' : 'medium',
        createdDay,
        decision: pending ? undefined : { day: createdDay + 4, approved: d.row.status === 'service_partner', by: lead.row.name },
      });
    });

    // ---- wave gate: go or delay, from readiness and client coverage ----
    const gateWeek = pending ? WEEKS.length - 1 : weekIndexOf(gate);
    const readinessOf = (people: StaffX[]) => sum(people.map((s) => s.readinessWeekly[gateWeek])) / (people.length || 1);
    const coverageOf = (ds: DoorX[]) => {
      const owners = book.clients.filter((c) => c.door && ds.includes(c.door));
      return owners.length ? (owners.filter((c) => c.advisor).length / owners.length) * 100 : 100;
    };
    const passes = (people: StaffX[], ds: DoorX[]) =>
      readinessOf(people) >= world.readinessGatePct && coverageOf(ds) >= world.clientCoverageGatePct;
    const markets = synth.regions[region.id].markets.map((m) => ({
      market: m,
      readinessPct: Math.round(readinessOf(team.filter((s) => s.market === m)) * 10) / 10,
      coveragePct: Math.round(coverageOf(exiting.filter((d) => d.market === m)) * 10) / 10,
    }));
    const readiness = Math.round(readinessOf(team) * 10) / 10;
    const coverage = Math.round(coverageOf(exiting) * 10) / 10;
    const exitIso = isoOf(exit);
    const atRisk = (ds: DoorX[]) =>
      expectedUsd(book.clients.filter((c) => c.door && ds.includes(c.door) && (c.funnel === 'unassigned' || c.funnel === 'assigned')));
    let title: string;
    let summary: string;
    let recommendation: string;
    let impact: number | null = null;
    let confidence = 'high';
    if (passes(team, exiting)) {
      recommendation = 'go';
      title = `Go: ${region.name} exits on schedule on ${formatDate(exitIso)}`;
      summary = `Readiness ${readiness}% and client coverage ${coverage}% are both at or above the gate.`;
    } else {
      const delay = cfg.waveGate.delayWeeks;
      const split = markets
        .filter((m) => passes(team.filter((s) => s.market !== m.market), exiting.filter((d) => d.market !== m.market)))
        .sort((a, b) => a.coveragePct - b.coveragePct)[0];
      confidence = 'medium';
      if (split) {
        recommendation = 'delay_submarket';
        title = `Delay ${split.market} submarket ${numberWord(delay)} weeks; rest of ${region.name} exits on schedule`;
        summary = `${region.name} is at readiness ${readiness}% and coverage ${coverage}%, under the gate. Without ${split.market} (readiness ${split.readinessPct}%, coverage ${split.coveragePct}%) the rest passes.`;
        impact = atRisk(exiting.filter((d) => d.market === split.market));
      } else {
        recommendation = 'delay_region';
        title = `Delay ${region.name} ${numberWord(delay)} weeks: readiness ${readiness}%, coverage ${coverage}%`;
        summary = `${region.name} is under the gate and no single submarket explains the gap.`;
        impact = atRisk(exiting);
      }
    }
    drafts.push({
      agent: 'wave_gate',
      title,
      summary,
      rationale: `Gate review on ${formatDate(isoOf(gate))}: readiness at or above ${world.readinessGatePct}% (ASM-11) and client coverage at or above ${world.clientCoverageGatePct}% (ASM-12).`,
      payload: {
        recommendation,
        gateDate: isoOf(gate),
        exitDate: exitIso,
        readinessPct: readiness,
        readinessGatePct: world.readinessGatePct,
        coveragePct: coverage,
        coverageGatePct: world.clientCoverageGatePct,
        measuredAt: pending ? world.asOf : isoOf(gate),
        markets,
      },
      regionId: region.id,
      impactUsd: impact,
      confidence,
      createdDay: pending ? ASOF - 1 : gate - 4,
      decision: pending ? undefined : { day: gate, approved: true, by: vp },
    });
  }

  // ---- coaching: pair a resisting advisor with someone further along ----
  for (const plan of coaching) {
    const { staff: s, coach } = plan;
    const weeks = synth.agents.coaching.weeks;
    const credit = synth.agents.coaching.sharedCreditPct;
    drafts.push({
      agent: 'coaching',
      title: `Pair ${s.row.name} with ${coach.row.name} for ${numberWord(weeks)} weeks; ${credit}% shared credit`,
      summary: `${s.row.name} is at the ${s.stage} stage with tool adoption at ${s.row.adoptionPct}%. ${coach.row.name} is at ${coach.stage} in the same region.`,
      rationale: `Shared credit gives ${coach.row.name} a reason to invest the time, and ${s.row.name} sees the new model work on real clients.`,
      payload: {
        person: { ...personRef(s), tenureYears: s.row.tenureYears, adoptionPct: s.row.adoptionPct, academyPct: s.row.academyPct, attritionRisk: s.row.attritionRisk },
        coach: { ...personRef(coach), adoptionPct: coach.row.adoptionPct },
        weeks,
        sharedCreditPct: credit,
      },
      regionId: s.row.regionId,
      staffId: s.row.id,
      impactUsd: null,
      confidence: 'medium',
      createdDay: plan.createdDay,
      decision: plan.decision,
    });
  }

  // ---- talent review: raised only when config/talent.json → roleFitReview.raiseWhen holds ----
  for (const s of staff) {
    const person = people.get(s.row.id)!;
    const history = reviewHistory(person);
    const fit = roleFit(person, history, s.coaching ? isoOf(s.coaching.since) : null);
    if (!fit.raise) continue;
    const [a, b] = fit.offTrackReviews.slice(-2);
    drafts.push({
      agent: 'talent_review',
      title: `Role-fit review for ${s.row.name}: off track at the ${month(a)} and ${month(b)} reviews, academy ${s.row.academyPct}%, coaching since ${month(fit.coachingSince!)}; any change waits for the pay bridge to end`,
      summary: `${s.row.name} meets the conditions for a role-fit review. The outcome is chosen by ${talent.roleFitReview.decidedBy}; none is pre-selected.`,
      rationale: talent.roleFitReview.raiseWhen,
      payload: {
        person: { ...personRef(s), tenureYears: s.row.tenureYears, academyPct: s.row.academyPct },
        reviews: history.map((h) => ({
          reviewDate: h.reviewDate,
          status: h.inTransition ? h.status : 'not_yet_in_transition',
          cell: h.inTransition ? h.cell : null,
          performance: h.performance,
          momentum: h.momentum,
        })),
        coachingSince: fit.coachingSince,
        coachingWeeks: fit.coachingWeeks,
        coach: s.coaching?.coach ?? null,
        payBridgeEnd: fit.payBridgeEnd,
        payBridgeRule: talent.roleFitReview.payBridgeRule,
        outcomes: talent.roleFitReview.outcomes,
        selectedOutcome: null,
        decidedBy: talent.roleFitReview.decidedBy,
      },
      regionId: s.row.regionId,
      staffId: s.row.id,
      impactUsd: null,
      confidence: 'high',
      createdDay: ASOF - 2,
    });
  }

  drafts.sort((x, y) => x.createdDay - y.createdDay);
  const proposals: ProposalRow[] = [];
  const audits: AuditRow[] = [];
  drafts.forEach(({ createdDay, decision, ...d }, i) => {
    const id = `AP-${pad(i + 1, 4)}`;
    const row: ProposalRow = { ...d, id, createdAt: at(createdDay, 6 * 60), status: 'pending' };
    if (decision) {
      const decidedAt = at(decision.day, 10 * 60 + rng.int(0, 360));
      row.status = decision.approved ? 'approved' : 'rejected';
      row.decidedBy = decision.by;
      row.decidedAt = decidedAt;
      if (!decision.approved) {
        row.reason = rng.pick(portal.rejectReasons);
        row.note = rng.pick(REJECT_NOTES[row.reason] ?? REJECT_NOTES.other);
      }
      // A decision that covered several items is one audit line: the decision is the parent and
      // each item a child with the same batchId, the same shape lib/data/proposals.ts writes.
      const payload = d.payload as { door?: { name?: string; city?: string }; advisor?: { name?: string }; owners?: Array<{ clientId: string; name: string }>; clients?: Array<{ clientId: string; name: string }> };
      const batchId = `AB-${id}`;
      const child = (n: number, action: string, clientId: string, clientName: string, detail: Record<string, string | boolean | null>): AuditRow => ({
        id: `${batchId}-${pad(n + 1, 3)}`,
        batchId,
        at: decidedAt,
        actor: decision.by,
        action,
        entity: 'Client',
        entityId: clientId,
        detail: { seeded: true, agent: d.agent, proposalId: id, clientId, clientName, ...detail },
      });
      const items: AuditRow[] =
        d.agent === 'outreach'
          ? (payload.owners ?? []).map((o, n) =>
              child(n, decision.approved ? 'outreach_draft_logged' : 'outreach_draft_rejected', o.clientId, o.name, { advisorName: payload.advisor?.name ?? null, reason: row.reason ?? null, sent: false }),
            )
          : d.agent === 'allocation' && decision.approved
            ? (payload.clients ?? []).map((c, n) => child(n, 'allocation_client_updated', c.clientId, c.name, { summary: 'Next best action set' }))
            : [];
      audits.push({
        ...(items.length ? { id: batchId, batchId } : {}),
        at: decidedAt,
        actor: decision.by,
        action: decision.approved ? 'proposal_approved' : 'proposal_rejected',
        entity: 'AgentProposal',
        entityId: id,
        detail: {
          seeded: true,
          agent: d.agent,
          title: d.title,
          scope: payload.door?.name ? `${payload.door.name}, ${payload.door.city ?? ''}` : null,
          items: items.length,
          reason: row.reason ?? null,
          note: row.note ?? null,
          ...(d.agent === 'outreach' && decision.approved ? { draftsLogged: items.length } : {}),
        },
      });
      audits.push(...items);
    }
    proposals.push(row);
  });
  return { proposals, audits };
}
