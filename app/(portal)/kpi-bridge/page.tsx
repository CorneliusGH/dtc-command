import type { Metadata } from 'next';
import { Placeholder } from '@/components/shell/Placeholder';
import { railItem } from '@/lib/config';

const item = railItem('/kpi-bridge');

export const metadata: Metadata = { title: item.label };

export default function KpiBridgePage() {
  return <Placeholder title={item.label} />;
}
