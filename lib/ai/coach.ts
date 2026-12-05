// The ONE place a model is called, and the only reader of ANTHROPIC_API_KEY (CLAUDE.md, PRD 6).
// Server side only: imported by app/api/coach/route.ts and nothing else. The coach answers
// from the figures it is handed; it proposes and never changes data.
import Anthropic from '@anthropic-ai/sdk';
import { portal, world, type Persona } from '@/lib/config';
import { formatDate } from '@/lib/dates';

export const COACH_MODEL = 'claude-opus-5-5';

/** Whether a live answer is possible. The key itself never leaves this file. */
export function coachIsLive(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

export type CoachReply = { ok: true; text: string } | { ok: false; why: string };

function systemPrompt(persona: Persona): string {
  return [
    `You are the coach inside ${portal.product}, an operations portal a watch brand's US field organization uses while it moves from selling through authorized dealers to selling direct. The field force is being redeployed into new roles, not cut, and the portal helps managers and advisors do the new job. The world is a synthetic demonstration: every person, dealer and client is generated.`,
    `You are talking with ${persona.name}, ${persona.label}. Today is ${formatDate(world.asOf)}.`,
    'Work in two steps and show only the second. First, silently: find in the DATA block every figure, name and date the answer needs, check each against the block, and settle what you will say. Then write the answer once, in final form. Never revise, correct or restate a figure inside the answer, never write "correction", "rather", "actually" or a struck-through first attempt, and never show working or a draft. If a figure you were about to use is not in the block, leave it out.',
    'Each question arrives with a DATA block: the figures on the screen this person is looking at, read from the database a moment ago. Answer from that block only. Every number, name, date and ID in your answer must appear in it; do not estimate, extrapolate or bring in outside figures. If the block does not hold what the question needs, say what is missing and which screen would show it.',
    'You advise; a person decides. You cannot change data, approve a proposal or send a message, so phrase next steps as things the person can do. When you discuss a colleague, stay with what the figures show: this tool is read by the people it describes, and it never recommends that someone leave.',
    'Write for someone reading a side panel between calls: lead with the answer, then the two or three figures that support it, in plain sentences or a short hyphenated list. Stay under about 120 words unless the question needs more. Plain text only, with no Markdown, headings or bold. Write money as $4,400 USD and dates as Dec 4, 2026.',
  ].join('\n\n');
}

/** Ask the model one question about one screen's figures. A failure comes back as a reason in words. */
export async function askCoach(input: { persona: Persona; data: unknown; question: string }): Promise<CoachReply> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ok: false, why: 'The live coach is not connected in this environment.' };
  const client = new Anthropic({ apiKey, timeout: portal.coach.timeoutMs, maxRetries: 1 });
  try {
    const response = await client.messages.create({
      model: COACH_MODEL,
      max_tokens: portal.coach.maxOutputTokens,
      output_config: { effort: 'low' },
      system: systemPrompt(input.persona),
      messages: [{ role: 'user', content: `<data>\n${JSON.stringify(input.data)}\n</data>\n\nQuestion: ${input.question}` }],
    });
    if (response.stop_reason === 'refusal') return { ok: false, why: 'The live coach declined to answer this question.' };
    const text = response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('')
      .trim();
    if (!text) return { ok: false, why: 'The live coach returned no answer.' };
    return { ok: true, text };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, why: 'The live coach could not sign in: check ANTHROPIC_API_KEY.' };
    if (error instanceof Anthropic.RateLimitError) return { ok: false, why: 'The live coach is busy. Try again in a moment.' };
    if (error instanceof Anthropic.APIConnectionError) return { ok: false, why: 'The live coach could not be reached.' };
    if (error instanceof Anthropic.APIError) return { ok: false, why: `The live coach returned an error (${error.status ?? 'no status'}).` };
    throw error;
  }
}
