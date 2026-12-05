'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';

type UserMenuProps = {
  name: string;
  email: string;
  items: Array<{ href: string; label: string }>;
  /** Server action: writes the AuditEvent and ends the session. */
  onSignOut: () => Promise<void>;
};

const itemClass = 'block w-full px-3 py-2 text-left text-sm text-ink hover:bg-surface-2';

export function UserMenu({ name, email, items, onSignOut }: UserMenuProps) {
  const [open, setOpen] = useState(false);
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
          <form action={onSignOut} className="border-t border-line">
            <button type="submit" className={itemClass}>
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
