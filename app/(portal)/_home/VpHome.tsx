import { ProposalTable } from '@/components/blocks/ProposalTable';
import { WavePlanTable, WaveTimelineBlock } from '@/components/blocks/WavePlan';
import { CrossoverChart } from '@/components/charts/CrossoverChart';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Cite, citeOf } from '@/components/ui/Cite';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatTile } from '@/components/ui/StatTile';
import Link from 'next/link';
import { BearsOn, Recorded } from '@/components/blocks/SignalCard';
import { railItem, research, world } from '@/lib/config';
import { MISSING, listSignals } from '@/lib/research/read';
import { getNationalKpis } from '@/lib/data/home';
import { listProposals } from '@/lib/data/proposals';
import { getChannelEconomics, getChannelScopes, getWavePlan } from '@/lib/data/transition';
import { formatDate } from '@/lib/dates';
import { DIRECT_MARGIN_PCT, LEGACY_MARGIN_PCT } from '@/lib/economics';
import { change, count, pct, usd, usdBare } from '@/lib/format';

const TOP_PROPOSALS = 5;
const signalsItem = railItem('/signals');

export async function VpHome() {
  const [kpis, econ, scopes, plan, pending] = await Promise.all([
    getNationalKpis(),
    getChannelEconomics(),
    getChannelScopes(),
    getWavePlan(),
    listProposals({ status: 'pending' }),
  ]);
  if (!econ) return <EmptyState>No data yet: run npm run seed</EmptyState>;
  const period = `Quarter to date, ${formatDate(econ.from)} to ${formatDate(econ.to)}, against the same days 52 weeks earlier`;
  const w = econ.perWatch;
  const channel = (label: string, tone: 'legacy' | 'direct' | null, r: typeof econ.total, margin: string, perWatch: string) => ({
    id: label,
    cells: {
      channel: tone ? <Badge tone={tone}>{label}</Badge> : <span className="font-semibold">{label}</span>,
      rev: usdBare(r.rev),
      revPrior: usdBare(r.priorRev),
      revChange: change(r.rev, r.priorRev),
      margin,
      gp: usdBare(r.gp),
      gpPrior: usdBare(r.priorGp),
      gpChange: change(r.gp, r.priorGp),
      perWatch,
    },
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatTile label="Direct revenue, QTD" value={usd(econ.direct.rev)} sub={`Wholesale sell-in ${usd(econ.legacy.rev)}`} />
        <StatTile
          label="Gross profit, QTD"
          value={usd(econ.total.gp)}
          sub={`${change(econ.total.gp, econ.total.priorGp)} on the same weeks last year; revenue ${change(econ.total.rev, econ.total.priorRev)}`}
        />
        <StatTile label="Margin recaptured, QTD" value={usd(econ.dealerMarginRecapturedUsd)} sub="Dealer margin kept on direct sales" cite={citeOf('ASM-04')} />
        <StatTile label="Active clients" value={count(kpis.activeClients)} sub="Bought or in contact in the last 12 months" />
        <StatTile
          label="Owners known"
          value={count(kpis.ownersKnown)}
          sub={`${count(kpis.ownersConsented)} consented (${pct((kpis.ownersConsented / (kpis.ownersKnown || 1)) * 100)})`}
          cite={citeOf('ASM-07')}
        />
        <StatTile
          label="Readiness, national"
          value={pct(kpis.readinessPct, 1)}
          sub={`Gate ${pct(world.readinessGatePct)} · average of ${count(kpis.staff)} field staff`}
          cite={citeOf('ASM-11')}
        />
      </div>

      <Card
        title="Revenue and gross profit: legacy vs direct"
        aside={
          <span className="flex flex-wrap items-center justify-end gap-1.5">
            <span>{period}</span>
            <Cite id="ASM-04" />
            <Cite id="ASM-05" />
            <Cite id="ASM-15" />
            <Cite id="ASM-16" />
          </span>
        }
        flush
      >
        <DataTable
          caption={`Revenue and gross profit by channel, ${period}`}
          columns={[
            { key: 'channel', header: 'Channel' },
            { key: 'rev', header: 'Revenue (USD)', align: 'right' },
            { key: 'revPrior', header: 'Year ago (USD)', align: 'right' },
            { key: 'revChange', header: 'Change', align: 'right' },
            { key: 'margin', header: 'Gross margin', align: 'right' },
            { key: 'gp', header: 'Gross profit (USD)', align: 'right' },
            { key: 'gpPrior', header: 'Year ago (USD)', align: 'right' },
            { key: 'gpChange', header: 'Change', align: 'right' },
            { key: 'perWatch', header: 'Per watch (USD)', align: 'right' },
          ]}
          rows={[
            channel('Wholesale sell-in', 'legacy', econ.legacy, pct(LEGACY_MARGIN_PCT), `${usdBare(w.legacyGpUsd)} of ${usdBare(w.legacyRevenueUsd)}`),
            channel('Direct', 'direct', econ.direct, pct(DIRECT_MARGIN_PCT), `${usdBare(w.directGpUsd)} of ${usdBare(w.directRevenueUsd)}`),
            channel('Total', null, econ.total, pct(econ.total.rev ? (econ.total.gp / econ.total.rev) * 100 : 0, 1), `+${usdBare(w.recapturedUsd)} recaptured`),
          ]}
        />
      </Card>

      <Card title="Crossover: wholesale sell-in vs direct, by week">
        <CrossoverChart scopes={scopes} margins={{ legacyPct: LEGACY_MARGIN_PCT, directPct: DIRECT_MARGIN_PCT }} />
      </Card>

      <Card title="Wave timeline" aside={<Cite id="ASM-10" />}>
        <WaveTimelineBlock plan={plan} />
      </Card>
      <Card
        title="Gate status by region"
        aside={
          <span className="flex gap-1.5">
            <Cite id="ASM-11" />
            <Cite id="ASM-12" />
          </span>
        }
        flush
      >
        <WavePlanTable plan={plan} />
      </Card>

      <Card
        title={signalsItem.label}
        aside={
          <Link href={signalsItem.href} className="text-ink underline decoration-line-strong underline-offset-2">
            {`All ${count(research.tasks.signals.length)} signals`}
          </Link>
        }
        flush
      >
        <ul className="divide-y divide-line">
          {listSignals()
            .slice(0, research.homeSignals)
            .map((s) => (
              <li key={s.id} className="px-3 py-2.5 text-sm">
                <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <Link href={`${signalsItem.href}#${s.id}`} className="font-semibold text-ink underline decoration-line-strong underline-offset-2">
                    {s.topic}
                  </Link>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                    <BearsOn links={s.links} />
                    {s.recording ? <Recorded date={s.recording.recordedDate} stale={s.stale} /> : null}
                  </span>
                </p>
                <p className={s.recording ? 'mt-1 line-clamp-2 text-ink-2' : 'mt-1 text-ink-3'}>{s.recording ? s.recording.output.answer : MISSING}</p>
              </li>
            ))}
        </ul>
      </Card>

      <Card title={`Top ${TOP_PROPOSALS} pending proposals by impact`} aside={`${count(pending.length)} awaiting a decision`} flush>
        <ProposalTable caption="Top pending proposals by impact" proposals={pending.slice(0, TOP_PROPOSALS)} />
      </Card>
    </div>
  );
}
