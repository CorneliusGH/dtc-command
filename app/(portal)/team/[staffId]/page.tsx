import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProposalTable } from '@/components/blocks/ProposalTable';
import { momentumText } from '@/components/blocks/TrackStatus';
import { LineChart } from '@/components/charts/LineChart';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Cite, citeOf } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { KeyValues } from '@/components/ui/KeyValues';
import { Meter } from '@/components/ui/Meter';
import { PageHeader } from '@/components/ui/PageHeader';
import { StageTrack } from '@/components/ui/StageTrack';
import { StatTile } from '@/components/ui/StatTile';
import { railItem, talent, waveByNumber, world } from '@/lib/config';
import { getPerson } from '@/lib/data/team';
import { asOf, daysBetween, formatDate, isoDate } from '@/lib/dates';
import { count, pct, usd, usdBare } from '@/lib/format';
import { CLIENT_STATUSES, activityOutcome, activityType, agent, clientStatus, moduleState, payBridgeState, proposalStatus, reviewStatus, risk, role, trackStatus } from '@/lib/labels';

const parent = railItem('/team');
const bridge = railItem('/kpi-bridge');
const LEAD = 'regional_dtc_lead';
const ACTIVITY_ROWS = 20;
type Params = Promise<{ staffId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { staffId } = await params;
  return { title: `${staffId} · ${parent.label}` };
}

const link = 'text-ink underline decoration-line-strong underline-offset-2';
const dash = (v: number | null, f: (n: number) => string) => (v === null ? '—' : f(v));

export default async function PersonPage({ params }: { params: Params }) {
  const { staffId } = await params;
  const person = await getPerson(staffId.toUpperCase());
  if (!person) notFound();
  const { staff, member, weekly, bookByStatus, recentActivity, formerDoors, coach, modules, planSteps, pending } = person;
  const lead = staff.newRole === LEAD;
  const now = member.talent.current;
  const wave = waveByNumber(staff.region.wave);
  const weeks = weekly.map((w) => isoDate(w.weekStart));
  const last = weeks.at(-1) ?? world.asOf;
  const coaching = member.coaching;
  const markers = [
    { date: world.announcement, label: 'Announcement' },
    { date: world.dtcLaunch, label: 'Direct launch' },
    ...(wave ? [{ date: wave.noticeDate, label: 'Notice' }, { date: wave.exitDate, label: 'Exit' }] : []),
    ...(coaching?.since ? [{ date: isoDate(coaching.since), label: 'Coaching' }] : []),
  ]
    .filter((m) => m.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date));
  // Readiness is scored from the announcement on: the chart starts at the first scored week.
  const scoredFrom = Math.max(0, weekly.findIndex((w) => w.readiness > 0));
  const scored = weekly.slice(scoredFrom);
  const wroteSellIn = weekly.some((w) => w.sellInUsd > 0);
  const pay = member.payBridge;
  const coachingWeeks = coaching?.since ? Math.floor(daysBetween(coaching.since, asOf()) / 7) : null;
  const doneModules = modules.filter((m) => m.state === 'completed').length;
  const bookTotal = Object.values(bookByStatus).reduce((t, b) => t + b.clients, 0);

  return (
    <>
      <PageHeader
        title={staff.name}
        state={
          <>
            <span className="font-mono">{staff.id}</span>
            {` · ${role(staff.legacyRole).label} → ${role(staff.newRole).label} · ${staff.homeCity} · ${staff.region.name} · ${count(staff.tenureYears)} years · As of ${formatDate(asOf())}`}
            <br />
            <span className="text-ink-2">{member.signal}</span>
          </>
        }
        actions={
          <>
            {lead ? null : <ButtonLink href={`${bridge.href}?region=${staff.regionId}&person=${staff.id}`}>Personal bridge</ButtonLink>}
            <ButtonLink href={`${parent.href}?region=${staff.regionId}`}>{`All ${staff.region.name} people`}</ButtonLink>
          </>
        }
      />
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">Stage</p>
              <Badge tone={risk(staff.attritionRisk).tone}>{`Attrition risk: ${risk(staff.attritionRisk).label}`}</Badge>
            </div>
            <div className="mt-3">
              <StageTrack current={staff.stage} />
            </div>
            <p className="mt-2 text-sm text-ink-2">{`Readiness ${count(staff.readiness)} · gate ${count(world.readinessGatePct)}`}</p>
          </div>
          <div className="rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">Track status</p>
              <Cite id="ASM-23" />
            </div>
            {now ? (
              <>
                <p className="mt-1 flex flex-wrap items-center gap-2">
                  {now.cell === trackStatus(now.status).label ? null : <span className="font-display text-xl font-semibold text-ink">{now.cell}</span>}
                  <Badge tone={trackStatus(now.status).tone}>{trackStatus(now.status).label}</Badge>
                </p>
                <p className="mt-1 text-sm text-ink-2">{`${formatDate(now.reviewDate)} review · performance ${now.performance.toFixed(1)} · momentum ${now.momentum.toFixed(1)}`}</p>
                <p className="text-sm text-ink-2">{`Momentum ${momentumText(member.momentumChange)}${member.momentumChange === null ? '' : `, ${member.momentumChange > 0 ? '+' : ''}${member.momentumChange.toFixed(1)} on the last review`}`}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-ink-3">Not yet reviewed.</p>
            )}
          </div>
          <div className="rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm">
            <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">{lead ? 'Team attributed revenue, QTD' : 'Attributed revenue, QTD'}</p>
            <p className="mt-1 font-display text-figure font-semibold text-ink tabular-nums">{usd(member.attributedQtd)}</p>
            <Meter
              className="mt-1"
              label="Attainment against target"
              value={member.attainPct ?? 0}
              gate={100}
              text={`${dash(member.attainPct, (n) => pct(n))} of ${usd(member.targetQtd)} target · ${count(member.attributedOrdersQtd)} orders`}
            />
          </div>
          <StatTile
            label="Pay bridge ends"
            value={formatDate(pay.end)}
            sub={pay.state === 'not_started' ? `Starts at the exit on ${formatDate(pay.start)}` : `${payBridgeState(pay.state).label}${pay.state === 'running' ? `, ${count(pay.daysLeft)} days left` : ''} · from the exit on ${formatDate(pay.start)}`}
            cite={citeOf('ASM-14')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card
            title="Activity: the old job and the new one"
            aside={
              <span className="flex flex-wrap justify-end gap-1.5">
                <Badge tone="legacy">{`Door visits ${member.doorVisitsPerWeek.toFixed(1)} / week`}</Badge>
                <Badge tone="direct">{`Consults ${member.consultsPerWeek.toFixed(1)} / week`}</Badge>
              </span>
            }
          >
            <LineChart
              label={`${staff.name}: door visits and consults held, by week`}
              weeks={weeks}
              series={[
                { id: 'visits', label: 'Door visits', tone: 'legacy', values: weekly.map((w) => w.doorVisits) },
                { id: 'consults', label: 'Consults held', tone: 'direct', values: weekly.map((w) => w.consultsHeld) },
              ]}
              format="count"
              unit={`Per week, ${count(weeks.length)} weeks`}
              markers={markers}
              partial
            />
          </Card>
          {wroteSellIn ? (
            <Card title="Result: sell-in written and attributed revenue" aside={<Cite id="ASM-13" />}>
              <LineChart
                label={`${staff.name}: sell-in written and attributed revenue, by week`}
                weeks={weeks}
                series={[
                  { id: 'sellIn', label: 'Sell-in written', tone: 'legacy', values: weekly.map((w) => w.sellInUsd) },
                  { id: 'attributed', label: 'Attributed', tone: 'direct', values: weekly.map((w) => w.attributedUsd) },
                ]}
                format="usd"
                unit={`USD per week, ${count(weeks.length)} weeks · sell-in at wholesale value, attributed at retail`}
                markers={markers}
                partial
              />
            </Card>
          ) : (
            <Card title="Result: outreach and attributed revenue" aside={<Cite id="ASM-13" />}>
              <LineChart
                label={`${staff.name}: attributed revenue, by week`}
                weeks={weeks}
                series={[{ id: 'attributed', label: 'Attributed', tone: 'direct', values: weekly.map((w) => w.attributedUsd) }]}
                format="usd"
                unit={`Attributed revenue, USD per week, ${count(weeks.length)} weeks`}
                markers={markers}
                partial
              />
            </Card>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card title="Readiness" aside={<Cite id="ASM-11" />}>
            <LineChart
              label={`${staff.name}: readiness score by week`}
              weeks={weeks.slice(scoredFrom)}
              series={[{ id: 'readiness', label: 'Readiness', tone: 'direct', values: scored.map((w) => w.readiness) }]}
              format="count"
              unit={`Readiness score, 0 to 100, ${count(scored.length)} weeks`}
              markers={markers.filter((m) => m.date >= (weeks[scoredFrom] ?? last))}
              rule={{ value: world.readinessGatePct, label: `Gate ${count(world.readinessGatePct)}` }}
              yMax={100}
              height={220}
            />
          </Card>
          <Card title="Monthly reviews" aside={<Cite id="ASM-23" />} flush>
            <DataTable
              caption={`Monthly reviews of ${staff.name}`}
              empty="No review yet."
              columns={[
                { key: 'date', header: 'Review' },
                { key: 'status', header: 'Track status' },
                { key: 'cell', header: 'Position' },
                { key: 'performance', header: 'Performance', align: 'right' },
                { key: 'momentum', header: 'Momentum', align: 'right' },
                { key: 'plan', header: 'Attributed vs plan', align: 'right' },
                { key: 'conversion', header: 'Conversion', align: 'right' },
                { key: 'delta', header: `Readiness, ${count(talent.scoring.readinessDeltaWeeks)} weeks`, align: 'right' },
              ]}
              rows={[...member.talent.history].reverse().map((h) => ({
                id: h.reviewDate,
                cells: {
                  date: <span className="whitespace-nowrap">{formatDate(h.reviewDate)}</span>,
                  status: <Badge tone={reviewStatus(h).tone}>{reviewStatus(h).label}</Badge>,
                  cell: h.inTransition ? <span className="whitespace-nowrap">{h.cell}</span> : '—',
                  performance: h.performance.toFixed(1),
                  momentum: h.momentum.toFixed(1),
                  plan: dash(h.inputs.attributedVsTargetPct, (n) => pct(n)),
                  conversion: dash(h.inputs.consultConversionPct, (n) => pct(n)),
                  delta: `${h.inputs.readinessDelta > 0 ? '+' : ''}${count(h.inputs.readinessDelta)}`,
                },
              }))}
            />
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card title="Coaching plan" aside={agent('coaching').label}>
            {coaching ? (
              <div className="space-y-3">
                <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                  <Badge tone={proposalStatus(coaching.status).tone}>{proposalStatus(coaching.status).label}</Badge>
                  <span>
                    Paired with{' '}
                    {coach ? (
                      <Link href={`/team/${coach.id}`} className={`font-medium ${link}`}>
                        {coach.name}
                      </Link>
                    ) : (
                      coaching.coachName
                    )}
                    {coaching.since && coaching.decidedBy ? ` · approved by ${coaching.decidedBy} on ${formatDate(coaching.since)}` : ' · a person decides this in the agent console'}
                  </span>
                  <span className="font-mono text-xs text-ink-3">{coaching.proposalId}</span>
                </p>
                <KeyValues
                  items={[
                    { label: 'Weeks so far', value: coachingWeeks === null ? '—' : `${count(coachingWeeks)}${coaching.plannedWeeks ? ` · ${count(coaching.plannedWeeks)} planned` : ''}` },
                    { label: 'Sessions logged', value: count(person.coachingSessions) },
                    { label: 'Shared credit', value: coaching.sharedCreditPct === null ? '—' : pct(coaching.sharedCreditPct) },
                    { label: 'Readiness at the start', value: person.readinessAtStart === null ? '—' : count(person.readinessAtStart) },
                    { label: 'Readiness now', value: count(staff.readiness) },
                    { label: 'Tool adoption', value: pct(staff.adoptionPct) },
                  ]}
                />
                {planSteps.length ? (
                  <ol className="divide-y divide-line border-t border-line">
                    {planSteps.map((step, i) => (
                      <li key={step.title} className="flex gap-3 py-2 last:pb-0">
                        <span aria-hidden="true" className="font-display text-xl font-semibold text-ink-3 tabular-nums">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">{step.title}</p>
                          <p className="mt-0.5 text-sm text-ink-2">{step.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : null}
              </div>
            ) : member.coaches.length ? (
              <ul className="space-y-1 text-sm text-ink-2">
                {member.coaches.map((c) => {
                  const coachee = person.team.find((t) => t.name === c.name);
                  return (
                    <li key={c.name}>
                      Coaching{' '}
                      {coachee ? (
                        <Link href={`/team/${coachee.id}`} className={`font-medium ${link}`}>
                          {c.name}
                        </Link>
                      ) : (
                        c.name
                      )}
                      {` since ${formatDate(c.since)}`}
                      {coachee ? ` · their readiness ${count(coachee.readiness)}` : ''}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState>{`No coaching pairing has been proposed for ${staff.name}.`}</EmptyState>
            )}
          </Card>

          <Card
            title="Academy modules"
            aside={
              <span className="flex items-center gap-1.5">
                <span>{`${pct(staff.academyPct)} · ${count(doneModules)} of ${count(modules.length)} complete`}</span>
                <Cite id="ASM-25" />
              </span>
            }
            flush
          >
            <DataTable
              caption={`Academy modules for ${staff.name}`}
              columns={[
                { key: 'id', header: 'ID', mono: true },
                { key: 'module', header: 'Module' },
                { key: 'hours', header: 'Hours', align: 'right' },
                { key: 'state', header: 'Status' },
              ]}
              rows={modules.map((m) => ({
                id: m.module.id,
                cells: {
                  id: m.module.id,
                  module: m.module.name,
                  hours: count(m.module.hours),
                  state: (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Badge tone={moduleState(m.state).tone}>{moduleState(m.state).label}</Badge>
                      {m.state === 'in_progress' ? <span className="text-xs text-ink-3 tabular-nums">{pct(m.pct)}</span> : null}
                    </span>
                  ),
                },
              }))}
            />
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Card title="Book" aside={staff.bookSize ? `${count(staff.bookSize)} clients` : undefined}>
            {bookTotal ? (
              <div className="space-y-3">
                <KeyValues
                  items={[
                    { label: 'Clients', value: count(bookTotal) },
                    { label: 'Never contacted', value: count(member.neverContacted) },
                    { label: 'Contacted', value: dash(member.bookCoveragePct, (n) => pct(n)) },
                  ]}
                />
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">{`Book of ${staff.name} by status`}</caption>
                  <thead>
                    <tr className="border-b border-line-strong text-xs text-ink-2">
                      <th scope="col" className="py-1.5 text-left font-semibold">Status</th>
                      <th scope="col" className="py-1.5 text-right font-semibold">Clients</th>
                      <th scope="col" className="py-1.5 text-right font-semibold">Lifetime value (USD)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CLIENT_STATUSES.filter((s) => bookByStatus[s]).map((s) => (
                      <tr key={s} className="border-b border-line last:border-b-0">
                        <td className="py-1.5">
                          <Badge tone={clientStatus(s).tone}>{clientStatus(s).label}</Badge>
                        </td>
                        <td className="py-1.5 text-right tabular-nums">{count(bookByStatus[s].clients)}</td>
                        <td className="py-1.5 text-right tabular-nums">{usdBare(bookByStatus[s].lifetimeValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-ink-3">{lead ? 'A lead holds no book: the figures above are the team’s.' : 'No clients are assigned in this role.'}</p>
            )}
            {formerDoors.length ? (
              <div className="mt-3 border-t border-line pt-2 text-sm text-ink-2">
                <p className="text-xs text-ink-3">{`Dealer accounts held: ${count(formerDoors.length)} · ${usd(formerDoors.reduce((t, d) => t + d.annualSellIn, 0))} sell-in, last full year`}</p>
                <ul className="mt-1 space-y-0.5">
                  {formerDoors.slice(0, 3).map((d) => (
                    <li key={d.id}>
                      <Link href={`/transition/${d.id}`} className={link}>
                        {d.name}
                      </Link>
                      {`, ${d.city}`}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>

          <Card title="Recent activity" aside={`Latest ${count(Math.min(ACTIVITY_ROWS, recentActivity.length))}`} className="xl:col-span-2" flush>
            <DataTable
              caption={`Recent activity of ${staff.name}`}
              empty="No activity is logged in the last weeks."
              columns={[
                { key: 'date', header: 'Date' },
                { key: 'type', header: 'Type' },
                { key: 'who', header: 'Client' },
                { key: 'outcome', header: 'Outcome' },
                { key: 'note', header: 'Note' },
              ]}
              rows={recentActivity.slice(0, ACTIVITY_ROWS).map((a) => ({
                id: a.id,
                cells: {
                  date: <span className="whitespace-nowrap">{formatDate(a.at)}</span>,
                  type: <span className="whitespace-nowrap">{activityType(a.type).label}</span>,
                  who: a.client ? (
                    <span className="whitespace-nowrap">
                      {`${a.client.firstName} ${a.client.lastName}`} <span className="font-mono text-xs text-ink-3">{a.client.id}</span>
                    </span>
                  ) : a.doorId ? (
                    <Link href={`/transition/${a.doorId}`} className={`font-mono text-xs ${link}`}>
                      {a.doorId}
                    </Link>
                  ) : (
                    '—'
                  ),
                  outcome: <Badge tone={activityOutcome(a.outcome).tone}>{activityOutcome(a.outcome).label}</Badge>,
                  note: <span className="block min-w-48 text-ink-2">{a.note}</span>,
                },
              }))}
            />
          </Card>
        </div>

        <Card title={`Pending proposals about ${staff.name}`} aside={`${count(pending.length)} awaiting a decision`} flush>
          <ProposalTable caption={`Pending proposals about ${staff.name}`} proposals={pending} showRegion={false} empty="No proposal about this person is waiting." />
        </Card>
      </div>
    </>
  );
}
