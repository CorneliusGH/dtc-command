import Link from 'next/link';
import { ProposalTable } from '@/components/blocks/ProposalTable';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Cite } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Meter } from '@/components/ui/Meter';
import { world } from '@/lib/config';
import { getMorningBrief } from '@/lib/data/home';
import { listProposals } from '@/lib/data/proposals';
import { listStaff } from '@/lib/data/staff';
import { getWavePlan } from '@/lib/data/transition';
import { daysFromAsOf, formatDate } from '@/lib/dates';
import { count, pct, usd, usdBare } from '@/lib/format';
import { agent, proposalStatus, risk, role, stage } from '@/lib/labels';

export async function LeadHome({ regionId }: { regionId: string }) {
  const [brief, team, plan, pending] = await Promise.all([
    getMorningBrief(regionId),
    listStaff(regionId),
    getWavePlan(),
    listProposals({ regionId, status: 'pending' }),
  ]);
  const region = plan.flatMap((p) => p.regions).find((r) => r.id === regionId);
  if (!region) return <EmptyState>No data yet: run npm run seed</EmptyState>;
  const gateIn = daysFromAsOf(region.wave.gateDate);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Morning brief" aside={agent('morning_brief').label} className="xl:col-span-2">
          <ol className="divide-y divide-line">
            {brief.map((a) => (
              <li key={a.rank} className="flex gap-3 py-2.5 first:pt-0 last:pb-0">
                <span aria-hidden="true" className="font-display text-xl font-semibold text-ink-3 tabular-nums">
                  {a.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{a.title}</p>
                  <p className="mt-0.5 text-sm text-ink-2">{a.detail}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                    <span>{a.impactUsd === null ? 'Impact not stated' : `At stake ${usd(a.impactUsd)}`}</span>
                    <Link href={a.href} className="font-medium text-ink underline decoration-line-strong underline-offset-2">
                      Open <span className="font-mono">{a.record}</span>
                    </Link>
                  </p>
                </div>
              </li>
            ))}
          </ol>
          {brief.length === 0 ? <EmptyState>Nothing to raise today.</EmptyState> : null}
        </Card>

        <Card
          title={`${region.wave.name} gate: ${region.name}`}
          aside={
            <span className="flex gap-1.5">
              <Cite id="ASM-11" />
              <Cite id="ASM-12" />
            </span>
          }
        >
          <div className="space-y-3">
            <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
              <Badge tone={region.gate.tone}>{region.gate.label}</Badge>
              <span>
                {gateIn >= 0 ? `Gate review ${formatDate(region.wave.gateDate)}, in ${gateIn} days` : `Gate review was ${formatDate(region.wave.gateDate)}`} · exit{' '}
                {formatDate(region.wave.exitDate)}
              </span>
            </p>
            <div>
              <p className="text-xs text-ink-3">Readiness, field staff average</p>
              <Meter label="Readiness" value={region.readinessPct} gate={world.readinessGatePct} text={`${pct(region.readinessPct, 1)} · gate ${pct(world.readinessGatePct)}`} />
            </div>
            <div>
              <p className="text-xs text-ink-3">Client coverage, owners from exiting doors with a named advisor</p>
              <Meter
                label="Client coverage"
                value={region.coveragePct}
                gate={world.clientCoverageGatePct}
                text={`${pct(region.coveragePct, 1)} · gate ${pct(world.clientCoverageGatePct)} · ${count(region.ownersWithAdvisor)} of ${count(region.ownersKnown)}`}
              />
            </div>
            {region.gateProposal ? (
              <div className="border-t border-line pt-2 text-sm text-ink-2">
                <p className="text-xs text-ink-3">{agent('wave_gate').label}</p>
                <Link href="/agents" className="block text-ink underline decoration-line-strong underline-offset-2">
                  {region.gateProposal.title}
                </Link>
                <Badge tone={proposalStatus(region.gateProposal.status).tone} className="mt-1">
                  {proposalStatus(region.gateProposal.status).label}
                </Badge>
              </div>
            ) : null}
          </div>
        </Card>
      </div>

      <Card title={`Team: ${region.name}`} aside={`${count(team.length)} people`} flush>
        <DataTable
          caption={`Team in ${region.name}`}
          initialSort={{ key: 'readiness', dir: 'asc' }}
          columns={[
            { key: 'person', header: 'Person', sortable: true },
            { key: 'role', header: 'Was → now' },
            { key: 'stage', header: 'Stage' },
            { key: 'readiness', header: 'Readiness', align: 'right', sortable: true },
            { key: 'attributed', header: 'Attributed QTD (USD)', align: 'right', sortable: true },
            { key: 'target', header: 'Target QTD (USD)', align: 'right' },
            { key: 'attain', header: 'Attainment', align: 'right', sortable: true },
            { key: 'consults', header: 'Consults / week', align: 'right', sortable: true },
            { key: 'never', header: 'Never contacted', align: 'right', sortable: true },
            { key: 'risk', header: 'Attrition risk' },
          ]}
          rows={team.map((s) => ({
            id: s.id,
            cells: {
              person: (
                <Link href={`/team/${s.id}`} className="font-medium whitespace-nowrap text-ink underline decoration-line-strong underline-offset-2">
                  {s.name}
                </Link>
              ),
              role: <span className="whitespace-nowrap">{`${role(s.legacyRole).label} → ${role(s.newRole).label}`}</span>,
              stage: <Badge tone={stage(s.stage).tone}>{stage(s.stage).label}</Badge>,
              readiness: count(s.readiness),
              attributed: usdBare(s.attributedQtd),
              target: usdBare(s.targetQtd),
              attain: s.attainPct === null ? '—' : pct(s.attainPct),
              consults: s.consultsPerWeek.toFixed(1),
              never: s.bookSize ? count(s.neverContacted) : '—',
              risk: <Badge tone={risk(s.attritionRisk).tone}>{risk(s.attritionRisk).label}</Badge>,
            },
            sort: {
              person: s.name,
              readiness: s.readiness,
              attributed: s.attributedQtd,
              attain: s.attainPct,
              consults: s.consultsPerWeek,
              never: s.bookSize ? s.neverContacted : null,
            },
          }))}
        />
      </Card>

      <Card title={`Pending proposals: ${region.name}`} aside={`${count(pending.length)} awaiting a decision`} flush>
        <ProposalTable caption={`Pending proposals for ${region.name}`} proposals={pending} showRegion={false} empty="No proposals are waiting." />
      </Card>
    </div>
  );
}
