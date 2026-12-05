'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth, signOut } from '@/auth';
import { SIGN_IN_PATH } from '@/auth.config';
import { defaultPersona, personaById } from '@/lib/config';
import { writeAudit } from '@/lib/data/audit';
import { resetDecisions } from '@/lib/data/reset';
import { isAdmin } from '@/lib/data/users';
import { PERSONA_COOKIE, getPersona } from '@/lib/persona';

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

/** Change the "Acting as" persona: audit first, then the cookie, then the persona's home. */
export async function switchPersona(id: string): Promise<void> {
  const session = await auth();
  if (!session?.user) redirect(SIGN_IN_PATH);

  const next = personaById(id);
  if (!next) return;

  const store = await cookies();
  const from = personaById(store.get(PERSONA_COOKIE)?.value) ?? defaultPersona;
  if (from.id !== next.id) {
    await writeAudit({
      actor: session.user.email ?? 'unknown',
      action: 'persona_switch',
      entity: 'persona',
      entityId: next.id,
      detail: { from: from.id, to: next.id },
    });
    store.set(PERSONA_COOKIE, next.id, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: COOKIE_MAX_AGE_SECONDS,
    });
  }
  redirect(next.home);
}

export async function signOutAction(): Promise<void> {
  const session = await auth();
  if (session?.user) {
    await writeAudit({
      actor: session.user.email ?? 'unknown',
      action: 'sign_out',
      entity: 'user',
      entityId: session.user.id ?? 'unknown',
    });
  }
  await signOut({ redirectTo: SIGN_IN_PATH });
}

export type ResetState = { ok: true; message: string } | { ok: false; error: string };
const RESET_WORD = 'RESET';

/**
 * "Reset demo" (PRD 11): admin only, and only after the word RESET is typed. Runs the same code
 * as `npm run demo:reset`: decisions since the seed are undone, the seeded world is not touched,
 * and one AuditEvent records who ran it.
 */
export async function resetDemoAction(confirmation: string): Promise<ResetState> {
  const session = await auth();
  if (!session?.user) redirect(SIGN_IN_PATH);
  if (!(await isAdmin(session.user.email))) return { ok: false, error: 'Only an administrator can reset the demo.' };
  if (confirmation !== RESET_WORD) return { ok: false, error: `Type ${RESET_WORD} to confirm.` };
  const persona = await getPersona();
  const r = await resetDecisions(session.user.email ?? 'unknown', persona.id);
  revalidatePath('/', 'layout');
  return {
    ok: true,
    message: `Reset complete: ${r.proposalsRestored} proposals reopened, ${r.changesUndone} data changes undone, ${r.activitiesRemoved} logged activities removed, ${r.auditEventsRemoved} audit events removed.`,
  };
}
