import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import type { LanguageSession, LanguageState } from './session';

const UiLanguage = createContext<
  (LanguageState & Pick<LanguageSession, 'select' | 'cancel'>) | null
>(null);
export function LanguageProvider({
  session,
  children,
}: {
  session: LanguageSession;
  children: ReactNode;
}) {
  const state = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  useLayoutEffect(() => {
    document.documentElement.lang = state.locale;
  }, [state.locale]);
  useEffect(() => {
    const change = () => {
      void session.followBrowser(navigator.languages);
    };
    window.addEventListener('languagechange', change);
    return () => window.removeEventListener('languagechange', change);
  }, [session]);
  return (
    <I18nextProvider i18n={state.translator}>
      <UiLanguage.Provider value={{ ...state, select: session.select, cancel: session.cancel }}>
        {children}
      </UiLanguage.Provider>
    </I18nextProvider>
  );
}

export function useLanguage() {
  const current = useContext(UiLanguage);
  if (!current) throw new Error('Missing language provider');
  return current;
}

export function useUi() {
  const { t } = useTranslation();
  const { format, locale } = useLanguage();
  return { t, format, locale };
}
