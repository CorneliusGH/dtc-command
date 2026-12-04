import { Badge } from '@/components/ui/Badge';
import { assumption } from '@/lib/config';
import { formatAssumption } from '@/lib/format';

/** A register ID as a chip; the entry itself is the tooltip. */
export function Cite({ id }: { id: string }) {
  const a = assumption(id);
  return (
    <Badge mono title={`${a.label}: ${formatAssumption(a)}${a.detail ? `. ${a.detail}` : ''}`}>
      {id}
    </Badge>
  );
}

export function citeOf(id: string): { id: string; title: string } {
  const a = assumption(id);
  return { id, title: `${a.label}: ${formatAssumption(a)}${a.detail ? `. ${a.detail}` : ''}` };
}
