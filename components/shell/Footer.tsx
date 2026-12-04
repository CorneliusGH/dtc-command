import { portal } from '@/lib/config';

/** The disclaimer, on every page, signed in or not. Text lives in config/portal.json. */
export function Footer() {
  return (
    <footer className="border-t border-line px-4 py-3 text-xs text-ink-3">
      <p>{portal.disclaimer}</p>
    </footer>
  );
}
