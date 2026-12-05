'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { approveAndLogDrafts, requestDrafts } from '@/app/(portal)/clienteling/actions';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Drawer } from '@/components/ui/Drawer';
import { TextArea } from '@/components/ui/TextArea';
import type { ClientView, OutreachDraft } from '@/lib/data/clients';

/** One owner of the book, with every value already formatted on the server. */
export type BookRow = {
  id: string;
  name: string;
  segment: string;
  door: { id: string; name: string; note: string | null } | null;
  watches: string;
  latestWatch: string;
  lastContact: string | null;
  /** Set when an outreach draft has been logged for this owner. */
  draftLogged: string | null;
  propensity: number;
  propensityText: string;
  nextBestAction: string;
  channel: string;
  /** Why the owner cannot be drafted for, for example an opt-out. */
  locked: string | null;
};

type Props = {
  caption: string;
  advisor: { id: string; name: string };
  rows: BookRow[];
  view?: ClientView;
  /** Whether the viewer is acting as this advisor. Only then can drafts be approved. */
  canApprove: boolean;
  /** Labels for the coded values in a draft, from lib/labels.ts. */
  labels: { agent: string; reasons: Record<string, { label: string; tone: BadgeTone }>; channels: Record<string, string> };
  maxOwners: number;
  maxChars: number;
  empty: string;
};

const link = 'text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink';

/**
 * An advisor's book with bulk selection (PRD 5.5). The selected owners go to the outreach
 * agent, which drafts one message each; the advisor edits them, then approves and logs.
 * Nothing is sent: an approved draft is logged as an activity and an audit event.
 */
export function BookTable({ caption, advisor, rows, view, canApprove, labels, maxOwners, maxChars, empty }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<OutreachDraft[] | null>(null);
  const [logged, setLogged] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  const onPage = rows.filter((r) => selected.has(r.id));
  const tooMany = onPage.length > maxOwners;

  function ask() {
    setError('');
    startTransition(async () => {
      const result = await requestDrafts({ advisorId: advisor.id, clientIds: onPage.map((r) => r.id), view });
      if (result.error || !result.drafts) setError(result.error ?? 'No drafts came back.');
      else {
        setLogged(null);
        setDrafts(result.drafts);
      }
    });
  }
  function approve() {
    if (!drafts) return;
    setError('');
    startTransition(async () => {
      const result = await approveAndLogDrafts({ advisorId: advisor.id, items: drafts.map((d) => ({ clientId: d.clientId, message: d.message })), view });
      if (result.error || !result.logged) setError(result.error ?? 'Nothing was logged.');
      else {
        setLogged(result.logged);
        setDrafts([]);
        setSelected(new Set());
        router.refresh();
      }
    });
  }
  function close() {
    setDrafts(null);
    setLogged(null);
    setError('');
  }
  const edit = (clientId: string, message: string) => setDrafts((ds) => ds?.map((d) => (d.clientId === clientId ? { ...d, message } : d)) ?? null);
  const remove = (clientId: string) => setDrafts((ds) => ds?.filter((d) => d.clientId !== clientId) ?? null);
  const blank = drafts?.some((d) => !d.message.trim()) ?? false;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <p className="text-sm text-ink-2 tabular-nums" aria-live="polite">
          {onPage.length === 0 ? 'Select owners to draft outreach for.' : `${onPage.length} selected${tooMany ? `: the agent drafts for at most ${maxOwners} at a time` : ''}`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {drafts === null && error ? (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          ) : null}
          <Button variant="primary" size="sm" disabled={onPage.length === 0 || tooMany || pending} onClick={ask}>
            {pending && drafts === null ? 'Drafting' : 'Ask the outreach agent to draft'}
          </Button>
        </div>
      </div>
      <DataTable
        caption={caption}
        empty={empty}
        selection={{ selected, onChange: setSelected }}
        initialSort={{ key: 'propensity', dir: 'desc' }}
        columns={[
          { key: 'owner', header: 'Owner', sortable: true },
          { key: 'door', header: 'Origin door' },
          { key: 'watches', header: 'Watches', sortable: true },
          { key: 'lastContact', header: 'Last contact' },
          { key: 'propensity', header: 'Propensity', align: 'right', sortable: true },
          { key: 'action', header: 'Next best action' },
          { key: 'channel', header: 'Channel' },
        ]}
        rows={rows.map((r) => ({
          id: r.id,
          label: r.name,
          locked: r.locked ?? undefined,
          sort: { owner: r.name, watches: Number(r.watches), propensity: r.propensity },
          cells: {
            owner: (
              <span className="block min-w-36">
                <Link href={`/clients/${r.id}`} className={`${link} font-medium`}>
                  {r.name}
                </Link>
                <span className="block text-xs text-ink-3">
                  <span className="font-mono">{r.id}</span>
                  {` · ${r.segment}`}
                </span>
                {r.locked ? <span className="block text-xs text-bad">{r.locked}</span> : null}
              </span>
            ),
            door: r.door ? (
              <span className="block min-w-36">
                <Link href={`/transition/${r.door.id}`} className={link}>
                  {r.door.name}
                </Link>
                {r.door.note ? <span className="block text-xs whitespace-nowrap text-ink-3">{r.door.note}</span> : null}
              </span>
            ) : (
              <span className="text-ink-3">Bought direct</span>
            ),
            watches: (
              <span className="block min-w-28">
                <span className="tabular-nums">{r.watches}</span>
                <span className="block text-xs text-ink-3">{r.latestWatch}</span>
              </span>
            ),
            lastContact: (
              <span className="inline-flex flex-col items-start gap-0.5 whitespace-nowrap">
                {r.lastContact ?? <span className="text-ink-3">Never</span>}
                {r.draftLogged ? <Badge tone="info">{`Draft logged ${r.draftLogged}`}</Badge> : null}
              </span>
            ),
            propensity: r.propensityText,
            action: <span className="block min-w-56">{r.nextBestAction}</span>,
            channel: r.channel,
          },
        }))}
      />
      <Drawer
        open={drafts !== null}
        onClose={close}
        title={logged === null ? 'Outreach drafts' : 'Drafts logged'}
        footer={
          logged === null ? (
            <>
              <Button onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button variant="primary" onClick={approve} disabled={!canApprove || pending || !drafts?.length || blank}>
                {pending ? 'Logging' : `Approve and log ${drafts?.length ?? 0}`}
              </Button>
            </>
          ) : (
            <Button variant="primary" onClick={close}>
              Done
            </Button>
          )
        }
      >
        {logged !== null ? (
          <p className="text-base text-ink" role="status">
            {`${logged} ${logged === 1 ? 'draft' : 'drafts'} logged to ${advisor.name}'s activity and to the audit trail. Nothing was sent.`}
          </p>
        ) : (
          <div className="space-y-4">
            <p className="flex flex-wrap items-center gap-1.5 text-sm text-ink-2">
              <Badge>{labels.agent}</Badge>
              {`${drafts?.length ?? 0} ${drafts?.length === 1 ? 'draft' : 'drafts'} for ${advisor.name} to review. Approving logs them; nothing is sent.`}
            </p>
            {drafts?.map((d) => (
              <div key={d.clientId} className="border-t border-line pt-3">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {d.name} <span className="font-mono text-xs font-normal text-ink-3">{d.clientId}</span>
                  </p>
                  <span className="flex items-center gap-1.5">
                    <Badge tone={labels.reasons[d.reason]?.tone}>{labels.reasons[d.reason]?.label ?? d.reason}</Badge>
                    <Badge>{labels.channels[d.channel] ?? d.channel}</Badge>
                    <Button variant="ghost" size="sm" onClick={() => remove(d.clientId)} disabled={pending} aria-label={`Remove the draft for ${d.name}`}>
                      Remove
                    </Button>
                  </span>
                </div>
                <TextArea
                  id={`draft-${d.clientId}`}
                  label={`Message to ${d.name}`}
                  rows={5}
                  maxLength={maxChars}
                  value={d.message}
                  disabled={pending}
                  onChange={(e) => edit(d.clientId, e.target.value)}
                />
                <p className="mt-0.5 text-right text-xs text-ink-3 tabular-nums">{`${d.message.length} of ${maxChars} characters`}</p>
              </div>
            ))}
            {drafts?.length === 0 ? <p className="text-sm text-ink-3">Every draft was removed.</p> : null}
            {canApprove ? null : <p className="text-sm text-ink-2">{`${advisor.name} approves their own outreach. Switch "Acting as" to ${advisor.name} to log these.`}</p>}
            <p role="alert" aria-live="polite" className="min-h-5 text-sm text-bad">
              {error}
            </p>
          </div>
        )}
      </Drawer>
    </>
  );
}
