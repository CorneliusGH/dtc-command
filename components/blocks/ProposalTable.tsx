import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { regionById } from '@/lib/config';
import { decidedLine, reviewOutcome, type ProposalRow } from '@/lib/data/proposals';
import { usdBare } from '@/lib/format';
import { agent, confidence, proposalStatus, rejectReason, roleFitOutcome } from '@/lib/labels';

type Props = {
  caption: string;
  proposals: ProposalRow[];
  showRegion?: boolean;
  showAgent?: boolean;
  empty?: string;
  /** Where a proposal's title leads: its detail panel in the agent console unless the page says otherwise. */
  hrefOf?: (id: string) => string;
};

/** A proposal's status with its outcome or reason: "Decided · Continue coaching 90 days", "Rejected · Wrong timing". */
export function statusText(p: ProposalRow): string {
  const st = proposalStatus(p.status).label;
  const outcome = reviewOutcome(p);
  if (outcome) return `${st} · ${roleFitOutcome(outcome).label}`;
  return p.status === 'rejected' && p.reason ? `${st} · ${rejectReason(p.reason).label}` : st;
}

/** Agent proposals as a table. Proposals are read here; a person decides them in the agent console. */
export function ProposalTable({ caption, proposals, showRegion = true, showAgent = true, empty, hrefOf = (id) => `/agents?status=all&p=${id}` }: Props) {
  return (
    <DataTable
      caption={caption}
      empty={empty ?? 'No proposals.'}
      columns={[
        { key: 'id', header: 'ID', mono: true },
        ...(showAgent ? [{ key: 'agent', header: 'Agent' }] : []),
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
              <Link href={hrefOf(p.id)} scroll={false} className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink">
                {p.title}
              </Link>
            ),
            region: p.regionId ? (regionById(p.regionId)?.name ?? p.regionId) : 'National',
            impact: p.impactUsd === null ? <span className="text-ink-3">Not stated</span> : usdBare(p.impactUsd),
            confidence: <Badge tone={cf.tone}>{cf.label}</Badge>,
            status: (
              <span className="inline-flex flex-col items-start gap-0.5">
                <Badge tone={st.tone}>{statusText(p)}</Badge>
                {decidedLine(p) ? <span className="text-xs whitespace-nowrap text-ink-3">{decidedLine(p)}</span> : null}
              </span>
            ),
          },
          sort: { impact: p.impactUsd },
        };
      })}
    />
  );
}
