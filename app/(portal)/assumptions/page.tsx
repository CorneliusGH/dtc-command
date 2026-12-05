import type { Metadata } from 'next';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { assumptions, railItem, type AssumptionItem } from '@/lib/config';
import { asOf, formatDate } from '@/lib/dates';
import { count, formatAssumption } from '@/lib/format';
import { systemConfidence, watchVerdict } from '@/lib/labels';
import { MISSING, listWatch } from '@/lib/research/read';
import Link from 'next/link';

const item = railItem('/assumptions');
const systems = railItem('/systems');
const agents = railItem('/agents');
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const metadata: Metadata = { title: item.label };

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, '');
const sourceDate = (v: string) => (ISO_DAY.test(v) ? formatDate(v) : v);

function valueCell(a: AssumptionItem) {
  return (
    <span className="block max-w-2xl min-w-64">
      <span className={a.world ? 'font-semibold text-ink tabular-nums' : 'text-ink'}>{formatAssumption(a)}</span>
      {a.detail ? <span className="mt-0.5 block text-xs text-ink-3">{a.detail}</span> : null}
    </span>
  );
}

export default function AssumptionsPage() {
  const total = assumptions.groups.reduce((t, g) => t + g.items.length, 0);
  const watch = new Map(listWatch().map((w) => [w.entry.id, w]));
  const fromWorld = assumptions.groups.reduce((t, g) => t + g.items.filter((i) => i.world).length, 0);
  return (
    <>
      <PageHeader
        title={item.label}
        state={`${count(total)} entries · ${count(fromWorld)} read from config/world.json · As of ${formatDate(asOf())}`}
        actions={<ButtonLink href={systems.href}>{systems.label}</ButtonLink>}
      />
      <div className="space-y-4">
        {assumptions.groups.map((g) => (
          <div key={g.id} id={g.id} className="scroll-mt-4">
            <Card title={g.name} aside={`${g.id} · ${count(g.items.length)} entries`} flush>
              <DataTable
                caption={g.name}
                columns={[
                  { key: 'id', header: 'ID', mono: true },
                  { key: 'label', header: 'Entry' },
                  { key: 'value', header: g.id === 'SYS' ? 'Assumed system' : 'Value' },
                  ...(g.id === 'FCT' ? [{ key: 'source', header: 'Source' }] : []),
                  ...(watch.size && g.items.some((a) => watch.has(a.id)) ? [{ key: 'watch', header: 'Assumption watch' }] : []),
                  ...(g.id === 'ASM' ? [{ key: 'origin', header: 'Read from' }] : []),
                  ...(g.id === 'SYS' ? [{ key: 'confidence', header: 'Confidence' }, { key: 'basis', header: 'Basis' }] : []),
                ]}
                rows={g.items.map((a) => {
                  const cf = systemConfidence(a.confidence ?? '');
                  const w = watch.get(a.id);
                  const verdict = w?.recording ? watchVerdict(w.recording.output.verdict) : null;
                  return {
                    id: a.id,
                    cells: {
                      id: (
                        <span id={a.id} className="scroll-mt-4 whitespace-nowrap">
                          {a.id}
                        </span>
                      ),
                      label: <span className="block min-w-40 font-medium text-ink">{a.label}</span>,
                      value: valueCell(a),
                      source: a.source ? (
                        <span className="block min-w-40">
                          <a href={a.source} target="_blank" rel="noreferrer noopener" className="text-ink underline decoration-line-strong underline-offset-2">
                            {hostOf(a.source)}
                          </a>
                          {a.asOf ? <span className="block text-xs text-ink-3">{`As of ${sourceDate(a.asOf)}`}</span> : null}
                        </span>
                      ) : (
                        <span className="text-ink-3">No source on file</span>
                      ),
                      watch: !w ? null : !w.recording || !verdict ? (
                        <span className="block min-w-40 text-ink-3">{MISSING}</span>
                      ) : (
                        <span className="block min-w-40">
                          <Badge tone={verdict.tone}>{w.recording.output.verdict === 'holds' ? `✓ ${verdict.label}` : verdict.label}</Badge>
                          <span className="mt-0.5 block text-xs text-ink-3">
                            {`checked ${formatDate(w.recording.recordedDate)}${w.stale ? ' · stale' : ''}`}
                            {w.recording.output.verdict === 'holds' ? null : (
                              <>
                                {' · '}
                                <Link href={`${agents.href}#assumption_watch`} className="text-ink underline decoration-line-strong underline-offset-2">
                                  {`Proposal in ${agents.label}`}
                                </Link>
                              </>
                            )}
                          </span>
                        </span>
                      ),
                      origin: a.world ? (
                        <Badge mono title="The value is read from config/world.json, so the register and the data cannot differ">{`world.${a.world}`}</Badge>
                      ) : (
                        <span className="text-ink-3">Register</span>
                      ),
                      confidence: a.confidence ? <Badge tone={cf.tone}>{cf.label}</Badge> : '—',
                      basis: <span className="block min-w-40 text-ink-2">{a.basis ?? '—'}</span>,
                    },
                  };
                })}
              />
            </Card>
          </div>
        ))}
      </div>
    </>
  );
}
