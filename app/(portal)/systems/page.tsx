import type { Metadata } from 'next';
import { Placeholder } from '@/components/shell/Placeholder';
import { railItem } from '@/lib/config';

const item = railItem('/systems');

export const metadata: Metadata = { title: item.label };

export default function SystemsPage() {
  return <Placeholder title={item.label} />;
}
