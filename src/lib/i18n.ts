import type { ContentLocale } from '@/types/pb';

/**
 * Reimplemented rather than shared.
 *
 * The Next app's `@/lib/i18n` is the same three functions, but it imports
 * `@/i18n/routing`, which pulls in `next-intl`. Importing it here would drag a
 * framework into a client-only bundle for the sake of a locale union we already
 * have in `@/types/pb`. The behaviour below matches it exactly — including the
 * fallback chain, which the admin's list badges depend on.
 */

export const contentLocales: readonly ContentLocale[] = ['en', 'ar', 'ku'];

export const localeLabels: Record<ContentLocale, string> = {
  en: 'English',
  ar: 'العربية',
  ku: 'کوردی',
};

export const localeDirection: Record<ContentLocale, 'ltr' | 'rtl'> = {
  en: 'ltr',
  ar: 'rtl',
  ku: 'rtl',
};

function readSuffixed(record: object, field: string, locale: ContentLocale): string {
  const value = (record as Record<string, unknown>)[`${field}_${locale}`];
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Resolve a translatable content field, falling back requested → English →
 * first non-empty. Content is routinely only partly translated and a blank cell
 * tells an editor nothing about which record it belongs to.
 */
export function localized(record: object, field: string, locale: ContentLocale = 'en'): string {
  const direct = readSuffixed(record, field, locale);
  if (direct) return direct;

  const english = readSuffixed(record, field, 'en');
  if (english) return english;

  for (const candidate of contentLocales) {
    const value = readSuffixed(record, field, candidate);
    if (value) return value;
  }
  return '';
}

/**
 * Translation completeness across several fields at once. A locale counts as
 * complete only when every field named has content in it.
 */
export function translationStatus(
  record: object,
  fields: readonly string[],
): Record<ContentLocale, boolean> {
  return {
    en: fields.every((f) => readSuffixed(record, f, 'en')),
    ar: fields.every((f) => readSuffixed(record, f, 'ar')),
    ku: fields.every((f) => readSuffixed(record, f, 'ku')),
  };
}
