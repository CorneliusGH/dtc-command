// npm run research: the research lane (PRD 12). LOCAL ONLY. Runs the tasks in config/research.json
// through Parallel and writes one recording per task to research/recordings/. This script is the
// only writer of that folder, and lib/research/parallel.ts is the only door to the live web.
//   npm run research                      run every task
//   npm run research -- --dry-run         list the tasks, make no call, write nothing
//   npm run research -- --only SIG-TARIFF run named tasks (repeat the flag or separate with commas)
import './_env';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { research } from '@/lib/config';
import { researchErrorText, researchKeyPresent, runResearchTask } from '@/lib/research/parallel';
import { outputFor, recordingSchema, researchTasks, type ResearchTask } from '@/lib/research/tasks';

const DIR = path.join(process.cwd(), 'research', 'recordings');
const fileOf = (id: string) => path.join(DIR, `${id}.json`);

/** The day of the run in New York: the recording's date. The web is live, so this is the real clock. */
function today(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function recordedOn(id: string): string | null {
  if (!existsSync(fileOf(id))) return null;
  try {
    const r = JSON.parse(readFileSync(fileOf(id), 'utf8')) as { recordedDate?: string; promptVersion?: string };
    return `${r.recordedDate ?? 'undated'} (${r.promptVersion ?? '?'})`;
  } catch {
    return 'unreadable';
  }
}

async function main() {
  if (process.env.VERCEL) {
    console.error('npm run research is local only: it refuses to run on Vercel. The hosted demo reads committed recordings.');
    process.exit(1);
  }
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const only = args.flatMap((a, i) => (a === '--only' ? (args[i + 1] ?? '').split(',') : a.startsWith('--only=') ? a.slice(7).split(',') : [])).map((s) => s.trim()).filter(Boolean);
  const unknownFlag = args.find((a, i) => a.startsWith('--') && a !== '--dry-run' && a !== '--only' && !a.startsWith('--only=') && args[i - 1] !== '--only');
  if (unknownFlag) throw new Error(`Unknown option ${unknownFlag}. Use --dry-run or --only <id>.`);

  const all = researchTasks(today(new Date()));
  const unknown = only.filter((id) => !all.some((t) => t.id === id));
  if (unknown.length) throw new Error(`No task called ${unknown.join(', ')}. Tasks: ${all.map((t) => t.id).join(', ')}`);
  const tasks = only.length ? all.filter((t) => only.includes(t.id)) : all;

  console.log(`${research.provider} · prompt version ${research.promptVersion} · ${tasks.length} of ${all.length} tasks · ${research.concurrency} at a time`);
  if (dryRun) {
    console.log('\nDry run: no call is made and nothing is written.\n');
    for (const t of tasks) {
      console.log(`${t.id.padEnd(16)} ${t.kind.padEnd(17)} ${t.processor.padEnd(6)} recorded: ${recordedOn(t.id) ?? 'not yet'}`);
      console.log(`${' '.repeat(16)} ${t.question.length > 150 ? `${t.question.slice(0, 150)}…` : t.question}`);
    }
    console.log(`\n${tasks.length} tasks would run. Recordings go to research/recordings/<id>.json.`);
    return;
  }
  if (!researchKeyPresent()) throw new Error('PARALLEL_API_KEY is not set. Add it to .env.local on this machine, then run npm run research again.');
  mkdirSync(DIR, { recursive: true });

  const started = Date.now();
  const secs = (from: number) => `${Math.round((Date.now() - from) / 1000)}s`;
  const failures: Array<{ id: string; why: string }> = [];
  let done = 0;

  async function runOne(t: ResearchTask) {
    const t0 = Date.now();
    try {
      const result = await runResearchTask({ id: t.id, input: t.input, schema: t.schema, processor: t.processor, promptVersion: research.promptVersion }, (status, runId) => {
        if (status === 'queued' || status === 'running') console.log(`  ${t.id.padEnd(16)} ${status} (${runId})`);
      });
      const output = outputFor(t.kind).safeParse(result.content);
      if (!output.success) throw new Error(`the output did not match the schema asked for (${output.error.issues[0]?.path.join('.') ?? ''}: ${output.error.issues[0]?.message ?? ''})`);
      const now = new Date();
      const recording = recordingSchema.parse({
        kind: t.kind,
        taskId: t.id,
        topic: t.topic,
        question: t.question,
        links: t.links,
        provider: research.provider,
        runId: result.runId,
        processor: result.processor,
        promptVersion: research.promptVersion,
        recordedDate: today(now),
        recordedAt: now.toISOString(),
        input: t.input,
        output: output.data,
        citations: result.basis.map((b) => ({ field: b.field, confidence: b.confidence, reasoning: b.reasoning, sources: b.citations })),
      });
      writeFileSync(fileOf(t.id), `${JSON.stringify(recording, null, 2)}\n`, 'utf8');
      const sources = new Set(recording.citations.flatMap((c) => c.sources.map((s) => s.url)));
      const verdict = recording.kind === 'assumption_watch' ? ` · ${recording.output.verdict}` : '';
      console.log(`[${++done}/${tasks.length}] ${t.id.padEnd(16)} recorded in ${secs(t0)}${verdict} · ${recording.output.items.length} items · ${sources.size} cited pages · ${recording.output.unresolved.length} unresolved`);
    } catch (error) {
      const why = researchErrorText(error);
      failures.push({ id: t.id, why });
      console.log(`[${++done}/${tasks.length}] ${t.id.padEnd(16)} FAILED after ${secs(t0)}: ${why}`);
    }
  }

  // A small pool: `concurrency` runs in flight, the next starts as one finishes.
  const queue = [...tasks];
  await Promise.all(
    Array.from({ length: Math.min(research.concurrency, queue.length) }, async () => {
      for (let t = queue.shift(); t; t = queue.shift()) await runOne(t);
    }),
  );

  console.log(`\n${tasks.length - failures.length} recorded, ${failures.length} failed, in ${secs(started)}.`);
  if (failures.length) {
    for (const f of failures) console.log(`  ${f.id}: ${f.why}`);
    console.log(`Run again with: npm run research -- --only ${failures.map((f) => f.id).join(',')}`);
    process.exit(1);
  }
  console.log('Next: npm run seed (it reads the assumption-watch recordings), then commit research/recordings/.');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
