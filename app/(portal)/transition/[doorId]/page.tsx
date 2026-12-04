import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProposalTable } from '@/components/blocks/ProposalTable';
import { LineChart } from '@/components/charts/LineChart';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Cite } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { KeyValues } from '@/components/ui/KeyValues';
import { Meter } from '@/components/ui/Meter';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatTile } from '@/components/ui/StatTile';
import { railItem, waveByNumber, world } from '@/lib/config';
import { getDoor } from '@/lib/data/doors';
import { asOf, daysFromAsOf, formatDate, isoDate } from '@/lib/dates';
import { WHOLESALE_UNIT_USD } from '@/lib/economics';
import { count, pct, usd, usdBare } from '@/lib/format';
import { CLIENT_STATUSES, agent, clientStatus, consent, doorFormat, doorStatus, proposalStatus, role, segment, stage } from '@/lib/labels';

const parent = railItem('/transition');
type Params = Promise<{ doorId: string }>;
type Market = { market: string; readinessPct: number; coveragePct: number };

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { doorId } = await params;
  return { title: `${doorId} · ${parent.label}` };
}

const link = 'text-ink underline decoration-line-strong underline-offset-2';

export default async function DoorPage({ params }: { params: Params }) {
  const { doorId } = await params;
  const detail = await getDoor(doorId.toUpperCase());
  if (!detail) notFound();
  const { door, accountExec, owners, ownersByStatus, advisors, proposals, recentVisits, weekly, market, regionSummary, gate, gateProposal } = detail;
  const wave = waveByNumber(door.wave);
  const st = doorStatus(door.status);
  const group = door.format === 'group_owned';
  const weeks = weekly.map((w) => isoDate(w.weekStart));
  const last = weeks.at(-1) ?? world.asOf;
  const markers = [
    { date: world.announcement, label: 'Announcement' },
    ...(door.noticeDate ? [{ date: isoDate(door.noticeDate), label: 'Notice' }] : []),
    ...(door.exitDate ? [{ date: isoDate(door.exitDate), label: 'Exit' }] : []),
  ].filter((m) => m.date <= last);
  const share = (n: number) => (door.clientsKnown ? pct((n / door.clientsKnown) * 100) : '—');
  const payload = gateProposal?.payload as { markets?: Market[] } | null | undefined;
  const marketRow = payload?.markets?.find((m) => m.market === market) ?? null;

  return (
    <>
      <PageHeader
        title={door.name}
        state={
          <>
            <span className="font-mono">{door.id}</span>
            {` · ${door.city}, ${door.state} · ${door.region.name} · ${wave?.name ?? `Wave ${door.wave}`} · As of ${formatDate(asOf())}`}
          </>
        }
        actions={<ButtonLink href={`${parent.href}?region=${door.regionId}#doors`}>{`All ${door.region.name} doors`}</ButtonLink>}
      />
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-md border border-line bg-surface px-3 py-2.5 shadow-sm">
            <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">Status</p>
            <p className="mt-1.5">
              <Badge tone={st.tone}>{st.label}</Badge>
            </p>
            <p className="mt-1.5 text-sm text-ink-2">
              {group
                ? 'Decided separately from the waves'
                : door.exitDate
                  ? `${daysFromAsOf(door.exitDate) > 0 ? 'Exits' : 'Exited'} ${formatDate(door.exitDate)} · notice ${door.noticeDate ? formatDate(door.noticeDate) : '—'}`
                  : `Notice planned ${wave ? formatDate(wave.noticeDate) : '—'}`}
            </p>
          </div>
          <StatTile label="Sell-in, last full year" value={usd(door.annualSellIn)} sub={`${doorFormat(door.format).label} · partner since ${door.partnerSince}`} />
          <StatTile label="Stock at the door" value={`${count(door.stockUnits)} units`} sub={`${usd(door.stockValue)} at wholesale value`} />
          <StatTile label="Clients known" value={count(door.clientsKnown)} sub={`${count(door.clientsMigrated)} migrated (${share(door.clientsMigrated)}) · ${count(door.clientsConsented)} consented`} />
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card title="Sell-in history">
            <LineChart
              label={`${door.name}: wholesale sell-in by week`}
              weeks={weeks}
              series={[{ id: 'sellIn', label: 'Wholesale sell-in', tone: 'legacy', values: weekly.map((w) => w.sellInUsd) }]}
              format="usd"
              unit="USD per week, at wholesale value"
              markers={markers}
              height={220}
            />
          </Card>
          <Card title="Stock and buyback" aside={<Cite id="ASM-04" />}>
            <LineChart
              label={`${door.name}: units in stock by week`}
              weeks={weeks}
              series={[{ id: 'stock', label: 'Stock', tone: 'legacy', values: weekly.map((w) => w.stockUnits) }]}
              format="count"
              unit="Units on the shelves"
              markers={markers}
              height={150}
            />
            <div className="mt-3 border-t border-line pt-3">
              <KeyValues
                items={[
                  { label: 'Stock now', value: `${count(door.stockUnits)} units` },
                  { label: 'Stock value at wholesale', value: usd(door.stockValue) },
                  { label: 'Bought back', value: `${count(door.buybackUnits)} units` },
                  { label: 'Buyback value at cost', value: usd(door.buybackUnits * WHOLESALE_UNIT_USD) },
                  { label: 'Cost per unit', value: usd(WHOLESALE_UNIT_USD) },
                  { label: 'Days sales outstanding', value: `${count(door.dsoDays)} days` },
                ]}
              />
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Card title="Legacy profile">
            <KeyValues
              items={[
                { label: 'Format', value: doorFormat(door.format).label },
                { label: 'Partner since', value: door.partnerSince },
                { label: 'Submarket', value: market ?? '—' },
                { label: 'Display audit score', value: `${count(door.displayScore)} of 100` },
                { label: 'Dealer staff trained', value: count(door.trainedStaff) },
                { label: 'Watch ID activations, 12 months', value: count(door.watchIdActivations) },
              ]}
            />
            {group ? (
              <p className="mt-3 flex items-center gap-1.5 border-t border-line pt-2 text-sm text-ink-2">
                <Cite id="FCT-05" />
                <Cite id="ASM-17" />
                Group-owned multi-brand
              </p>
            ) : null}
          </Card>

          <Card title="Staff who covered it" className="xl:col-span-2" flush>
            <DataTable
              caption="Staff who covered this door"
              empty="No staff are recorded for this door."
              columns={[
                { key: 'person', header: 'Person' },
                { key: 'link', header: 'Link to the door' },
                { key: 'role', header: 'Was → now' },
                { key: 'stage', header: 'Stage' },
                { key: 'owners', header: 'Owners from this door', align: 'right' },
              ]}
              rows={[
                ...(accountExec ? [{ s: accountExec, tie: 'Account executive for the door', owners: advisors.find((a) => a.staff.id === accountExec.id)?.owners ?? 0 }] : []),
                ...advisors.filter((a) => a.staff.id !== accountExec?.id).map((a) => ({ s: a.staff, tie: 'Advisor to its owners', owners: a.owners })),
              ].map(({ s, tie, owners: n }) => ({
                id: s.id,
                cells: {
                  person: (
                    <span className="whitespace-nowrap">
                      <Link href={`/team/${s.id}`} className={`font-medium whitespace-nowrap ${link}`}>
                        {s.name}
                      </Link>{' '}
                      <span className="font-mono text-xs text-ink-3">{s.id}</span>
                    </span>
                  ),
                  link: tie,
                  role: <span className="whitespace-nowrap">{`${role(s.legacyRole).label} → ${role(s.newRole).label}`}</span>,
                  stage: <Badge tone={stage(s.stage).tone}>{stage(s.stage).label}</Badge>,
                  owners: count(n),
                },
              }))}
            />
            {recentVisits.length ? (
              <div className="border-t border-line">
                <p className="px-3 pt-2 text-xs font-semibold text-ink-2">Recent door visits</p>
                <DataTable
                  caption="Recent door visits"
                  columns={[
                    { key: 'date', header: 'Date' },
                    { key: 'who', header: 'Who' },
                    { key: 'note', header: 'Note' },
                  ]}
                  rows={recentVisits.slice(0, 6).map((v) => ({
                    id: v.id,
                    cells: { date: <span className="whitespace-nowrap">{formatDate(v.at)}</span>, who: <span className="whitespace-nowrap">{v.staff.name}</span>, note: v.note },
                  }))}
                />
              </div>
            ) : null}
          </Card>
        </div>

        <Card
          title="Gate decision"
          aside={
            <span className="flex gap-1.5">
              {group ? <Cite id="ASM-17" /> : <Cite id="ASM-10" />}
              <Cite id="ASM-11" />
              <Cite id="ASM-12" />
            </span>
          }
        >
          {group ? (
            <p className="mb-3 text-sm text-ink-2">
              <Badge>{st.label}</Badge> This door does not exit with {wave?.name ?? 'its wave'}: group-owned doors are a separate decision.
            </p>
          ) : null}
          {regionSummary && gate && wave ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <p className="text-xs text-ink-3">{`${door.region.name} · ${wave.name}`}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-2">
                  <Badge tone={gate.tone}>{gate.label}</Badge>
                  {`Gate review ${formatDate(wave.gateDate)}`}
                </p>
                <div className="mt-2 space-y-2">
                  <div>
                    <p className="text-xs text-ink-3">Readiness, field staff average</p>
                    <Meter label="Region readiness" value={regionSummary.readinessPct} gate={world.readinessGatePct} text={`${pct(regionSummary.readinessPct, 1)} · gate ${pct(world.readinessGatePct)}`} />
                  </div>
                  <div>
                    <p className="text-xs text-ink-3">Client coverage</p>
                    <Meter label="Region client coverage" value={regionSummary.coveragePct} gate={world.clientCoverageGatePct} text={`${pct(regionSummary.coveragePct, 1)} · gate ${pct(world.clientCoverageGatePct)}`} />
                  </div>
                </div>
              </div>
              <div>
                <p className="text-xs text-ink-3">{market ? `${market} submarket, as measured for the gate` : 'Submarket'}</p>
                {marketRow ? (
                  <div className="mt-2 space-y-2">
                    <div>
                      <p className="text-xs text-ink-3">Readiness</p>
                      <Meter label="Submarket readiness" value={marketRow.readinessPct} gate={world.readinessGatePct} text={`${pct(marketRow.readinessPct, 1)} · gate ${pct(world.readinessGatePct)}`} />
                    </div>
                    <div>
                      <p className="text-xs text-ink-3">Client coverage</p>
                      <Meter label="Submarket client coverage" value={marketRow.coveragePct} gate={world.clientCoverageGatePct} text={`${pct(marketRow.coveragePct, 1)} · gate ${pct(world.clientCoverageGatePct)}`} />
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-ink-3">Not measured until the wave is reviewed.</p>
                )}
              </div>
              <div>
                <p className="text-xs text-ink-3">{agent('wave_gate').label}</p>
                {gateProposal ? (
                  <>
                    <p className="mt-1 text-sm font-semibold text-ink">
                      <span className="font-mono text-xs font-normal text-ink-3">{gateProposal.id}</span> {gateProposal.title}
                    </p>
                    <p className="mt-0.5 text-sm text-ink-2">{gateProposal.summary}</p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-ink-2">
                      <Badge tone={proposalStatus(gateProposal.status).tone}>{proposalStatus(gateProposal.status).label}</Badge>
                      {gateProposal.decidedBy && gateProposal.decidedAt
                        ? `${gateProposal.decidedBy}, ${formatDate(gateProposal.decidedAt)}`
                        : `Decided by a person at the gate review on ${formatDate(wave.gateDate)}`}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-ink-3">{`No proposal yet: the gate review is on ${formatDate(wave.gateDate)}.`}</p>
                )}
              </div>
            </div>
          ) : null}
        </Card>

        <Card title="Client migration" aside={`${count(door.clientsMigrated)} of ${count(door.clientsKnown)} with a named advisor`} flush>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 border-b border-line px-3 py-2.5">
            {CLIENT_STATUSES.map((s) => (
              <li key={s} className="flex items-center gap-1.5 text-sm text-ink tabular-nums">
                <Badge tone={clientStatus(s).tone}>{clientStatus(s).label}</Badge>
                {count(ownersByStatus[s] ?? 0)}
              </li>
            ))}
          </ul>
          <DataTable
            caption="Owners who bought at this door"
            empty="No known owners bought at this door."
            initialSort={{ key: 'propensity', dir: 'desc' }}
            columns={[
              { key: 'id', header: 'ID', mono: true },
              { key: 'owner', header: 'Owner', sortable: true },
              { key: 'segment', header: 'Segment' },
              { key: 'status', header: 'Migration status', sortable: true },
              { key: 'advisor', header: 'Advisor', sortable: true },
              { key: 'consent', header: 'Consent' },
              { key: 'watches', header: 'Watches', align: 'right', sortable: true },
              { key: 'ltv', header: 'Lifetime value (USD)', align: 'right', sortable: true },
              { key: 'contact', header: 'Last contact', sortable: true },
              { key: 'propensity', header: 'Propensity', align: 'right', sortable: true },
            ]}
            rows={owners.map((c) => ({
              id: c.id,
              cells: {
                id: c.id,
                owner: <span className="font-medium whitespace-nowrap">{`${c.firstName} ${c.lastName}`}</span>,
                segment: <span className="whitespace-nowrap">{segment(c.segment).label}</span>,
                status: <Badge tone={clientStatus(c.status).tone}>{clientStatus(c.status).label}</Badge>,
                advisor: <span className="whitespace-nowrap">{c.advisor?.name ?? '—'}</span>,
                consent: <Badge tone={consent(c.consent).tone}>{consent(c.consent).label}</Badge>,
                watches: count(c.watchesOwned),
                ltv: usdBare(c.lifetimeValue),
                contact: <span className="whitespace-nowrap">{c.lastContact ? formatDate(c.lastContact) : 'Never'}</span>,
                propensity: count(c.propensity),
              },
              sort: {
                owner: `${c.lastName} ${c.firstName}`,
                status: CLIENT_STATUSES.indexOf(c.status),
                advisor: c.advisor?.name ?? null,
                watches: c.watchesOwned,
                ltv: c.lifetimeValue,
                contact: c.lastContact ? c.lastContact.getTime() : null,
                propensity: c.propensity,
              },
            }))}
          />
        </Card>

        <Card title="Proposals about this door" aside={`${count(proposals.length)}`} flush>
          <ProposalTable caption="Agent proposals about this door" proposals={proposals} showRegion={false} empty="No agent has raised a proposal about this door." />
        </Card>
      </div>
    </>
  );
}
