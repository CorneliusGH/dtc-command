import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { SignInForm } from '@/app/signin/SignInForm';
import { BarFrame } from '@/components/shell/BarFrame';
import { Footer } from '@/components/shell/Footer';
import { Card } from '@/components/ui/Card';
import { portal } from '@/lib/config';

export const metadata: Metadata = { title: 'Sign in' };

type SignInPageProps = { searchParams: Promise<{ callbackUrl?: string | string[] }> };

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const session = await auth();
  if (session?.user) redirect('/');

  const { callbackUrl } = await searchParams;
  const returnTo = typeof callbackUrl === 'string' ? callbackUrl : '/';

  return (
    <>
      <BarFrame />
      <main className="flex flex-1 items-start justify-center px-4 py-12">
        <div className="w-full max-w-(--form-w)">
          <h1 className="mb-1 font-display text-title font-semibold tracking-wide text-ink">
            Sign in
          </h1>
          <p className="mb-4 text-sm text-ink-3">{portal.operator}</p>
          <Card>
            <SignInForm callbackUrl={returnTo} />
          </Card>
        </div>
      </main>
      <Footer />
    </>
  );
}
