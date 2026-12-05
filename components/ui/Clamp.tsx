'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

type ClampProps = {
  children: ReactNode;
  /** What the text is, for the control: "answer" gives "Show full answer". */
  noun?: string;
  className?: string;
};

/** Text held to two lines, with a control to show all of it. The control appears only when something is cut off. */
export function Clamp({ children, noun = 'text', className }: ClampProps) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const id = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setCut(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, children]);

  return (
    <div className={className}>
      <p ref={ref} id={id} className={cn('text-sm text-ink', !open && 'line-clamp-2')}>
        {children}
      </p>
      {cut || open ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="mt-1 rounded-sm text-xs font-medium text-ink underline decoration-line-strong underline-offset-2"
        >
          {open ? `Show less` : `Show full ${noun}`}
        </button>
      ) : null}
    </div>
  );
}
