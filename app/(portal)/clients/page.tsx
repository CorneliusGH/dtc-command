import type { Metadata } from 'next';
import { Placeholder } from '@/components/shell/Placeholder';
import { railItem } from '@/lib/config';

const item = railItem('/clients');

export const metadata: Metadata = { title: item.label };

export default function ClientsPage() {
  return <Placeholder title={item.label} />;
}
