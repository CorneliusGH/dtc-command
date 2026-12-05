import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Clamp } from '@/components/ui/Clamp';
import { formatDate } from '@/lib/dates';
import { MISSING, sourcesOf, type Signal } from '@/lib/research/read';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const link = 'text-ink underline decoration-line-strong underline-offset-2';
const when = (v: string) => (ISO_DAY.test(v) ? formatDate(v) : v);
const isWeb = (url: string) => /^https?:\/\//.test(url);

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** "recorded Dec 5, 2026", with "stale" when the recording is older than the policy allows. */
export function Recorded({ date, stale }: { date: string; stale: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 whitespace-nowrap">
      <span>{`recorded ${formatDate(date)}`}</span>
      {stale ? <Badge tone="warn">stale</Badge> : null}
    </span>
  );
}

/** The register entries and KPI rows a signal bears on, as linked ID chips. */
export function BearsOn({ links }: { links: Signal['links'] }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {links.map((l) => (
        <Link key={l.id} href={l.href} title={l.title} className="rounded-sm">
          <Badge mono>{l.id}</Badge>
        </Link>
      ))}
    </span>
  );
}

/** One market signal (PRD 12.1): the recorded answer, its dated items with their sources, and what it bears on. */
export function SignalCard({ signal }: { signal: Signal }) {
  const r = signal.recording;
  return (
    <div id={signal.id} className="scroll-mt-4">
      <Card title={signal.topic} aside={<span className="font-mono text-xs">{signal.id}</span>}>
        {!r ? (
          <p className="text-sm text-ink-3">{MISSING}</p>
        ) : (
          <div className="space-y-3">
            <Clamp noun="answer">{r.output.answer}</Clamp>
            {r.output.items.length ? (
              <ul className="divide-y divide-line border-y border-line">
                {r.output.items.map((it, i) => (
                  <li key={i} className="grid grid-cols-1 gap-x-3 gap-y-0.5 py-2 text-sm sm:grid-cols-[6.5rem_minmax(0,1fr)]">
                    <span className="whitespace-nowrap text-ink-3 tabular-nums">{when(it.date)}</span>
                    <span className="min-w-0">
                      <span className="text-ink">{it.statement}</span>{' '}
                      {isWeb(it.sourceUrl) ? (
                        <a href={it.sourceUrl} target="_blank" rel="noreferrer noopener" className={`text-xs whitespace-nowrap ${link}`}>
                          {hostOf(it.sourceUrl)}
                        </a>
                      ) : (
                        <span className="text-xs text-ink-3">No source link</span>
                      )}
                      {it.excerpt ? <span className="mt-0.5 block text-xs text-ink-3">{`“${it.excerpt}”`}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {r.output.unresolved.length ? (
              <div className="text-sm">
                <p className="text-xs font-semibold tracking-wide text-ink-3 uppercase">Not established</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink-2">
                  {r.output.unresolved.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-ink-3">
              <span className="flex flex-wrap items-center gap-1.5">
                <span>Bears on</span>
                <BearsOn links={signal.links} />
              </span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{`${sourcesOf(r).length} cited pages`}</span>
                <Recorded date={r.recordedDate} stale={signal.stale} />
              </span>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
