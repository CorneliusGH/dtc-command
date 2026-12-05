'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { decideProposalAction, type DecideState } from '@/app/(portal)/agents/actions';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { TextArea } from '@/components/ui/TextArea';
import type { PayloadView } from '@/lib/proposal-view';

type Chip = { label: string; tone: BadgeTone };
export type ProposalPanelData = {
  id: string;
  agentLabel: string;
  title: string;
  summary: string;
  rationale: string;
  status: Chip;
  pending: boolean;
  confidence: Chip;
  /** Already formatted: "$12,400 USD" or "Not stated". */
  impact: string;
  region: string;
  created: string;
  decided: string | null;
  note: string | null;
  saw: PayloadView;
  /** Outreach only: one editable message per owner. */
  drafts: Array<{ clientId: string; name: string; channel: string; text: string }>;
  draftMaxChars: number;
  /** What approving changes, in words. */
  effect: string;
  /** Once approved: what a person still has to do by hand, when the approval itself changes nothing. */
  followUp: string | null;
  /** Why the persona in force cannot decide; null when they can. */
  blocked: string | null;
  /** A talent review is decided elsewhere: the link to it. */
  decideElsewhere: { href: string; label: string } | null;
  links: Array<{ href: string; label: string }>;
  rejectReasons: Array<{ value: string; label: string }>;
};

const heading = 'mb-1.5 text-xs font-semibold tracking-wide text-ink-3 uppercase';
const cell = 'border-b border-line px-2 py-1.5 text-left align-top text-sm';

/** A value that is a web address becomes a link to it; anything else is shown as it is. */
function webLink(v: string) {
  if (!/^https?:\/\/\S+$/.test(v)) return v;
  return (
    <a href={v} target="_blank" rel="noreferrer noopener" className="break-all text-ink underline decoration-line-strong underline-offset-2">
      {v}
    </a>
  );
}

/** One proposal in full: what the agent saw, what it proposes, and the decision a person makes. */
export function ProposalPanel({ data }: { data: ProposalPanelData }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [drafts, setDrafts] = useState(() => Object.fromEntries(data.drafts.map((d) => [d.clientId, d.text])));
  const [rejecting, setRejecting] = useState(false);
  const [state, setState] = useState<DecideState | null>(null);
  const [busy, startTransition] = useTransition();

  function close() {
    const next = new URLSearchParams(params);
    next.delete('p');
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  }
  function decide(payload: { decision: 'approve' | 'reject'; reason?: string; note?: string }) {
    startTransition(async () => {
      const result = await decideProposalAction({
        proposalId: data.id,
        ...payload,
        drafts: payload.decision === 'approve' && data.drafts.length ? data.drafts.map((d) => ({ clientId: d.clientId, message: drafts[d.clientId] ?? d.text })) : undefined,
      });
      setState(result);
      if (result.ok) router.refresh();
    });
  }
  function onReject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    decide({ decision: 'reject', reason: String(form.get('reason') ?? ''), note: String(form.get('note') ?? '') });
  }

  const edited = data.drafts.filter((d) => (drafts[d.clientId] ?? d.text) !== d.text).length;
  const emptyDraft = data.drafts.some((d) => !(drafts[d.clientId] ?? d.text).trim());
  const canDecide = data.pending && !data.blocked && !data.decideElsewhere && !state?.ok;
  const approveLabel = data.drafts.length
    ? `${edited ? 'Approve edited and log' : 'Approve and log'} ${data.drafts.length} ${data.drafts.length === 1 ? 'draft' : 'drafts'}`
    : 'Approve';

  return (
    <Drawer
      open
      wide
      onClose={close}
      title={`${data.agentLabel} · ${data.id}`}
      footer={
        canDecide && !rejecting ? (
          <>
            <Button onClick={() => setRejecting(true)} disabled={busy}>
              Reject
            </Button>
            <Button variant="primary" onClick={() => decide({ decision: 'approve' })} disabled={busy || emptyDraft}>
              {busy ? 'Recording' : approveLabel}
            </Button>
          </>
        ) : (
          <Button onClick={close}>{state?.ok ? 'Done' : 'Close'}</Button>
        )
      }
    >
      <div className="space-y-5">
        <div>
          <p className="text-base font-semibold text-ink">{data.title}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
            <Badge tone={data.status.tone}>{data.status.label}</Badge>
            <span>{data.region}</span>
            <span aria-hidden="true">·</span>
            <span>{`Raised ${data.created}`}</span>
            {data.decided ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{data.decided}</span>
              </>
            ) : null}
          </p>
          {data.note ? <p className="mt-1.5 text-sm text-ink-2">{`Note: ${data.note}`}</p> : null}
        </div>

        <section>
          <h3 className={heading}>What it proposes</h3>
          <p className="text-sm text-ink">{data.summary}</p>
          <p className="mt-1.5 text-sm text-ink-2">{data.rationale}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
            <div>
              <dt className="text-xs text-ink-3">Impact</dt>
              <dd className="text-sm font-semibold text-ink tabular-nums">{data.impact}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-3">Confidence</dt>
              <dd>
                <Badge tone={data.confidence.tone}>{data.confidence.label}</Badge>
              </dd>
            </div>
          </dl>
        </section>

        <section>
          <h3 className={heading}>What the agent saw</h3>
          {data.saw.facts.length ? (
            <div className="overflow-x-auto rounded-sm border border-line" role="region" aria-label="Data behind the proposal" tabIndex={0}>
              <table className="w-full border-collapse">
                <caption className="sr-only">Data behind the proposal</caption>
                <tbody>
                  {data.saw.facts.map((f) => (
                    <tr key={f.label} className="last:[&>*]:border-b-0">
                      <th scope="row" className={`${cell} w-2/5 bg-surface-2 font-medium text-ink-2`}>
                        {f.label}
                      </th>
                      <td className={`${cell} text-ink tabular-nums`}>{webLink(f.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {data.saw.tables.map((t) => (
            <div key={t.title} className="mt-3">
              <p className="mb-1 text-sm font-medium text-ink-2">{`${t.title} (${t.rows.length})`}</p>
              <div className="max-h-72 overflow-auto rounded-sm border border-line" role="region" aria-label={t.title} tabIndex={0}>
                <table className="w-full border-collapse">
                  <caption className="sr-only">{t.title}</caption>
                  <thead>
                    <tr>
                      {t.columns.map((c) => (
                        <th key={c} scope="col" className={`${cell} sticky top-0 bg-surface-2 text-xs font-semibold whitespace-nowrap text-ink-2`}>
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {t.rows.map((row, i) => (
                      <tr key={i} className="last:[&>*]:border-b-0">
                        {row.map((v, j) => (
                          <td key={j} className={`${cell} text-ink tabular-nums ${j === 0 ? 'whitespace-nowrap' : ''}`}>
                            {webLink(v)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          {data.links.length ? (
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {data.links.map((l) => (
                <Link key={l.href} href={l.href} className="text-ink underline decoration-line-strong underline-offset-2">
                  {l.label}
                </Link>
              ))}
            </p>
          ) : null}
        </section>

        {data.drafts.length ? (
          <section>
            <h3 className={heading}>{data.pending ? 'Drafted messages: edit before approving' : 'Drafted messages'}</h3>
            <ul className="space-y-3">
              {data.drafts.map((d) => {
                const value = drafts[d.clientId] ?? d.text;
                return (
                  <li key={d.clientId}>
                    <TextArea
                      id={`draft-${d.clientId}`}
                      label={`${d.name} · ${d.channel}`}
                      rows={4}
                      maxLength={data.draftMaxChars}
                      value={value}
                      readOnly={!canDecide}
                      disabled={busy}
                      onChange={(e) => setDrafts((all) => ({ ...all, [d.clientId]: e.target.value }))}
                    />
                    <p className="mt-0.5 text-right text-xs text-ink-3 tabular-nums">
                      {`${value !== d.text ? 'Edited · ' : ''}${value.length} of ${data.draftMaxChars} characters`}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <section>
          <h3 className={heading}>Decision</h3>
          {data.followUp ? (
            <p className="mb-2 rounded-sm border border-line-strong bg-warn-bg px-2.5 py-2 text-sm font-medium text-warn">{data.followUp}</p>
          ) : null}
          {state?.ok ? (
            <p role="status" className="rounded-sm border border-line-strong bg-surface-2 px-2.5 py-2 text-sm font-medium text-ink">
              {state.message}
            </p>
          ) : data.decideElsewhere ? (
            <div className="space-y-2">
              <p className="text-sm text-ink-2">{data.blocked}</p>
              <ButtonLink href={data.decideElsewhere.href} size="sm">
                {data.decideElsewhere.label}
              </ButtonLink>
            </div>
          ) : !data.pending ? (
            <p className="text-sm text-ink-2">{data.decided ?? 'Decided.'}</p>
          ) : data.blocked ? (
            <p className="text-sm text-ink-2">{data.blocked}</p>
          ) : rejecting ? (
            <form onSubmit={onReject} className="space-y-3">
              <RadioGroup name="reason" legend="Reason for rejecting" options={data.rejectReasons} required disabled={busy} />
              <TextArea id={`reject-note-${data.id}`} name="note" label="Note (optional)" maxLength={2000} disabled={busy} />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="primary" disabled={busy}>
                  {busy ? 'Recording' : 'Reject proposal'}
                </Button>
                <Button onClick={() => setRejecting(false)} disabled={busy}>
                  Back
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-sm text-ink-2">{`On approval: ${data.effect}`}</p>
          )}
          <p role="alert" aria-live="polite" className="mt-1 min-h-5 text-sm text-bad">
            {state && !state.ok ? state.error : ''}
          </p>
        </section>
      </div>
    </Drawer>
  );
}
