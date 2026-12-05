'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { TextArea } from '@/components/ui/TextArea';

type Scope = 'national' | 'region' | 'book' | 'change';
type Answer = { mode: 'live' | 'prepared' | 'unavailable'; answer: string; model?: string; note?: string };
type Exchange = { id: number; question: string; answer: Answer | null; error?: string };

type CoachDrawerProps = {
  scope: Scope;
  /** What the coach's figures cover: "Northeast team", "Tom Kessler's book". */
  subject: string;
  /** Scope parameters sent with each question: the region, the advisor, the view and page in force. */
  params?: { regionId?: string; advisorId?: string; view?: string; page?: number };
  presets: Array<{ id: string; question: string }>;
  /** Whether a live model is connected. Without it only the preset questions are answered. */
  live: boolean;
  maxQuestionChars: number;
};

const LABEL: Record<Answer['mode'], string> = { live: 'Live answer', prepared: 'Prepared answer', unavailable: 'Not answered' };

/** "Ask the coach" (PRD 6): questions about the figures on this screen. The coach proposes; it never changes data. */
export function CoachDrawer({ scope, subject, params, presets, live, maxQuestionChars }: CoachDrawerProps) {
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<Exchange[]>([]);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const seq = useRef(0);
  const inputId = useId();

  async function ask(question: string, presetId?: string) {
    const id = ++seq.current;
    setThread((t) => [...t, { id, question, answer: null }]);
    setBusy(true);
    const settle = (patch: Partial<Exchange>) => setThread((t) => t.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    try {
      const response = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, ...params, ...(presetId ? { presetId } : { question }) }),
      });
      const data = (await response.json()) as Answer & { error?: string };
      if (!response.ok || data.error) settle({ error: data.error ?? 'The coach could not answer.' });
      else settle({ answer: data });
    } catch {
      settle({ error: 'The coach could not be reached.' });
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = text.trim();
    if (!question || busy) return;
    setText('');
    void ask(question);
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>Ask the coach</Button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Ask the coach">
        <div className="space-y-4">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
            <Badge tone={live ? 'info' : 'neutral'}>{live ? 'Live coach' : 'Prepared answers'}</Badge>
            <span>{`Answers from the figures for: ${subject}.`}</span>
          </p>

          <div>
            <p className="mb-1.5 text-xs font-semibold tracking-wide text-ink-3 uppercase">Questions</p>
            <ul className="space-y-1.5">
              {presets.map((p) => (
                <li key={p.id}>
                  <Button className="w-full justify-start text-left whitespace-normal" size="sm" disabled={busy} onClick={() => void ask(p.question, p.id)}>
                    {p.question}
                  </Button>
                </li>
              ))}
            </ul>
          </div>

          {live ? (
            <form onSubmit={onSubmit} className="space-y-2">
              <TextArea id={inputId} label="Your question" rows={2} maxLength={maxQuestionChars} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
              <Button type="submit" variant="primary" size="sm" disabled={busy || !text.trim()}>
                {busy ? 'Asking' : 'Ask'}
              </Button>
            </form>
          ) : (
            <p className="text-sm text-ink-3">The live coach is not connected here, so only the questions above are answered. Each answer is computed from the data.</p>
          )}

          <ol className="space-y-3" aria-live="polite">
            {thread.map((x) => (
              <li key={x.id} className="rounded-md border border-line">
                <p className="border-b border-line bg-surface-2 px-2.5 py-1.5 text-sm font-medium text-ink">{x.question}</p>
                <div className="px-2.5 py-2">
                  {x.error ? (
                    <p role="alert" className="text-sm text-bad">
                      {x.error}
                    </p>
                  ) : !x.answer ? (
                    <p className="text-sm text-ink-3">Reading the figures…</p>
                  ) : (
                    <>
                      <p className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
                        <Badge tone={x.answer.mode === 'live' ? 'info' : 'neutral'}>{LABEL[x.answer.mode]}</Badge>
                        {x.answer.model ? <span className="font-mono">{x.answer.model}</span> : null}
                        {x.answer.note ? <span>{x.answer.note}</span> : null}
                      </p>
                      <p className="text-sm whitespace-pre-wrap text-ink">{x.answer.answer}</p>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ol>

          <p className="text-xs text-ink-3">The coach proposes. It reads the figures on this screen and never changes data.</p>
        </div>
      </Drawer>
    </>
  );
}
