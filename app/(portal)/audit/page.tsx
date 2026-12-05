import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { personaById, portal, railItem } from '@/lib/config';
import { listAudit, type AuditLine, type AuditRow } from '@/lib/data/audit';
import { addDays, asOf, formatDate, formatDateTime, nyDate } from '@/lib/dates';
import { count } from '@/lib/format';
import { agent, auditAction, rejectReason, roleFitOutcome } from '@/lib/labels';
import { one, type SearchParams } from '@/lib/scope';

const item = railItem('/audit');
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const link = 'text-ink underline decoration-line-strong underline-offset-2';

export const metadata: Metadata = { title: item.label };

type Detail = Record<string, unknown>;
const text = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** The persona an event belongs to, as a label; null when the row does not say. */
function personaOf(row: AuditRow, d: Detail): string | null {
  const id = text(d.persona) ?? (row.action === 'persona_switch' ? row.entityId : null);
  return personaById(id ?? undefined)?.label ?? portal.personas.find((p) => p.name === row.actor)?.label ?? null;
}

/** What happened, in one line, from the event's own detail. */
function summaryOf(row: AuditRow, d: Detail): string {
  const parts: string[] = [];
  if (row.action === 'persona_switch') {
    parts.push(`${personaById(text(d.from) ?? undefined)?.label ?? '—'} to ${personaById(text(d.to) ?? undefined)?.label ?? '—'}`);
  }
  if (text(d.agent)) parts.push(agent(d.agent as string).label);
  if (text(d.title)) parts.push(d.title as string);
  if (text(d.scope)) parts.push(d.scope as string);
  if (text(d.clientName)) parts.push(`${d.clientName as string}${text(d.advisorName) ? `, for ${d.advisorName as string}` : ''}`);
  if (text(d.staffName)) parts.push(d.staffName as string);
  if (text(d.outcome)) parts.push(`Outcome: ${roleFitOutcome(d.outcome as string).label}`);
  if (text(d.reason) && (row.action === 'proposal_rejected' || row.action === 'outreach_draft_rejected')) parts.push(`Reason: ${rejectReason(d.reason as string).label}`);
  if (typeof d.draftsLogged === 'number' && d.draftsLogged > 0) parts.push(`${count(d.draftsLogged)} drafts logged${typeof d.draftsEdited === 'number' && d.draftsEdited > 0 ? `, ${count(d.draftsEdited)} edited` : ''}`);
  if (d.edited === true) parts.push('Edited before approval');
  if (d.sent === false) parts.push('Not sent');
  if (text(d.note)) parts.push(`Note: ${d.note as string}`);
  if (text(d.summary)) parts.push(d.summary as string);
  if (d.seeded === true) parts.push('Seeded history');
  return parts.join(' · ') || '—';
}

function recordOf(row: AuditRow, d: Detail) {
  if (row.entity === 'AgentProposal') return { href: `/agents?status=all&p=${row.entityId}`, label: row.entityId };
  if (text(d.clientId)) return { href: `/clients/${d.clientId as string}`, label: d.clientId as string };
  return null;
}

/** One event as a table row. `dim` marks an item that is listed with its group but does not itself match the filters. */
function rowOf(row: AuditRow, dim = false) {
  const d = (row.detail ?? {}) as Detail;
  const act = auditAction(row.action);
  const record = recordOf(row, d);
  return {
    id: row.id,
    cells: {
      at: <span className="whitespace-nowrap tabular-nums">{formatDateTime(row.at)}</span>,
      action: <Badge tone={act.tone}>{act.label}</Badge>,
      actor: <span className="whitespace-nowrap">{row.actor}</span>,
      persona: personaOf(row, d) ?? <span className="text-ink-3">—</span>,
      record: record ? (
        <Link href={record.href} className={`font-mono text-xs whitespace-nowrap ${link}`}>
          {record.label}
        </Link>
      ) : (
        <span className="font-mono text-xs text-ink-3">{row.entity}</span>
      ),
      detail: (
        <span className="block max-w-xl min-w-64 text-ink-2">
          {summaryOf(row, d)}
          {dim ? <span className="text-ink-3"> · Outside the filters</span> : null}
        </span>
      ),
    },
  };
}

export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const size = portal.audit.pageSize;
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  const persona = personaById(one(sp.persona));
  const day = (v: string | undefined) => (v && ISO_DAY.test(v) ? v : undefined);
  const from = day(one(sp.from));
  const to = day(one(sp.to));
  const action = one(sp.type);

  const { total, all, allLines, rows, actions } = await listAudit(
    { persona: persona?.id, action, from: from ? nyDate(from) : undefined, to: to ? addDays(to, 1) : undefined, take: size, skip: (page - 1) * size },
    persona?.name,
  );
  const first = rows.length === 0 ? 0 : (page - 1) * size + 1;
  const last = rows.length === 0 ? 0 : Math.min(total, page * size);
  const href = (n: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ persona: persona?.id, type: action, from, to })) if (v) q.set(k, v);
    if (n > 1) q.set('page', String(n));
    const qs = q.toString();
    return `${item.href}${qs ? `?${qs}` : ''}`;
  };

  return (
    <>
      <PageHeader title={item.label} state={`${count(all)} events in ${count(allLines)} lines · ${total === allLines ? 'all shown' : `${count(total)} ${total === 1 ? 'line matches' : 'lines match'} the filters`} · As of ${formatDate(asOf())}`} />
      <Card flush>
        <div className="border-b border-line p-3">
          <FilterBar
            resets={['page']}
            fields={[
              { name: 'persona', label: 'Persona', options: portal.personas.map((p) => ({ value: p.id, label: `${p.name} · ${p.label}` })) },
              { name: 'type', label: 'Event type', options: actions.map((a) => ({ value: a.action, label: `${auditAction(a.action).label} (${count(a.events)})` })) },
            ]}
            dates={[
              { name: 'from', label: 'From' },
              { name: 'to', label: 'To' },
            ]}
          />
        </div>
        {all === 0 ? (
          <EmptyState>No events yet: run npm run seed</EmptyState>
        ) : (
          <>
            <DataTable
              key={href(page)}
              caption="Audit trail, newest first: one line per action, a bulk action expands to its items"
              empty="No event matches these filters."
              columns={[
                { key: 'at', header: 'When' },
                { key: 'action', header: 'Event' },
                { key: 'actor', header: 'By' },
                { key: 'persona', header: 'Persona' },
                { key: 'record', header: 'Record' },
                { key: 'detail', header: 'Detail' },
              ]}
              rows={rows.map((line: AuditLine) => ({
                ...rowOf(line),
                children: line.children.map((child) => rowOf(child, !child.matches)),
                childNoun: line.children.length === 1 ? 'item' : 'items',
                // With filters on, a line found through its items opens to show them.
                open: !line.matches,
              }))}
            />
            <Pager
              text={`Lines ${count(first)} to ${count(last)} of ${count(total)}, newest first`}
              prevHref={page > 1 ? href(page - 1) : undefined}
              nextHref={last < total ? href(page + 1) : undefined}
            />
          </>
        )}
      </Card>
    </>
  );
}
