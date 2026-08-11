import type { CollectionDef } from '@/lib/admin/registry';
import { storedFieldNames } from '@/lib/admin/registry';

/**
 * Turns validated values plus whatever the file inputs hold into a PocketBase
 * payload. Returns FormData only when files are involved, a plain object
 * otherwise — a JSON body is smaller and avoids stringifying every value.
 *
 * Ported from the Next app's `lib/admin/actions.ts`, which cannot be imported
 * here: it is a `'use server'` module. The three file conventions below are
 * PocketBase's own multipart modifiers.
 */
export function buildPayload(
  def: CollectionDef,
  data: Record<string, unknown>,
  formData: FormData,
): Record<string, unknown> | FormData {
  const fileFields = def.fields.filter((f) => f.kind === 'file');

  const uploads: Array<[string, File]> = [];
  const clears: string[] = [];
  const removals: Array<[string, string]> = [];

  for (const field of fileFields) {
    if (formData.get(`${field.name}__clear`) === 'on') {
      clears.push(field.name);
      continue;
    }

    // `field-` deletes one named file from a multi-file field; the checkbox
    // beside each thumbnail submits the stored filename.
    for (const filename of formData.getAll(`${field.name}__remove`)) {
      if (typeof filename === 'string' && filename) removals.push([`${field.name}-`, filename]);
    }

    // `field+` appends, so uploading to a gallery adds rather than replaces.
    // A single-file field has no modifier and is overwritten.
    const key = field.multiple ? `${field.name}+` : field.name;
    for (const file of formData.getAll(field.name)) {
      // An untouched file input still submits an empty File; skipping it leaves
      // the stored file alone, which is what an editor expects.
      if (file instanceof File && file.size > 0) uploads.push([key, file]);
    }
  }

  if (!uploads.length && !clears.length && !removals.length) return data;

  /*
   * A `json` field has already been parsed by the Zod schema, so by this point
   * it is an object or an array. Multipart carries strings: without this it
   * would go up as "[object Object]", or — because a schedule is an array — as
   * one appended entry per day. Only a save that also touches a file takes this
   * path, which is exactly why it is easy to miss.
   */
  const jsonFields = new Set(
    def.fields.filter((f) => f.kind === 'json').flatMap((f) => storedFieldNames(f)),
  );

  const payload = new FormData();
  for (const [key, value] of Object.entries(data)) {
    if (jsonFields.has(key)) {
      payload.append(key, value === undefined || value === null ? '' : JSON.stringify(value));
      continue;
    }
    if (Array.isArray(value)) {
      // An emptied multi-relation needs one blank entry, or PocketBase sees no
      // key at all and leaves the existing selection in place.
      if (!value.length) payload.append(key, '');
      else value.forEach((v) => payload.append(key, String(v)));
      continue;
    }
    payload.append(key, value === undefined || value === null ? '' : String(value));
  }
  for (const [key, file] of uploads) payload.append(key, file);
  for (const [key, filename] of removals) payload.append(key, filename);
  for (const key of clears) payload.append(key, '');
  return payload;
}

/** Builds a PocketBase filter from the search box, escaping the editor's input. */
export function searchFilter(fields: readonly string[], query: string): string | undefined {
  const trimmed = query.trim();
  if (!trimmed) return undefined;
  const safe = trimmed.replace(/["\\]/g, '\\$&');
  return fields.map((field) => `${field} ~ "${safe}"`).join(' || ');
}

/**
 * A PocketBase record id: exactly 15 alphanumeric characters.
 *
 * The relation filter's value arrives from the query string, so it is
 * attacker-controlled even though the dropdown only ever writes real ids.
 * Anything that is not an id is dropped rather than escaped — there is no
 * legitimate value outside this shape, so rejecting is safer than quoting.
 */
export function isRecordId(value: string | undefined | null): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9]{15}$/.test(value);
}

/**
 * The complete `filter` for a list request: the search box and the relation
 * dropdown combined. Each part is parenthesised before being joined with
 * `&&`, because the search part is itself a chain of `||` and would otherwise
 * swallow the relation term through operator precedence.
 */
export function buildListFilter(
  def: CollectionDef,
  { q, relationId }: { q: string; relationId?: string },
): string | undefined {
  const parts: string[] = [];

  const search = searchFilter(def.searchFields, q);
  if (search) parts.push(`(${search})`);

  if (def.listFilter && isRecordId(relationId)) {
    parts.push(`(${def.listFilter.name} = "${relationId}")`);
  }

  return parts.length ? parts.join(' && ') : undefined;
}

/** The field a relation picker shows for its target collection. */
export function displayFieldFor(def: CollectionDef | undefined): string {
  if (!def) return 'id';
  return def.titleTranslatable ? `${def.titleField}_en` : def.titleField;
}
