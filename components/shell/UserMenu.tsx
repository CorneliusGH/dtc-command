'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { TextField } from '@/components/ui/TextField';

type UserMenuProps = {
  name: string;
  email: string;
  items: Array<{ href: string; label: string }>;
  /** Server action: writes the AuditEvent and ends the session. */
  onSignOut: () => Promise<void>;
  /** Admins only. Server action: re-checks the admin and the typed word, undoes decisions since the seed, writes one AuditEvent. */
  onReset?: (confirmation: string) => Promise<{ ok: true; message: string } | { ok: false; error: string }>;
};

const RESET_WORD = 'RESET';

const itemClass = 'block w-full px-3 py-2 text-left text-sm text-ink hover:bg-surface-2';

export function UserMenu({ name, email, items, onSignOut, onReset }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [word, setWord] = useState('');
  const [result, setResult] = useState<{ ok: true; message: string } | { ok: false; error: string } | null>(null);
  const [resetting, startReset] = useTransition();
  const resetId = useId();

  function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onReset || word !== RESET_WORD || resetting) return;
    startReset(async () => {
      setResult(await onReset(word));
      setWord('');
    });
  }
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={root} className="relative max-sm:order-1 max-sm:ml-auto">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-sm border border-bar-line bg-bar-2 px-2.5 text-sm text-bar-ink"
      >
        <span className="max-w-40 truncate">{name}</span>
        <span aria-hidden="true" className="text-xs text-bar-ink-2">
          ▾
        </span>
      </button>
      {open ? (
        <div
          id={menuId}
          className="absolute right-0 z-20 mt-1 w-60 rounded-md border border-line-strong bg-surface py-1 text-ink shadow-lg"
        >
          <p className="truncate border-b border-line px-3 py-2 text-xs text-ink-3">{email}</p>
          <nav aria-label="User menu">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={itemClass}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          {onReset ? (
            <button
              type="button"
              className={`${itemClass} border-t border-line`}
              onClick={() => {
                setOpen(false);
                setResult(null);
                setWord('');
                setResetOpen(true);
              }}
            >
              Reset demo
            </button>
          ) : null}
          <form action={onSignOut} className="border-t border-line">
            <button type="submit" className={itemClass}>
              Sign out
            </button>
          </form>
        </div>
      ) : null}
      {onReset ? (
        <Drawer open={resetOpen} onClose={() => setResetOpen(false)} title="Reset demo">
          <div className="space-y-3 text-sm text-ink">
            <p>Every decision made since the data was seeded is undone: proposals reopen, logged drafts are removed and the audit rows written since seeding are cleared. The seeded world is not touched.</p>
            {result?.ok ? (
              <p role="status" className="rounded-sm border border-line-strong bg-surface-2 px-2.5 py-2 font-medium">
                {result.message}
              </p>
            ) : (
              <form onSubmit={submitReset} className="space-y-3">
                <TextField id={resetId} label={`Type ${RESET_WORD} to confirm`} value={word} autoComplete="off" spellCheck={false} disabled={resetting} onChange={(e) => setWord(e.target.value)} />
                {result && !result.ok ? (
                  <p role="alert" className="text-bad">
                    {result.error}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="primary" size="sm" disabled={resetting || word !== RESET_WORD}>
                    {resetting ? 'Resetting' : 'Reset demo'}
                  </Button>
                  <Button size="sm" disabled={resetting} onClick={() => setResetOpen(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Drawer>
      ) : null}
    </div>
  );
}
