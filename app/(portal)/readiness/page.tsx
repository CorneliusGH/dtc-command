import type { Metadata } from 'next';
import { Placeholder } from '@/components/shell/Placeholder';
import { railItem } from '@/lib/config';

const item = railItem('/readiness');

export const metadata: Metadata = { title: item.label };

export default function ReadinessPage() {
  return <Placeholder title={item.label} />;
}
