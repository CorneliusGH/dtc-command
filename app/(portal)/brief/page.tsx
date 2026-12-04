import type { Metadata } from 'next';
import { Placeholder } from '@/components/shell/Placeholder';
import { userMenuItem } from '@/lib/config';

const item = userMenuItem('/brief');

export const metadata: Metadata = { title: item.label };

export default function BriefPage() {
  return <Placeholder title={item.label} />;
}
