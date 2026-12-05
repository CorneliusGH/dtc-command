'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { auth } from '@/auth';
import { SIGN_IN_PATH } from '@/auth.config';
import { portal } from '@/lib/config';
import { CLIENT_VIEWS, draftOutreach, logOutreachDrafts, type OutreachDraft } from '@/lib/data/clients';
import { getStaffByName } from '@/lib/data/staff';
import { getPersona } from '@/lib/persona';

const cfg = portal.clienteling;
const id = z.string().min(1).max(40);
const view = z.enum(CLIENT_VIEWS).optional();

const draftRequest = z.object({
  advisorId: id,
  clientIds: z.array(id).min(1).max(cfg.draftMaxOwners),
  view,
});
const logRequest = z.object({
  advisorId: id,
  items: z
    .array(z.object({ clientId: id, message: z.string().trim().min(1).max(cfg.draftMaxChars) }))
    .min(1)
    .max(cfg.draftMaxOwners),
  view,
});

export type DraftResult = { drafts?: OutreachDraft[]; error?: string };
export type LogResult = { logged?: number; error?: string };

/** Ask the outreach agent to draft a message per selected owner. Reads only: a draft is not stored until a person approves it. */
export async function requestDrafts(input: z.input<typeof draftRequest>): Promise<DraftResult> {
  const session = await auth();
  if (!session?.user) redirect(SIGN_IN_PATH);
  const parsed = draftRequest.safeParse(input);
  if (!parsed.success) return { error: `Select between 1 and ${cfg.draftMaxOwners} owners.` };
  const drafts = await draftOutreach(parsed.data.advisorId, parsed.data.clientIds, parsed.data.view);
  if (drafts.length === 0) return { error: 'None of the selected owners can be contacted.' };
  return { drafts };
}

/**
 * Approve-and-log. The advisor approves their own outreach: the persona in force must be the
 * advisor whose book this is. Each approved draft becomes an Activity and an AuditEvent.
 * Nothing is sent: there is no send path in this app.
 */
export async function approveAndLogDrafts(input: z.input<typeof logRequest>): Promise<LogResult> {
  const session = await auth();
  if (!session?.user) redirect(SIGN_IN_PATH);
  const parsed = logRequest.safeParse(input);
  if (!parsed.success) return { error: `Every draft needs a message of at most ${cfg.draftMaxChars} characters.` };

  const persona = await getPersona();
  const me = persona.staffName ? await getStaffByName(persona.staffName) : null;
  if (!me || me.id !== parsed.data.advisorId) return { error: 'An advisor approves their own outreach. Switch "Acting as" to this advisor to log drafts.' };

  const logged = await logOutreachDrafts({
    advisorId: me.id,
    items: parsed.data.items,
    view: parsed.data.view,
    actor: session.user.email ?? 'unknown',
    persona: persona.id,
  });
  if (logged === 0) return { error: 'None of these owners can be contacted.' };

  revalidatePath('/clienteling');
  for (const item of parsed.data.items) revalidatePath(`/clients/${item.clientId}`);
  return { logged };
}
