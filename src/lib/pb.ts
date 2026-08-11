import PocketBase from 'pocketbase';

/**
 * The one PocketBase instance for the whole app.
 *
 * A module-level singleton is safe here in a way it never is on a server: this
 * bundle only ever serves one person, in one tab, and the auth state it carries
 * is theirs. The SDK's default `LocalAuthStore` persists the token to
 * localStorage, so a reload keeps the session without a cookie round-trip.
 *
 * There are no superuser credentials anywhere in this app. Staff authenticate
 * as themselves and PocketBase's API rules decide what they may read or write.
 */

const url: string = import.meta.env.VITE_PB_URL ?? '';

/**
 * Reported rather than thrown. Throwing here happens during module
 * evaluation, before React mounts, and the only symptom is a white page with
 * a console message — a miserable way to discover a missing `.env.local`.
 * `main.tsx` renders an explanation instead.
 */
export const configError: string | null = url
  ? null
  : 'VITE_PB_URL is not set. Copy .env.example to .env.local and fill in the PocketBase URL.';

export const PB_URL: string = url.replace(/\/+$/, '');

export const pb = new PocketBase(PB_URL);

/*
 * Auto-cancellation aborts an in-flight request as soon as an identical one
 * starts. TanStack Query legitimately refetches the same key (window focus,
 * invalidation, retry), and every one of those would surface as a thrown
 * abort. Cancellation is handled per-query instead, via the signal below.
 */
pb.autoCancellation(false);

/** PocketBase returns 404 both for a missing record and for one an API rule hides. */
export function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404;
}

/** Extracts PocketBase's per-field validation messages into a flat record. */
export function fieldErrors(error: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof error !== 'object' || error === null) return out;
  const response = (error as { response?: { data?: Record<string, { message?: string }> } })
    .response;
  for (const [field, detail] of Object.entries(response?.data ?? {})) {
    if (detail?.message) out[field] = detail.message;
  }
  return out;
}

/** A message worth showing an editor, without leaking backend detail. */
export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (typeof error === 'object' && error !== null) {
    const status = 'status' in error ? Number(error.status) : 0;
    if (status === 403) return 'The server refused that. You may not have permission.';
    if (status === 404) return 'Not found.';
    if (status === 0) return 'Could not reach the server. Check your connection.';
    const data = (error as { response?: { message?: string } }).response;
    if (data?.message) return data.message;
  }
  return fallback;
}

/** Public URL of a stored file, for previews and download links. */
export function fileUrl(
  record: { id: string; collectionId?: string; collectionName?: string },
  filename: string,
  thumb?: string,
): string {
  return pb.files.getURL(record as Parameters<typeof pb.files.getURL>[0], filename, { thumb });
}
