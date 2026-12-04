import type { Metadata } from 'next';
import { Placeholder } from '@/components/shell/Placeholder';
import { railItem } from '@/lib/config';

const item = railItem('/org');

export const metadata: Metadata = { title: item.label };

export default function OrgPage() {
  return <Placeholder title={item.label} />;
}
