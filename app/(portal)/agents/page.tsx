import type { Metadata } from 'next';
import { ProposalPanel, type ProposalPanelData } from '@/components/blocks/ProposalPanel';
import { ProposalTable, statusText } from '@/components/blocks/ProposalTable';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { ScopeSelect } from '@/components/ui/ScopeSelect';
import { ViewTabs } from '@/components/ui/ViewTabs';
import { portal, railItem, regionById, world } from '@/lib/config';
import { TALENT_REVIEW, approvalEffect, watchHandUpdate, countProposals, decidedLine, decisionBlock, getProposal, listProposals, type ProposalRow } from '@/lib/data/proposals';
import { isSeeded } from '@/lib/data/regions';
import { asOf, formatDate } from '@/lib/dates';
import { count, usd } from '@/lib/format';
import { agent, channelPref, confidence, proposalStatus, rejectReason } from '@/lib/labels';
import { getPersona } from '@/lib/persona';
import { payloadView } from '@/lib/proposal-view';
import { ALL, one, resolveRegion, type SearchParams } from '@/lib/scope';

const item = railItem('/agents');
const org = railItem('/org');
const STATUSES = ['pending', 'decided', ALL] as const;
type StatusView = (typeof STATUSES)[number];
const STATUS_LABEL: Record<StatusView, string> = { pending: proposalStatus('pending').label, decided: 'Decided', [ALL]: 'All' };

export const metadata: Metadata = { title: item.label };

const watchEntryId = (payload: unknown) => ((payload ?? {}) as { entry?: { id?: string } }).entry?.id ?? null;
type OutreachOwner = { clientId: string; name: string; channel?: string; draft?: string };

function panelData(found: NonNullable<Awaited<ReturnType<typeof getProposal>>>, blocked: string | null): ProposalPanelData {
  const { proposal: p, staff, door, client } = found;
  const owners = p.agent === 'outreach' ? (((p.payload ?? {}) as { owners?: OutreachOwner[] }).owners ?? []) : [];
  const cf = confidence(p.confidence);
  const decided = decidedLine(p);
  return {
    id: p.id,
    agentLabel: agent(p.agent).label,
    title: p.title,
    summary: p.summary,
    rationale: p.rationale,
    status: { label: statusText(p), tone: proposalStatus(p.status).tone },
    pending: p.status === 'pending',
    confidence: { label: cf.label, tone: cf.tone },
    impact: p.impactUsd === null ? 'Not stated' : usd(p.impactUsd),
    region: p.regionId ? (regionById(p.regionId)?.name ?? p.regionId) : 'National',
    created: formatDate(p.createdAt),
    decided: decided ? `${statusText(p)} by ${decided}` : null,
    note: p.note,
    // Drafts are shown as editable messages; the outcome list of a talent review is on the Organization page.
    saw: payloadView(p.payload, ['draft', 'outcomes', 'selectedOutcome']),
    drafts: owners.filter((o) => o.draft).map((o) => ({ clientId: o.clientId, name: o.name, channel: channelPref(o.channel ?? '').label, text: o.draft! })),
    draftMaxChars: portal.clienteling.draftMaxChars,
    effect: approvalEffect(p),
    followUp: p.agent === 'assumption_watch' && p.status === 'approved' ? watchHandUpdate(p.payload) : null,
    blocked,
    decideElsewhere: p.agent === TALENT_REVIEW ? { href: `${org.href}#role-fit`, label: `Open the role-fit review in ${org.label}` } : null,
    links: [
      ...(staff ? [{ href: `/team/${staff.id}`, label: staff.name }] : []),
      ...(door ? [{ href: `/transition/${door.id}`, label: door.name }] : []),
      ...(client ? [{ href: `/clients/${client.id}`, label: `${client.firstName} ${client.lastName}` }] : []),
      ...(p.agent === 'assumption_watch' && watchEntryId(p.payload) ? [{ href: `/assumptions#${watchEntryId(p.payload)}`, label: `${watchEntryId(p.payload)} in the register` }] : []),
    ],
    rejectReasons: portal.rejectReasons.map((r) => ({ value: r, label: rejectReason(r).label })),
  };
}

export default async function AgentsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const persona = await getPersona();
  if (!(await isSeeded())) {
    return (
      <>
        <PageHeader title={item.label} state={`As of ${formatDate(asOf())}`} />
        <EmptyState>No data yet: run npm run seed</EmptyState>
      </>
    );
  }
  const region = resolveRegion(one(sp.region), persona);
  const view: StatusView = STATUSES.find((s) => s === one(sp.status)) ?? 'pending';
  const openId = one(sp.p);

  const [rows, counts, open] = await Promise.all([
    listProposals({ regionId: region?.id, status: view === ALL ? undefined : view === 'pending' ? 'pending' : { not: 'pending' } }),
    countProposals(region?.id),
    openId ? getProposal(openId) : null,
  ]);
  const total = Object.values(counts.byStatus).reduce((t, n) => t + n, 0);
  const tabCount: Record<StatusView, number> = { pending: counts.byStatus.pending, decided: total - counts.byStatus.pending, [ALL]: total };

  const query = (next: { status?: string; p?: string }) => {
    const q = new URLSearchParams();
    if (one(sp.region)) q.set('region', one(sp.region)!);
    q.set('status', next.status ?? view);
    if (next.p) q.set('p', next.p);
    return `${item.href}?${q.toString()}`;
  };

  // Every agent in config order, then any other agent that has proposals. A group with nothing in it is still listed.
  const known = portal.agents.types.map((a) => a.id);
  const others = [...new Set([...rows.map((r) => r.agent), ...Object.keys(counts.byAgent)])].filter((a) => !known.includes(a)).sort();
  const groups = [...known, ...others].map((id) => {
    const proposals: ProposalRow[] = rows.filter((r) => r.agent === id);
    const by = counts.byAgent[id] ?? {};
    const all = Object.values(by).reduce((t, n) => t + n, 0);
    return { id, proposals, pending: by.pending ?? 0, all, impactUsd: proposals.reduce((t, p) => t + (p.impactUsd ?? 0), 0), stated: proposals.some((p) => p.impactUsd !== null) };
  });
  const scope = region?.name ?? 'All regions';

  return (
    <>
      <PageHeader
        title={item.label}
        state={`${scope} · ${count(tabCount.pending)} awaiting a decision · ${count(tabCount.decided)} decided · As of ${formatDate(asOf())}`}
        actions={
          <ScopeSelect
            name="region"
            label="Region"
            value={region?.id ?? ALL}
            options={[{ value: ALL, label: 'All regions' }, ...world.regions.map((r) => ({ value: r.id, label: r.name }))]}
            resets={['p']}
          />
        }
      />
      <div className="space-y-4">
        <ViewTabs
          label="Proposals by status"
          current={view}
          tabs={STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s], href: query({ status: s }), count: count(tabCount[s]) }))}
        />
        {groups.map((g) => (
          <div key={g.id} id={g.id} className="scroll-mt-4">
            <Card
              title={agent(g.id).label}
              aside={`${count(g.pending)} awaiting · ${count(g.all - g.pending)} decided${g.stated ? ` · ${usd(g.impactUsd)} in this list` : ''}`}
              flush
            >
              {g.proposals.length === 0 ? (
                <EmptyState>
                  {view === 'pending'
                    ? `Nothing from the ${agent(g.id).label.toLowerCase()} is awaiting a decision in ${scope}.`
                    : `No ${view === 'decided' ? 'decided ' : ''}proposals from the ${agent(g.id).label.toLowerCase()} in ${scope}.`}
                </EmptyState>
              ) : (
                <ProposalTable
                  caption={`${agent(g.id).label}: ${STATUS_LABEL[view].toLowerCase()}, by impact then confidence`}
                  proposals={g.proposals}
                  showAgent={false}
                  showRegion={!region}
                  hrefOf={(id) => query({ p: id })}
                />
              )}
            </Card>
          </div>
        ))}
      </div>
      {open ? <ProposalPanel key={open.proposal.id} data={panelData(open, decisionBlock(persona, open.proposal))} /> : null}
    </>
  );
}
