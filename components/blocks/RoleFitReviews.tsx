import Link from 'next/link';
import { RoleFitOutcomeForm } from '@/components/blocks/RoleFitOutcomeForm';
import { Badge } from '@/components/ui/Badge';
import { Cite } from '@/components/ui/Cite';
import { EmptyState } from '@/components/ui/EmptyState';
import { KeyValues } from '@/components/ui/KeyValues';
import { regionById, talent } from '@/lib/config';
import type { RoleFitCase } from '@/lib/data/org';
import { formatDate } from '@/lib/dates';
import { count, pct } from '@/lib/format';
import { payBridgeState, role, roleFitOutcome, trackStatus } from '@/lib/labels';

const link = 'text-ink underline decoration-line-strong underline-offset-2';

/**
 * Role-fit reviews (PRD 5.4a, ASM-24): everyone who meets roleFitReview.raiseWhen, with the
 * evidence and the outcome options from config. The tool lists the options in config order
 * and recommends none; a leader records the outcome with a note.
 */
export function RoleFitReviews({ cases, canDecide }: { cases: RoleFitCase[]; canDecide: boolean }) {
  const rule = talent.roleFitReview;
  if (cases.length === 0) return <EmptyState>{`Nobody meets the conditions for a role-fit review: ${rule.raiseWhen}.`}</EmptyState>;
  const outcomes = rule.outcomes.map((o) => ({ value: o, label: roleFitOutcome(o).label }));

  return (
    <ul className="divide-y divide-line">
      {cases.map(({ member: m, proposal: p }) => {
        const fit = m.talent.roleFit;
        const pay = m.payBridge;
        const latest = m.talent.current;
        return (
          <li key={m.id} className="grid grid-cols-1 gap-x-6 gap-y-4 p-3 xl:grid-cols-5">
            <div className="min-w-0 space-y-3 xl:col-span-3">
              <div>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <Link href={`/team/${m.id}`} className={`text-base font-semibold ${link}`}>
                    {m.name}
                  </Link>
                  <span className="font-mono text-xs text-ink-3">{m.id}</span>
                </p>
                <p className="text-sm text-ink-2">{`${role(m.legacyRole).label} → ${role(m.newRole).label} · ${regionById(m.regionId)?.name ?? m.regionId} · ${count(m.tenureYears)} years`}</p>
                <p className="mt-0.5 text-xs text-ink-3">{`Raised when: ${rule.raiseWhen}`}</p>
              </div>
              <KeyValues
                items={[
                  { label: 'Academy', value: `${pct(fit.academyPct)} · ${pct(rule.minAcademyPct)} or more required` },
                  {
                    label: 'Coaching plan',
                    value: fit.coachingSince
                      ? `${m.coaching?.since ? `With ${m.coaching.coachName}, since` : 'Since'} ${formatDate(fit.coachingSince)}`
                      : 'None',
                  },
                  {
                    label: 'Coaching weeks',
                    value: `${count(fit.coachingWeeks)}${latest ? ` at the ${formatDate(latest.reviewDate)} review` : ''} · ${count(rule.minCoachingWeeks)} or more required`,
                  },
                  { label: 'Pay bridge ends', value: `${formatDate(pay.end)} · ${payBridgeState(pay.state).label}${pay.state === 'running' ? `, ${count(pay.daysLeft)} days left` : ''}` },
                  { label: 'Pay bridge starts', value: `${formatDate(pay.start)}, at the region’s exit` },
                  { label: 'Decided by', value: rule.decidedBy },
                ]}
              />
              <div className="overflow-x-auto" role="region" aria-label={`Monthly reviews of ${m.name}`} tabIndex={0}>
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">{`Track status of ${m.name} at each monthly review`}</caption>
                  <thead>
                    <tr className="border-b border-line-strong text-xs text-ink-2">
                      <th scope="col" className="py-1.5 pr-3 text-left font-semibold whitespace-nowrap">Monthly review</th>
                      <th scope="col" className="py-1.5 pr-3 text-left font-semibold whitespace-nowrap">Track status</th>
                      <th scope="col" className="py-1.5 pr-3 text-left font-semibold">Position</th>
                      <th scope="col" className="py-1.5 pr-3 text-right font-semibold">Performance</th>
                      <th scope="col" className="py-1.5 text-right font-semibold">Momentum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...m.talent.history].reverse().map((h) => (
                      <tr key={h.reviewDate} className="border-b border-line last:border-b-0">
                        <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(h.reviewDate)}</td>
                        <td className="py-1.5 pr-3">
                          <Badge tone={trackStatus(h.status).tone}>{trackStatus(h.status).label}</Badge>
                        </td>
                        <td className="py-1.5 pr-3 whitespace-nowrap">{h.cell}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{h.performance.toFixed(1)}</td>
                        <td className="py-1.5 text-right tabular-nums">{h.momentum.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="min-w-0 space-y-3 xl:col-span-2">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-sm border border-line-strong bg-surface-2 px-2.5 py-2 text-sm font-medium text-ink">
                <span>{`No role or pay change takes effect before the pay bridge ends on ${formatDate(pay.end)}.`}</span>
                <Cite id="ASM-14" />
                <Cite id="ASM-24" />
              </p>
              {!p ? (
                <p className="text-sm text-ink-3">No talent review proposal is on file for this person: run npm run seed.</p>
              ) : p.status === 'pending' ? (
                canDecide ? (
                  <>
                    <p className="text-xs text-ink-3">
                      <span className="font-mono">{p.id}</span>
                      {` · raised ${formatDate(p.createdAt)} · awaiting an outcome`}
                    </p>
                    <RoleFitOutcomeForm proposalId={p.id} person={m.name} outcomes={outcomes} />
                  </>
                ) : (
                  <p className="text-sm text-ink-2">{`Awaiting an outcome from the ${rule.decidedBy}.`}</p>
                )
              ) : (
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-ink-3">Outcome recorded</dt>
                    <dd className="font-semibold text-ink">{p.outcome ? roleFitOutcome(p.outcome).label : 'Closed in the agent console without an outcome'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-3">Recorded by</dt>
                    <dd className="text-ink">{`${p.decidedBy ?? '—'}${p.decidedAt ? ` on ${formatDate(p.decidedAt)}` : ''}`}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-3">Note</dt>
                    <dd className="whitespace-pre-wrap text-ink">{p.note || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-3">Proposal</dt>
                    <dd className="font-mono text-xs text-ink-2">{p.id}</dd>
                  </div>
                </dl>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
