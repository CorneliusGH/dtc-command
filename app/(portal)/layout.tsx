import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { auth } from '@/auth';
import { SIGN_IN_PATH } from '@/auth.config';
import { Footer } from '@/components/shell/Footer';
import { ModuleRail } from '@/components/shell/ModuleRail';
import { PlatformBar } from '@/components/shell/PlatformBar';
import { portal } from '@/lib/config';

export default async function PortalLayout({ children }: { children: ReactNode }) {
  // proxy.ts already gates these routes; this is the second check.
  const session = await auth();
  if (!session?.user) redirect(SIGN_IN_PATH);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-surface focus:px-3 focus:py-2 focus:text-ink"
      >
        Skip to content
      </a>
      <PlatformBar
        user={{ name: session.user.name ?? session.user.email ?? '', email: session.user.email ?? '' }}
      />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <ModuleRail items={portal.rail} />
        <div className="flex min-w-0 flex-1 flex-col">
          <main id="main" className="min-w-0 flex-1 px-4 py-4 lg:px-6">
            {children}
          </main>
          <Footer />
        </div>
      </div>
    </>
  );
}
