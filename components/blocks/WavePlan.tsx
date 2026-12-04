import Link from 'next/link';
import { WaveTimeline } from '@/components/charts/WaveTimeline';
import { Badge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { Meter } from '@/components/ui/Meter';
import { regionPhase, world } from '@/lib/config';
import type { WavePlan, WavePlanRegion } from '@/lib/data/transition';
import { AS_OF_ISO, daysFromAsOf, formatDate } from '@/lib/dates';
import { count, pct } from '@/lib/format';
import { DOOR_STATUSES, doorStatus, proposalStatus } from '@/lib/labels';

function waveStatus(plan: WavePlan[number]): string {
  const phase = plan.regions[0] ? regionPhase(plan.regions[0].id) : 'open';
  if (phase === 'exited') return `Exited ${formatDate(plan.wave.exitDate)}`;
  if (phase === 'open') return `Notice ${formatDate(plan.wave.noticeDate)}`;
  return `Gate review ${formatDate(plan.wave.gateDate)}, in ${daysFromAsOf(plan.wave.gateDate)} days`;
}

function waveNote(plan: WavePlan[number]): string | undefined {
  const under = plan.regions.filter((r) => r.gate.state === 'under_gate').map((r) => r.name);
  return under.length ? `${under.join(', ')} under gate` : undefined;
}

export function WaveTimelineBlock({ plan }: { plan: WavePlan }) {
  return (
    <WaveTimeline
      today={AS_OF_ISO}
      start={world.announcement}
      markers={[
        { date: world.announcement, label: 'Announcement' },
        { date: world.dtcLaunch, label: 'Direct launch' },
      ]}
      waves={plan.map((p) => ({
        name: p.wave.name,
        regions: p.regions.map((r) => r.name).join(', '),
        noticeDate: p.wave.noticeDate,
        gateDate: p.wave.gateDate,
        exitDate: p.wave.exitDate,
        phase: p.regions[0] ? regionPhase(p.regions[0].id) : 'open',
        status: waveStatus(p),
        note: waveNote(p),
      }))}
    />
  );
}

function decision(r: WavePlanRegion): string {
  const p = r.gateProposal;
  if (!p) return `Gate review ${formatDate(r.wave.gateDate)}`;
  if (p.status === 'pending') return `Agent proposes: ${p.title}. ${proposalStatus(p.status).label}`;
  return `${p.title}. ${proposalStatus(p.status).label}${p.decidedBy && p.decidedAt ? ` by ${p.decidedBy}, ${formatDate(p.decidedAt)}` : ''}`;
}

/** The wave plan by region: dates, doors, both gate measures, stock, and the gate status with its decision. */
export function WavePlanTable({ plan }: { plan: WavePlan }) {
  const rows = plan.flatMap((p) => p.regions);
  return (
    <DataTable
      caption="Wave plan by region"
      columns={[
        { key: 'region', header: 'Region' },
        { key: 'dates', header: 'Notice, gate review, exit' },
        { key: 'doors', header: 'Doors by status' },
        { key: 'readiness', header: 'Readiness vs gate' },
        { key: 'coverage', header: 'Client coverage vs gate' },
        { key: 'stock', header: 'Stock (units)', align: 'right' },
        { key: 'buyback', header: 'Bought back', align: 'right' },
        { key: 'status', header: 'Gate status' },
      ]}
      rows={rows.map((r) => ({
        id: r.id,
        cells: {
          region: (
            <Link href={`/transition?region=${r.id}#doors`} className="inline-block font-medium whitespace-nowrap text-ink underline decoration-line-strong underline-offset-2">
              {r.name}
              <span className="block text-xs font-normal text-ink-3 no-underline">{r.wave.name}</span>
            </Link>
          ),
          dates: (
            <span className="block whitespace-nowrap">
              {formatDate(r.wave.noticeDate)}
              <span className="block font-medium">{`Gate ${formatDate(r.wave.gateDate)}`}</span>
              {formatDate(r.wave.exitDate)}
            </span>
          ),
          doors: (
            <span className="block min-w-32">
              {DOOR_STATUSES.filter((s) => r.doorsByStatus[s]).map((s) => `${r.doorsByStatus[s]} ${doorStatus(s).label.toLowerCase()}`).join(', ')}
            </span>
          ),
          readiness: <Meter label={`${r.name} readiness`} value={r.readinessPct} gate={world.readinessGatePct} text={`${pct(r.readinessPct, 1)} · gate ${pct(world.readinessGatePct)}`} />,
          coverage: <Meter label={`${r.name} client coverage`} value={r.coveragePct} gate={world.clientCoverageGatePct} text={`${pct(r.coveragePct, 1)} · gate ${pct(world.clientCoverageGatePct)}`} />,
          stock: count(r.stockUnits),
          buyback: count(r.buybackUnits),
          status: (
            <span className="block min-w-48">
              <Badge tone={r.gate.tone}>{r.gate.label}</Badge>
              <span className="mt-0.5 block text-xs text-ink-2">{decision(r)}</span>
            </span>
          ),
        },
      }))}
    />
  );
}
