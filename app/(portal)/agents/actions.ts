'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { auth } from '@/auth';
import { SIGN_IN_PATH } from '@/auth.config';
import { portal } from '@/lib/config';
import { decideProposal } from '@/lib/data/proposals';
import { getPersona } from '@/lib/persona';

const NOTE_MAX = 2000;
const input = z.strictObject({
  proposalId: z.string().regex(/^AP-\d+$/),
  decision: z.enum(['approve', 'reject']),
  reason: z.string().max(40).optional(),
  note: z.string().max(NOTE_MAX).optional(),
  drafts: z
    .array(z.strictObject({ clientId: z.string().max(20), message: z.string().min(1).max(portal.clienteling.draftMaxChars) }))
    .max(200)
    .optional(),
});

export type DecideState = { ok: true; message: string } | { ok: false; error: string };

/**
 * A person approves or rejects one proposal. The session and the persona are re-checked here;
 * the decision, its downstream change and its AuditEvent are written together. There is no
 * other way for a proposal to leave "awaiting a decision".
 */
export async function decideProposalAction(raw: unknown): Promise<DecideState> {
  const session = await auth();
  if (!session?.user) redirect(SIGN_IN_PATH);
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'This decision could not be read. Check the note and the drafts, then try again.' };
  const persona = await getPersona();
  const result = await decideProposal({
    ...parsed.data,
    note: parsed.data.note?.trim(),
    decidedBy: persona.name,
    actor: session.user.email ?? 'unknown',
    persona,
  });
  if (!result.ok) return result;
  for (const path of ['/agents', '/audit', '/', '/team', '/transition', '/clienteling', '/org']) revalidatePath(path);
  if (parsed.data.decision === 'reject') return { ok: true, message: 'Rejected. The reason is in the audit trail.' };
  return {
    ok: true,
    message: result.logged > 0 ? `Approved. ${result.logged} ${result.logged === 1 ? 'draft' : 'drafts'} logged; nothing was sent.` : 'Approved. The decision is in the audit trail.',
  };
}
