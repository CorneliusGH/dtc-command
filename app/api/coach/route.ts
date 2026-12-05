// POST /api/coach (PRD 6). Builds the figures for the persona and scope, then either asks the
// model (when ANTHROPIC_API_KEY is set) or returns the prepared answer to a preset question.
// The route reads; it never writes. The key is read in lib/ai/coach.ts and nowhere else.
import { z } from 'zod';
import { auth } from '@/auth';
import { COACH_MODEL, askCoach, coachIsLive } from '@/lib/ai/coach';
import { portal } from '@/lib/config';
import { buildCoachContext } from '@/lib/data/coach';
import { takeCoachTurn } from '@/lib/data/coach-usage';
import { isSeeded } from '@/lib/data/regions';
import { getPersona } from '@/lib/persona';

const body = z.strictObject({
  scope: z.enum(['national', 'region', 'book', 'change']),
  regionId: z.string().max(8).optional(),
  advisorId: z.string().max(12).optional(),
  view: z.string().max(40).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  presetId: z.string().max(40).optional(),
  question: z.string().trim().max(portal.coach.maxQuestionChars).optional(),
});

export type CoachAnswer = { mode: 'live' | 'prepared' | 'unavailable'; answer: string; subject?: string; model?: string; note?: string };

const json = (data: CoachAnswer | { error: string }, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request): Promise<Response> {
  const session = await auth();
  if (!session?.user) return json({ error: 'Sign in to ask the coach.' }, 401);
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: 'The question could not be read.' }, 400);
  const { presetId, question: typed, ...params } = parsed.data;
  if (!(await isSeeded())) return json({ mode: 'unavailable', answer: 'No data yet: run npm run seed' });

  const persona = await getPersona();
  const preset = presetId ? portal.coach.presets[params.scope].find((p) => p.id === presetId) : undefined;
  const question = preset?.question ?? typed;
  if (!question) return json({ error: 'Ask a question.' }, 400);
  const context = await buildCoachContext(persona, params);
  if (!context) return json({ mode: 'unavailable', answer: 'There are no figures for this view.' });
  const prepared = preset ? context.prepared[preset.id] : undefined;

  if (coachIsLive()) {
    // The daily cap counts live model calls per signed-in user. Past it nothing is sent to the model.
    const userId = session.user.id ?? session.user.email ?? 'unknown';
    if (!(await takeCoachTurn(userId, portal.coach.dailyLimit))) {
      const limit = `Daily limit of ${portal.coach.dailyLimit} live questions reached`;
      if (prepared) return json({ mode: 'prepared', answer: prepared, subject: context.subject, note: `${limit}: this answer is computed from the data.` });
      return json({ mode: 'unavailable', answer: `${limit}. The prepared questions above are still answered from the data, and live answers return tomorrow.`, subject: context.subject });
    }
    const reply = await askCoach({ persona, data: { covers: context.subject, ...context.data }, question });
    if (reply.ok) return json({ mode: 'live', answer: reply.text, subject: context.subject, model: COACH_MODEL });
    if (prepared) return json({ mode: 'prepared', answer: prepared, subject: context.subject, note: reply.why });
    return json({ mode: 'unavailable', answer: reply.why, subject: context.subject });
  }
  if (prepared) return json({ mode: 'prepared', answer: prepared, subject: context.subject });
  return json({ mode: 'unavailable', answer: 'The live coach is not connected in this environment. The prepared questions are answered from the data.', subject: context.subject });
}
