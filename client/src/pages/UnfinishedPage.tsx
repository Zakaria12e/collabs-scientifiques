import { Navigation } from '@/components/Navigation';

export function UnfinishedPage() {
  return (
    <main className="p-6 wide:p-8">
      <Navigation />
      <p className="mt-8 text-muted">Cet écran n'est pas encore construit.</p>
    </main>
  );
}
