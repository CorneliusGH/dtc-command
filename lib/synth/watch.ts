// Assumption watch (PRD 12.2): a recorded check that says a public fact changed, or cannot be
// confirmed, becomes a pending proposal. The proposal is built from the recording alone and
// touches no seeded figure: the synthetic world does not change because a recording did.
// Nothing here edits config/assumptions.json; a person does that after reading the proposal.
import type { Prisma } from '@prisma/client';
import { world } from '@/lib/config';
import { nyDate } from '@/lib/dates';
import { listWatch } from '@/lib/research/read';

export const ASSUMPTION_WATCH = 'assumption_watch';

/** Proposals for the watched entries whose recording does not say "holds", numbered after `startAt`. */
export function buildWatchProposals(startAt: number): Prisma.AgentProposalCreateManyInput[] {
  const today = nyDate(world.asOf);
  return listWatch()
    .filter((w) => w.recording && w.recording.output.verdict !== 'holds')
    .map((w, i) => {
      const r = w.recording!;
      const changed = r.output.verdict === 'changed';
      const recorded = new Date(r.recordedAt);
      const confidence = r.citations.find((c) => c.field === 'verdict')?.confidence ?? 'medium';
      return {
        id: `AP-${String(startAt + i + 1).padStart(4, '0')}`,
        agent: ASSUMPTION_WATCH,
        title: changed ? `${w.entry.id} ${w.entry.label}: current sources state a different fact` : `${w.entry.id} ${w.entry.label}: current sources do not confirm it`,
        summary: r.output.answer,
        rationale: changed
          ? `The register states this as a public fact. Approving accepts that ${w.entry.id} needs an update; a person then edits config/assumptions.json.`
          : `The register states this as a public fact, and the recorded check could not confirm it. Approving accepts that ${w.entry.id} needs a new source or a rewrite; a person then edits config/assumptions.json.`,
        payload: {
          entry: { id: w.entry.id, label: w.entry.label, statement: w.entry.value ?? '', source: w.entry.source ?? null, sourceAsOf: w.entry.asOf ?? null },
          check: { verdict: r.output.verdict, currentStatement: r.output.currentStatement, latestFact: r.output.asOfDate, recorded: r.recordedDate, runId: r.runId, processor: r.processor, promptVersion: r.promptVersion },
          sources: r.output.items.map((it) => ({ date: it.date, statement: it.statement, source: it.sourceUrl, excerpt: it.excerpt })),
          unresolved: r.output.unresolved,
        },
        impactUsd: null,
        confidence: ['high', 'medium', 'low'].includes(confidence) ? confidence : 'medium',
        // "Today" in the world is world.asOf: a recording made after it is listed as created today.
        createdAt: recorded.getTime() > today.getTime() ? today : recorded,
        status: 'pending',
      };
    });
}
