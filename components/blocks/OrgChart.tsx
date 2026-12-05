import Link from 'next/link';
import { momentumText } from '@/components/blocks/TrackStatus';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import type { TeamMember } from '@/lib/data/team';
import { role, trackStatus } from '@/lib/labels';

/** One person on the chart: name, was → now, track status as text and the direction of momentum. Opens the person page. */
export function PersonCard({ member, quiet }: { member: TeamMember; quiet?: boolean }) {
  const now = member.talent.current;
  const st = now ? trackStatus(now.status) : null;
  return (
    <Link
      href={`/team/${member.id}`}
      className={cn(
        'block rounded-md border border-line px-2.5 py-2 hover:border-line-strong hover:bg-surface-2',
        quiet ? 'border-dashed bg-surface-2' : 'bg-surface shadow-sm',
      )}
    >
      <span className={cn('block text-sm font-semibold', quiet ? 'text-ink-2' : 'text-ink')}>{member.name}</span>
      <span className="block text-xs text-ink-3">
        {`${role(member.legacyRole).label} → `}
        <span className="text-ink-2">{role(member.newRole).label}</span>
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {st ? <Badge tone={st.tone}>{st.label}</Badge> : <span className="text-xs text-ink-3">Not yet reviewed</span>}
        {now ? <span className="text-xs whitespace-nowrap text-ink-2">{momentumText(member.momentumChange)}</span> : null}
      </span>
    </Link>
  );
}

export type OrgChartRegion = {
  id: string;
  name: string;
  /** One line under the region name: the wave and where it stands. */
  note: string;
  lead: TeamMember | null;
  /** False when the lead is shown only to hold the column together under a filter. */
  leadMatches: boolean;
  members: TeamMember[];
};

/** The organization as a tree: the VP, the regional leads under them, each lead's team under the lead. */
export function OrgChart({ head, regions }: { head: { name: string; label: string }; regions: OrgChartRegion[] }) {
  return (
    <div>
      <div className="mx-auto w-full max-w-64 rounded-md border border-line-strong bg-surface-2 px-2.5 py-2 text-center">
        <p className="text-sm font-semibold text-ink">{head.name}</p>
        <p className="text-xs text-ink-2">{head.label}</p>
      </div>
      <div aria-hidden="true" className="mx-auto h-4 w-px bg-line-strong" />
      <ul className="grid grid-cols-1 gap-x-3 gap-y-5 border-t border-line-strong pt-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {regions.map((r) => (
          <li key={r.id} className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">{r.name}</p>
            <p className="mb-1.5 text-xs text-ink-3">{r.note}</p>
            {r.lead ? <PersonCard member={r.lead} quiet={!r.leadMatches} /> : null}
            {r.members.length ? (
              <ul className="mt-2 ml-2 space-y-2 border-l border-line-strong pl-2.5">
                {r.members.map((m) => (
                  <li key={m.id}>
                    <PersonCard member={m} />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
