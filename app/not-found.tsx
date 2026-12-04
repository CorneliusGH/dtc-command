import { BarFrame } from '@/components/shell/BarFrame';
import { Footer } from '@/components/shell/Footer';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';

export default function NotFound() {
  return (
    <>
      <BarFrame />
      <main className="flex-1 px-4 py-4 lg:px-6">
        <PageHeader title="Page not found" state="Nothing lives at this address." />
        <ButtonLink href="/">Go to Home</ButtonLink>
      </main>
      <Footer />
    </>
  );
}
