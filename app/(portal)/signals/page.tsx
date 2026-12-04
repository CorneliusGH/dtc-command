import type { Metadata } from 'next';
import { Placeholder } from '@/components/shell/Placeholder';
import { railItem } from '@/lib/config';

const item = railItem('/signals');

export const metadata: Metadata = { title: item.label };

export default function SignalsPage() {
  return <Placeholder title={item.label} />;
}
