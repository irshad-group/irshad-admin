/**
 * The tri-lingual value model behind the Arabic-first editor.
 *
 * An `LText` carries the three stored locales of one translatable field plus
 * enough bookkeeping to tell an editor the truth about each translation:
 *
 *  - `origin` records whether en/ku were typed by a person or filled by AI.
 *    Auto-translate only ever overwrites its own work — a hand-written English
 *    title survives every later "Translate" click.
 *  - `arAtFill` is the Arabic text at the moment en/ku were last filled. When
 *    the Arabic moves on, the translation is flagged stale instead of silently
 *    shipping an out-of-date locale.
 */

export type FillOrigin = 'manual' | 'ai' | null;

export interface LText {
  ar: string;
  en: string;
  ku: string;
  enOrigin: FillOrigin;
  kuOrigin: FillOrigin;
  /** Arabic text when en/ku were last AI-filled; staleness is measured against it. */
  arAtFill: string | null;
}

export type SecondaryLocale = 'en' | 'ku';
export type LocaleState = 'empty' | 'filled' | 'stale';

export function emptyLText(): LText {
  return { ar: '', en: '', ku: '', enOrigin: null, kuOrigin: null, arAtFill: null };
}

/** Reads `${base}_ar|_en|_ku` off a PocketBase record into an LText. */
export function ltextFromRecord(record: Record<string, unknown>, base: string): LText {
  const read = (locale: string) => {
    const value = record[`${base}_${locale}`];
    return typeof value === 'string' ? value : '';
  };
  const ar = read('ar');
  const en = read('en');
  const ku = read('ku');
  return {
    ar,
    en,
    ku,
    // Existing content's provenance is unknown; treating it as manual means
    // auto-translate will not overwrite it, which is the safe default.
    enOrigin: en ? 'manual' : null,
    kuOrigin: ku ? 'manual' : null,
    arAtFill: en || ku ? ar : null,
  };
}

/** Writes an LText back to the stored column names. */
export function ltextToRecord(value: LText, base: string): Record<string, string> {
  return {
    [`${base}_ar`]: value.ar.trim(),
    [`${base}_en`]: value.en.trim(),
    [`${base}_ku`]: value.ku.trim(),
  };
}

export function setLocaleText(value: LText, locale: 'ar' | SecondaryLocale, text: string): LText {
  if (locale === 'ar') return { ...value, ar: text };
  return {
    ...value,
    [locale]: text,
    [`${locale}Origin`]: text.trim() ? 'manual' : null,
  } as LText;
}

/**
 * Applies an AI fill. A locale a person already wrote is left alone — the
 * caller can tell from the unchanged text.
 */
export function applyAiFill(value: LText, en: string, ku: string): LText {
  const next = { ...value, arAtFill: value.ar };
  if (value.enOrigin !== 'manual') {
    next.en = en;
    next.enOrigin = 'ai';
  }
  if (value.kuOrigin !== 'manual') {
    next.ku = ku;
    next.kuOrigin = 'ai';
  }
  return next;
}

export function localeState(value: LText, locale: SecondaryLocale): LocaleState {
  const text = value[locale].trim();
  if (!text) return 'empty';
  if (value.arAtFill !== null && value.arAtFill.trim() !== value.ar.trim()) return 'stale';
  return 'filled';
}

/** True when this field would benefit from a translate pass. */
export function needsTranslation(value: LText): boolean {
  if (!value.ar.trim()) return false;
  return localeState(value, 'en') !== 'filled' || localeState(value, 'ku') !== 'filled';
}

/* ---------------------------------------------------------------- slugs */

/**
 * Rough Arabic → Latin transliteration, good enough to propose a slug before
 * the English title exists. The moment AI fills `title_en`, the slug proposal
 * switches to that instead.
 */
const ARABIC_TO_LATIN: Record<string, string> = {
  ا: 'a', أ: 'a', إ: 'i', آ: 'a', ء: '', ؤ: 'u', ئ: 'i',
  ب: 'b', ت: 't', ث: 'th', ج: 'j', ح: 'h', خ: 'kh',
  د: 'd', ذ: 'dh', ر: 'r', ز: 'z', س: 's', ش: 'sh',
  ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh',
  ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n',
  ه: 'h', و: 'w', ي: 'y', ى: 'a', ة: 'a',
  // Kurdish additions share the joining script.
  پ: 'p', چ: 'ch', ژ: 'zh', گ: 'g', ڤ: 'v', ک: 'k', ی: 'y', ە: 'a', ڵ: 'l', ڕ: 'r', ۆ: 'o', ێ: 'e',
};

export function slugify(text: string): string {
  const transliterated = Array.from(text)
    .map((ch) => ARABIC_TO_LATIN[ch] ?? ch)
    .join('');
  return transliterated
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u0652]/g, '') // diacritics, incl. Arabic harakat
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

/** PocketBase's slug pattern for `procedures.slug` and `tags.slug`. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
