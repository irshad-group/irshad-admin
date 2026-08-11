import type { CollectionDef } from '@/lib/admin/registry';
import { storedFieldNames } from '@/lib/admin/registry';
import type { AdminRecord } from '~/lib/queries';
import { Card } from '~/components/ui';

/**
 * Read-only view of everything on a record the form does not edit.
 *
 * The inbox collections need this: `contact` exposes only `status` and
 * `handled_by` as fields, so without it a staff member would be triaging a
 * message they cannot read. Whatever PocketBase returned and the form ignores
 * is shown here rather than being silently dropped.
 */

const SYSTEM_FIELDS = new Set(['id', 'collectionId', 'collectionName', 'expand']);

function humanise(key: string): string {
  const words = key.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * A relation this panel shows is a 15-character id, which tells a moderator
 * nothing. When the record was expanded, read a human label out of the
 * expansion instead.
 *
 * The registry names the right field for any relation that is also a list
 * column (`relationLabel`); for the rest — a submission's `directorate`, say —
 * fall back to whichever of the usual title fields the target happens to have.
 */
const LABEL_FALLBACKS = ['full_name', 'title_en', 'name_en', 'title', 'name'] as const;

function expandedLabel(def: CollectionDef, key: string, expanded: unknown): string | null {
  const read = (item: unknown): string => {
    if (typeof item !== 'object' || item === null) return '';
    const record = item as Record<string, unknown>;
    const declared = def.listColumns.find((c) => c.name === key)?.relationLabel;
    const fields = declared ? [declared, ...LABEL_FALLBACKS] : LABEL_FALLBACKS;
    for (const field of fields) {
      const value = record[field];
      if (typeof value === 'string' && value.trim()) return value;
    }
    return '';
  };

  const labels = (Array.isArray(expanded) ? expanded : [expanded]).map(read).filter(Boolean);
  return labels.length ? labels.join(', ') : null;
}

function format(key: string, value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map(String).join(', ');
  const text = String(value);
  if ((key === 'created' || key === 'updated') && text) {
    const date = new Date(text.replace(' ', 'T'));
    if (!Number.isNaN(date.getTime())) return date.toLocaleString();
  }
  return text;
}

export default function RecordDetails({
  def,
  record,
}: {
  def: CollectionDef;
  record: AdminRecord;
}) {
  const editable = new Set(def.fields.flatMap(storedFieldNames));

  const entries = Object.entries(record).filter(([key, value]) => {
    if (SYSTEM_FIELDS.has(key) || editable.has(key)) return false;
    if (value === null || value === undefined || value === '') return false;
    return !(Array.isArray(value) && value.length === 0);
  });

  if (!entries.length) return null;

  return (
    <Card className="mb-6 p-6">
      <h2 className="mb-3 text-sm font-semibold text-body">Record details</h2>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {entries.map(([key, value]) => (
          <div key={key} className="min-w-0">
            <dt className="text-xs font-medium tracking-wide text-muted uppercase">
              {humanise(key)}
            </dt>
            <dd dir="auto" className="mt-0.5 text-sm whitespace-pre-wrap text-body">
              {expandedLabel(def, key, record.expand?.[key]) ?? format(key, value)}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
