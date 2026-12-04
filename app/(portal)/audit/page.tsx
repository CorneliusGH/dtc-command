import type { Metadata } from 'next';
import { Placeholder } from '@/components/shell/Placeholder';
import { railItem } from '@/lib/config';

const item = railItem('/audit');

export const metadata: Metadata = { title: item.label };

export default function AuditPage() {
  return <Placeholder title={item.label} />;
}
