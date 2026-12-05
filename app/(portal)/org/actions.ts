'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { SIGN_IN_PATH } from '@/auth.config';
import { talent } from '@/lib/config';
import { decideRoleFitReview } from '@/lib/data/org';
import { getPersona } from '@/lib/persona';

export type OutcomeState = { error?: string };

const NOTE_MAX = 2000;

/**
 * A leader records the outcome of a role-fit review. The outcome and the note are both
 * required and neither has a default: the person chooses. This decides the talent_review
 * proposal and writes an AuditEvent; it changes nobody's role or pay.
 */
export async function recordRoleFitOutcome(_prev: OutcomeState, formData: FormData): Promise<OutcomeState> {
  const session = await auth();
  if (!session?.user) redirect(SIGN_IN_PATH);
  const persona = await getPersona();
  // An individual contributor does not decide a colleague's review.
  if (persona.staffName) return { error: `An outcome is recorded by the ${talent.roleFitReview.decidedBy}.` };

  const text = (key: string) => {
    const v = formData.get(key);
    return typeof v === 'string' ? v.trim() : '';
  };
  const proposalId = text('proposalId');
  const outcome = text('outcome');
  const note = text('note');
  if (!talent.roleFitReview.outcomes.includes(outcome)) return { error: 'Choose an outcome.' };
  if (!note) return { error: 'Write a note: an outcome is not recorded without one.' };
  if (note.length > NOTE_MAX) return { error: 'The note is too long.' };

  const recorded = await decideRoleFitReview({
    proposalId,
    outcome,
    note,
    decidedBy: persona.name,
    actor: session.user.email ?? 'unknown',
    persona: persona.id,
  });
  if (!recorded) return { error: 'This review already has an outcome, or is no longer open.' };

  revalidatePath('/org');
  return {};
}
