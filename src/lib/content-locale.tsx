import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { ContentLocale } from '@/types/pb';
import { contentLocales } from '~/lib/i18n';

/**
 * Which language the list views show for translatable columns.
 *
 * The chrome is English-only, but the content is not, and an editor working
 * through the Kurdish backlog should not have to read every row in English to
 * find it. This only changes what is displayed — the stored fields, the search
 * filter and the forms are unaffected.
 */

const STORAGE_KEY = 'irshad-admin:content-locale';

function isContentLocale(value: string | null): value is ContentLocale {
  return !!value && (contentLocales as readonly string[]).includes(value);
}

interface ContentLocaleValue {
  locale: ContentLocale;
  setLocale: (next: ContentLocale) => void;
}

const ContentLocaleContext = createContext<ContentLocaleValue | null>(null);

export function ContentLocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<ContentLocale>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isContentLocale(stored) ? stored : 'en';
  });

  const setLocale = useCallback((next: ContentLocale) => {
    localStorage.setItem(STORAGE_KEY, next);
    setLocaleState(next);
  }, []);

  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return <ContentLocaleContext.Provider value={value}>{children}</ContentLocaleContext.Provider>;
}

export function useContentLocale(): ContentLocaleValue {
  const value = useContext(ContentLocaleContext);
  if (!value) throw new Error('useContentLocale must be used inside <ContentLocaleProvider>.');
  return value;
}
