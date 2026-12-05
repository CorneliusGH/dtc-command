import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { auth } from '@/auth';
import { SIGN_IN_PATH } from '@/auth.config';
import { ModuleRail } from '@/components/shell/ModuleRail';
import { PlatformBar } from '@/components/shell/PlatformBar';
import { Shell } from '@/components/shell/Shell';
import { portal } from '@/lib/config';

export default async function PortalLayout({ children }: { children: ReactNode }) {
  // proxy.ts already gates these routes; this is the second check.
  const session = await auth();
  if (!session?.user) redirect(SIGN_IN_PATH);

  return (
    <Shell
      bar={<PlatformBar user={{ name: session.user.name ?? session.user.email ?? '', email: session.user.email ?? '' }} />}
      rail={<ModuleRail items={portal.rail} />}
    >
      {children}
    </Shell>
  );
}
