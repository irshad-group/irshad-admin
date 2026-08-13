/**
 * AI translation, Arabic → English + Kurdish (Sorani, Arabic script).
 *
 * Editors author content in Arabic first; before publishing, the missing
 * locales are filled by machine translation and reviewed by hand. This module
 * only defines the transport — the editor UI decides what to send and what to
 * overwrite.
 *
 * The backend is pluggable because the admin has no server of its own:
 *
 *  - `VITE_TRANSLATE_URL` set → POST { from, to, items } and expect
 *    { results: [{ key, en, ku }] }. The intended implementation is a
 *    PocketBase `pb_hooks` route holding the AI provider's API key server-side
 *    and requiring a staff token — this app never carries that key.
 *  - dev builds without it → an echo stub, so the whole flow can be exercised
 *    locally: fills are the Arabic text tagged with the target locale.
 *  - production without it → a clear error the UI can show verbatim.
 */

export interface TranslateItem {
  /** Caller's correlation key, echoed back in the result. */
  key: string;
  /** Arabic source text. May contain HTML for `editor` fields. */
  text: string;
  /** Set when `text` is HTML — the translator must preserve the markup. */
  html?: boolean;
}

export interface TranslateResult {
  key: string;
  en: string;
  ku: string;
}

const endpoint: string = (import.meta.env.VITE_TRANSLATE_URL as string | undefined) ?? '';

/** Whether a real translation backend is configured (the dev stub counts). */
export const translationAvailable: boolean = Boolean(endpoint) || import.meta.env.DEV;

export const TRANSLATION_UNAVAILABLE =
  'Translation is not configured. Set VITE_TRANSLATE_URL to the translation endpoint.';

async function requestBackend(items: TranslateItem[]): Promise<TranslateResult[]> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'ar', to: ['en', 'ku'], items }),
  });
  if (!response.ok) {
    throw new Error(`Translation failed (${response.status}). Try again in a moment.`);
  }
  const body = (await response.json()) as { results?: TranslateResult[] };
  if (!Array.isArray(body.results)) throw new Error('Translation returned an unexpected shape.');
  return body.results;
}

/** Dev-only stand-in so the review flow is usable before a backend exists. */
async function echoStub(items: TranslateItem[]): Promise<TranslateResult[]> {
  await new Promise((resolve) => setTimeout(resolve, 700));
  return items.map(({ key, text }) => ({ key, en: `[EN] ${text}`, ku: `[KU] ${text}` }));
}

/**
 * Translate a batch in one round trip. Empty items are filtered out here so
 * callers can map fields blindly; their keys simply do not come back.
 */
export async function translateBatch(items: TranslateItem[]): Promise<TranslateResult[]> {
  const nonEmpty = items.filter((item) => item.text.trim());
  if (!nonEmpty.length) return [];
  if (endpoint) return requestBackend(nonEmpty);
  if (import.meta.env.DEV) return echoStub(nonEmpty);
  throw new Error(TRANSLATION_UNAVAILABLE);
}
