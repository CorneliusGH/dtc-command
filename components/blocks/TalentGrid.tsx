import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import { regionById, talent } from '@/lib/config';
import type { TeamMember } from '@/lib/data/team';
import { count } from '@/lib/format';
import { role, trackStatus } from '@/lib/labels';
import type { Band, TrackStatus } from '@/lib/talent';

const ROWS: Band[] = ['high', 'mid', 'low']; // momentum, high to low
const COLS: Band[] = ['low', 'mid', 'high']; // performance, low to high
const BAND_LABEL: Record<Band, string> = { low: 'Low', mid: 'Mid', high: 'High' };
const DOT: Record<TrackStatus, string> = { on_track: 'bg-ok', watch: 'bg-warn', off_track: 'bg-bad' };
// The name opens toward the middle of the grid, so it never leaves the card at the edges.
const TIP: Record<Band, string> = { low: 'left-0', mid: 'left-1/2 -translate-x-1/2', high: 'right-0' };

/** "under 60", "60 to under 90", "90 and over", from the band floors in config/talent.json. */
function bandRange(b: Band, bands: { mid: number; high: number }): string {
  if (b === 'low') return `under ${count(bands.mid)}`;
  if (b === 'mid') return `${count(bands.mid)} to under ${count(bands.high)}`;
  return `${count(bands.high)} and over`;
}

function statusOf(cell: string): TrackStatus {
  return (Object.keys(talent.trackStatus) as TrackStatus[]).find((s) => talent.trackStatus[s].includes(cell)) ?? 'watch';
}

/**
 * The 3x3 talent grid: performance in the new model across, transition momentum down.
 * Cell names and the status each cell maps to come from config/talent.json. One dot per
 * person; the name shows on hover or focus and the dot opens the person page.
 */
export function TalentGrid({ people, caption }: { people: TeamMember[]; caption: string }) {
  const placed = people.filter((p) => p.talent.current);
  return (
    <table className="w-full table-fixed border-collapse text-sm">
      <caption className="sr-only">{caption}</caption>
      <colgroup>
        <col className="w-20 sm:w-24" />
        <col />
        <col />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" className="px-1 pb-1.5 text-left align-bottom text-xs font-medium text-ink-3">
            <span className="sr-only">{talent.momentum.label}</span>
          </th>
          {COLS.map((c) => (
            <th key={c} scope="col" className="px-1 pb-1.5 text-left align-bottom text-xs font-semibold text-ink-2">
              {c === 'low' ? <span className="block font-medium text-ink-3">{`${talent.performance.label} →`}</span> : null}
              {BAND_LABEL[c]}
              <span className="block font-normal text-ink-3 tabular-nums">{bandRange(c, talent.performance.bands)}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ROWS.map((r) => (
          <tr key={r}>
            <th scope="row" className="py-2 pr-1.5 text-left align-top text-xs font-semibold text-ink-2">
              {r === 'high' ? <span className="block font-medium text-ink-3">{`${talent.momentum.label} ↓`}</span> : null}
              {BAND_LABEL[r]}
              <span className="block font-normal text-ink-3 tabular-nums">{bandRange(r, talent.momentum.bands)}</span>
            </th>
            {COLS.map((c) => {
              const name = talent.grid.cells[`${r}-${c}`] ?? `${r}-${c}`;
              const status = statusOf(name);
              const st = trackStatus(status);
              const here = placed.filter((p) => p.talent.current!.momentumBand === r && p.talent.current!.performanceBand === c);
              return (
                <td key={c} className="h-28 border border-line bg-surface-2 p-2 align-top">
                  <p className="text-xs font-semibold text-ink">{name}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    <span className="text-xs text-ink-2 tabular-nums">{count(here.length)}</span>
                  </p>
                  {here.length ? (
                    <ul className="mt-1.5 -ml-1.5 flex flex-wrap">
                      {here.map((p) => {
                        const label = `${p.name}, ${role(p.newRole).label}, ${regionById(p.regionId)?.name ?? p.regionId}: ${name}, ${st.label}`;
                        return (
                          <li key={p.id}>
                            <Link href={`/team/${p.id}`} aria-label={label} className="group relative flex size-6 items-center justify-center rounded-sm">
                              <span aria-hidden="true" className={cn('size-3 rounded-full group-hover:outline-2 group-hover:outline-offset-1 group-hover:outline-ink', DOT[status])} />
                              <span
                                aria-hidden="true"
                                className={cn(
                                  'pointer-events-none absolute bottom-full z-10 mb-0.5 hidden rounded-sm bg-bar px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-bar-ink shadow-lg group-hover:block group-focus-visible:block',
                                  TIP[c],
                                )}
                              >
                                {p.name}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
