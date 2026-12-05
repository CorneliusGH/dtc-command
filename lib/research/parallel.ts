// The ONE door to Parallel (CLAUDE.md "Research lane", PRD 12): the only file that imports
// parallel-web or reads PARALLEL_API_KEY, and only scripts/research.ts imports it. No page,
// component, route handler or server action makes a research call.
import Parallel from 'parallel-web';
import { research } from '@/lib/config';

export type ResearchResult = {
  runId: string;
  processor: string;
  /** The JSON output, as the task's schema asked for it. */
  content: Record<string, unknown>;
  /** Parallel's basis: per output field, the reasoning, confidence and cited pages. */
  basis: Array<{ field: string; reasoning: string; confidence: string | null; citations: Array<{ url: string; title: string | null; excerpts: string[] }> }>;
};

/** Whether a run is possible here. The key itself never leaves this file. */
export function researchKeyPresent(): boolean {
  return !!process.env.PARALLEL_API_KEY;
}

let client: Parallel | null = null;
function parallel(): Parallel {
  const apiKey = process.env.PARALLEL_API_KEY;
  if (!apiKey) throw new Error('PARALLEL_API_KEY is not set. Add it to .env.local on this machine.');
  client ??= new Parallel({ apiKey, timeout: research.timeoutMs, maxRetries: research.maxRetries });
  return client;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Run one task to the end: create the run with its JSON output schema, wait for it, return the
 * output and its basis. Throws with a reason in words when the run fails or outlasts the timeout.
 */
export async function runResearchTask(
  task: { id: string; input: string; schema: Record<string, unknown>; processor: string; promptVersion: string },
  onStatus?: (status: string, runId: string) => void,
): Promise<ResearchResult> {
  const api = parallel();
  const run = await api.taskRun.create({
    input: task.input,
    processor: task.processor,
    task_spec: { output_schema: { type: 'json', json_schema: task.schema } },
    metadata: { task: task.id.slice(0, 64), prompt: task.promptVersion },
  });
  onStatus?.(run.status, run.run_id);

  const deadline = Date.now() + research.timeoutMs;
  let state = run;
  while (state.is_active) {
    if (Date.now() > deadline) throw new Error(`run ${run.run_id} was still ${state.status} after ${Math.round(research.timeoutMs / 60_000)} minutes`);
    await sleep(research.pollSeconds * 1000);
    const next = await api.taskRun.retrieve(run.run_id);
    if (next.status !== state.status) onStatus?.(next.status, run.run_id);
    state = next;
  }
  if (state.status !== 'completed') throw new Error(`run ${run.run_id} ended ${state.status}${state.error?.message ? `: ${state.error.message}` : ''}`);

  const result = await api.taskRun.result(run.run_id);
  if (result.output.type !== 'json') throw new Error(`run ${run.run_id} returned ${result.output.type} output, not JSON`);
  return {
    runId: result.run.run_id,
    processor: result.run.processor,
    content: result.output.content,
    basis: result.output.basis.map((b) => ({
      field: b.field,
      reasoning: b.reasoning,
      confidence: b.confidence ?? null,
      citations: (b.citations ?? []).map((c) => ({ url: c.url, title: c.title ?? null, excerpts: c.excerpts ?? [] })),
    })),
  };
}

/** A failure in words, without anything from the request. */
export function researchErrorText(error: unknown): string {
  if (error instanceof Parallel.AuthenticationError) return 'Parallel rejected the key: check PARALLEL_API_KEY in .env.local';
  if (error instanceof Parallel.RateLimitError) return 'Parallel rate limit reached';
  if (error instanceof Parallel.APIConnectionError) return 'Parallel could not be reached';
  if (error instanceof Parallel.APIError) return `Parallel returned an error (${error.status ?? 'no status'}): ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}
