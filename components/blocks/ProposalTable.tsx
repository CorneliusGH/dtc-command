import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { regionById } from '@/lib/config';
import type { ProposalRow } from '@/lib/data/proposals';
import { formatDate } from '@/lib/dates';
import { usdBare } from '@/lib/format';
import { agent, confidence, proposalStatus } from '@/lib/labels';

/** Agent proposals as a table. Proposals are read here; a person decides them in the agent console. */
export function ProposalTable({ caption, proposals, showRegion = true, empty }: { caption: string; proposals: ProposalRow[]; showRegion?: boolean; empty?: string }) {
  return (
    <DataTable
      caption={caption}
      empty={empty ?? 'No proposals.'}
      columns={[
        { key: 'id', header: 'ID', mono: true },
        { key: 'agent', header: 'Agent' },
        { key: 'title', header: 'Proposal' },
        ...(showRegion ? [{ key: 'region', header: 'Region' }] : []),
        { key: 'impact', header: 'Impact (USD)', align: 'right' as const, sortable: true },
        { key: 'confidence', header: 'Confidence' },
        { key: 'status', header: 'Status' },
      ]}
      rows={proposals.map((p) => {
        const st = proposalStatus(p.status);
        const cf = confidence(p.confidence);
        return {
          id: p.id,
          cells: {
            id: p.id,
            agent: <span className="whitespace-nowrap">{agent(p.agent).label}</span>,
            title: (
              <Link href="/agents" className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink">
                {p.title}
              </Link>
            ),
            region: p.regionId ? (regionById(p.regionId)?.name ?? p.regionId) : 'National',
            impact: p.impactUsd === null ? <span className="text-ink-3">Not stated</span> : usdBare(p.impactUsd),
            confidence: <Badge tone={cf.tone}>{cf.label}</Badge>,
            status: (
              <span className="inline-flex flex-col items-start gap-0.5">
                <Badge tone={st.tone}>{st.label}</Badge>
                {p.decidedBy && p.decidedAt ? <span className="text-xs whitespace-nowrap text-ink-3">{`${p.decidedBy}, ${formatDate(p.decidedAt)}`}</span> : null}
              </span>
            ),
          },
          sort: { impact: p.impactUsd },
        };
      })}
    />
  );
}
