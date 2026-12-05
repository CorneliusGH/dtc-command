// The research lane's task list (PRD 12): what is asked, the JSON shape every answer must take,
// and the shape of a recording. Pure: no network, no key, no file access. scripts/research.ts
// runs these through lib/research/parallel.ts; lib/research/read.ts reads what was recorded.
import { z } from 'zod';
import { assumptions, research, type AssumptionItem } from '@/lib/config';

export type ResearchKind = 'signal' | 'assumption_watch';
export const WATCH_PREFIX = 'WATCH-';
export const watchTaskId = (assumptionId: string) => `${WATCH_PREFIX}${assumptionId}`;

export type ResearchTask = {
  id: string;
  kind: ResearchKind;
  topic: string;
  question: string;
  /** Register entries and KPI bridge rows the answer bears on. */
  links: string[];
  processor: string;
  /** The full text sent as the task input. */
  input: string;
  /** JSON Schema for the task output. */
  schema: Record<string, unknown>;
};

// ---------- output shape: every item carries its own source ----------
const itemSchema = {
  type: 'object',
  description: 'One dated fact with the page that states it.',
  properties: {
    statement: { type: 'string', description: 'The fact, in one plain sentence.' },
    date: { type: 'string', description: 'The date the fact refers to: YYYY-MM-DD, or YYYY-MM or YYYY when the source gives no more.' },
    sourceUrl: { type: 'string', description: 'The full URL of the page that states this fact.' },
    excerpt: { type: 'string', description: 'A short verbatim excerpt from that page that supports the fact, at most 25 words.' },
  },
  required: ['statement', 'date', 'sourceUrl', 'excerpt'],
  additionalProperties: false,
};
const common = {
  asOfDate: { type: 'string', description: 'The date of the most recent fact used, YYYY-MM-DD.' },
  items: { type: 'array', description: 'The dated facts behind the answer, most recent first, at most 8.', items: itemSchema },
  unresolved: { type: 'array', description: 'What could not be established from sources, one short sentence each. Empty when nothing is open.', items: { type: 'string' } },
};
const signalSchema = {
  type: 'object',
  properties: { answer: { type: 'string', description: 'The finding in at most two sentences, stating figures and dates.' }, ...common },
  required: ['answer', 'asOfDate', 'items', 'unresolved'],
  additionalProperties: false,
};
export const WATCH_VERDICTS = ['holds', 'changed', 'cannot_confirm'] as const;
const watchSchema = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: [...WATCH_VERDICTS], description: 'holds: current sources still support the statement. changed: current sources show a different fact. cannot_confirm: sources neither support nor contradict it.' },
    answer: { type: 'string', description: 'Why, in at most two sentences, stating figures and dates.' },
    currentStatement: { type: 'string', description: 'The fact as it stands today, in one sentence. Repeat the original statement when it holds.' },
    ...common,
  },
  required: ['verdict', 'answer', 'currentStatement', 'asOfDate', 'items', 'unresolved'],
  additionalProperties: false,
};

const RULES =
  'Use dated, primary or reputable published sources. Every item must give the date the fact refers to, the URL of the page that states it and a short verbatim excerpt from that page. Do not estimate or infer a figure no source states; put what you could not establish in "unresolved".';

const processorFor = (id: string) => research.processorEscalations[id] ?? research.processorDefault;

/** Every task, signals first, then one watch task per register entry in the watched groups. `today` is the day the run is made. */
export function researchTasks(today: string): ResearchTask[] {
  const signals: ResearchTask[] = research.tasks.signals.map((s) => ({
    id: s.id,
    kind: 'signal',
    topic: s.topic,
    question: s.question,
    links: s.links,
    processor: processorFor(s.id),
    input: `${s.question}\n\nToday is ${today}. ${RULES}`,
    schema: signalSchema,
  }));
  const watched: AssumptionItem[] = assumptions.groups.filter((g) => research.tasks.assumptionWatch.groups.includes(g.id)).flatMap((g) => g.items);
  const watch: ResearchTask[] = watched.map((a) => {
    const question = research.tasks.assumptionWatch.question
      .replace('{value}', a.value ?? '')
      .replace('{source}', a.source ?? 'no source on file')
      .replace('{asOf}', a.asOf ?? 'an unstated date');
    return {
      id: watchTaskId(a.id),
      kind: 'assumption_watch',
      topic: `${a.id} ${a.label}`,
      question,
      links: [a.id],
      processor: processorFor(watchTaskId(a.id)),
      input: `${question}\n\nToday is ${today}. ${RULES}`,
      schema: watchSchema,
    };
  });
  return [...signals, ...watch];
}

// ---------- a recording: what `npm run research` writes, one file per task ----------
const item = z.object({ statement: z.string(), date: z.string(), sourceUrl: z.string(), excerpt: z.string() });
const base = { asOfDate: z.string(), items: z.array(item), unresolved: z.array(z.string()) };
export const signalOutput = z.object({ answer: z.string(), ...base });
export const watchOutput = z.object({ verdict: z.enum(WATCH_VERDICTS), answer: z.string(), currentStatement: z.string(), ...base });
export const outputFor = (kind: ResearchKind) => (kind === 'signal' ? signalOutput : watchOutput);

const citation = z.object({
  /** The output field the sources support: "answer", "items.0". */
  field: z.string(),
  confidence: z.string().nullable(),
  reasoning: z.string(),
  sources: z.array(z.object({ url: z.string(), title: z.string().nullable(), excerpts: z.array(z.string()) })),
});
const meta = {
  taskId: z.string(),
  topic: z.string(),
  question: z.string(),
  links: z.array(z.string()),
  provider: z.string(),
  runId: z.string(),
  processor: z.string(),
  promptVersion: z.string(),
  /** The day the run was made, YYYY-MM-DD in New York, and the instant. */
  recordedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  recordedAt: z.string(),
  input: z.string(),
  citations: z.array(citation),
};
export const recordingSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('signal'), ...meta, output: signalOutput }),
  z.object({ kind: z.literal('assumption_watch'), ...meta, output: watchOutput }),
]);
export type Recording = z.infer<typeof recordingSchema>;
export type SignalRecording = Extract<Recording, { kind: 'signal' }>;
export type WatchRecording = Extract<Recording, { kind: 'assumption_watch' }>;
export type ResearchItem = z.infer<typeof item>;
