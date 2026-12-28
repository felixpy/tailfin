import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { LoadingFlight } from '@/ui/FlightHub';
import { createLanguageSession } from '@/i18n/session';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { preferences } from '@/platform/storage/preferences';
import '@/app/base.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
}

const FlightDeck = lazy(() => import('@/app/FlightDeck'));
const root = document.getElementById('root');
if (!root) throw new Error('Missing Tailfin mount point');
const session = await createLanguageSession({
  saved: preferences.language.read(),
  languages: navigator.languages,
  save: preferences.language.write,
});
createRoot(root).render(
  <StrictMode>
    <LanguageProvider session={session}>
      <App>
        <Suspense fallback={<LoadingFlight />}>
          <FlightDeck />
        </Suspense>
      </App>
    </LanguageProvider>
  </StrictMode>,
);
