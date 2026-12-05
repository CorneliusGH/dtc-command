// Reads the recordings `npm run research` wrote (PRD 12). Read only: nothing here calls the web
// or writes a file. A task with no recording is reported as missing, never filled in.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { assumptions, kpis, research, world, type AssumptionItem } from '@/lib/config';
import { daysBetween } from '@/lib/dates';
import { recordingSchema, watchTaskId, type Recording, type SignalRecording, type WatchRecording } from '@/lib/research/tasks';

const DIR = path.join(process.cwd(), 'research', 'recordings');

/** The recording for a task, or null when there is none or the file is not a valid recording. */
export function readRecording(taskId: string): Recording | null {
  if (!/^[A-Z0-9-]+$/.test(taskId)) return null;
  const file = path.join(DIR, `${taskId}.json`);
  if (!existsSync(file)) return null;
  try {
    const parsed = recordingSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    return parsed.success && parsed.data.taskId === taskId ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Older than the policy allows against "today" (world.asOf), or recorded under an earlier prompt version. */
export function isStale(r: Recording): boolean {
  return daysBetween(r.recordedDate, world.asOf) > research.staleAfterDays || r.promptVersion !== research.promptVersion;
}

/** Where a linked ID leads: a register entry or a KPI bridge row. */
export function linkTarget(id: string): { id: string; href: string; title: string } {
  const row = kpis.bridge.find((b) => b.id === id);
  if (row) return { id, href: `/kpi-bridge#${id}`, title: `KPI bridge: ${row.legacy.name} to ${row.direct.name}` };
  const entry = assumptions.groups.flatMap((g) => g.items).find((a) => a.id === id);
  return { id, href: `/assumptions#${id}`, title: entry ? entry.label : id };
}

/** The distinct pages a recording cites, across its items and its basis. */
export function sourcesOf(r: Recording): Array<{ url: string; title: string | null }> {
  const seen = new Map<string, string | null>();
  for (const c of r.citations) for (const s of c.sources) if (!seen.has(s.url) || (!seen.get(s.url) && s.title)) seen.set(s.url, s.title);
  for (const i of r.output.items) if (!seen.has(i.sourceUrl)) seen.set(i.sourceUrl, null);
  return [...seen].filter(([url]) => /^https?:\/\//.test(url)).map(([url, title]) => ({ url, title }));
}

export type Signal = {
  id: string;
  topic: string;
  links: Array<ReturnType<typeof linkTarget>>;
  recording: SignalRecording | null;
  stale: boolean;
};

/** Every signal in config order, each with its recording or null. */
export function listSignals(): Signal[] {
  return research.tasks.signals.map((s) => {
    const r = readRecording(s.id);
    const recording = r?.kind === 'signal' ? r : null;
    return { id: s.id, topic: s.topic, links: s.links.map(linkTarget), recording, stale: recording ? isStale(recording) : false };
  });
}

/** Signals that bear on a register entry or KPI bridge row. */
export function signalsFor(id: string): Signal[] {
  return listSignals().filter((s) => s.links.some((l) => l.id === id));
}

export type Watch = { entry: AssumptionItem; recording: WatchRecording | null; stale: boolean };

/** One row per watched register entry (the FCT group), each with its recorded check or null. */
export function listWatch(): Watch[] {
  return assumptions.groups
    .filter((g) => research.tasks.assumptionWatch.groups.includes(g.id))
    .flatMap((g) => g.items)
    .map((entry) => {
      const r = readRecording(watchTaskId(entry.id));
      const recording = r?.kind === 'assumption_watch' ? r : null;
      return { entry, recording, stale: recording ? isStale(recording) : false };
    });
}

export const MISSING = 'Not recorded yet: run npm run research';
