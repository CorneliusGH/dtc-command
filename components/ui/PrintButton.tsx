'use client';

import { Button } from '@/components/ui/Button';

/** Opens the browser's print dialog for the page. The chrome is hidden in print. */
export function PrintButton({ label = 'Print' }: { label?: string }) {
  return <Button onClick={() => window.print()}>{label}</Button>;
}
