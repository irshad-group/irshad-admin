import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import type { ColumnDef, CollectionDef } from '@/lib/admin/registry';
import type { ContentLocale } from '@/types/pb';
import type { AdminRecord } from '~/lib/queries';
import { localized, translationStatus } from '~/lib/i18n';
import { fileUrl } from '~/lib/pb';
import { Badge, BoolMark, cn, EmptyState, Icon } from '~/components/ui';

/**
 * The sort expression a column header toggles, or null when the column cannot
 * be sorted server-side. Relations sort by the stored id, which orders rows by
 * nothing an editor can see, and the translations column is computed per row.
 */
function sortFieldFor(column: ColumnDef): string | null {
  // Relations sort by an invisible id, translations are computed per row, and
  // sorting ministries by the filename of their logo means nothing.
  if (column.kind === 'translations' || column.kind === 'relation' || column.kind === 'image') {
    return null;
  }
  return column.translatable ? `${column.name}_en` : column.name;
}

function nextSort(current: string, field: string): string {
  if (current === field) return `-${field}`;
  return field;
}

function relationLabel(row: AdminRecord, column: ColumnDef): string {
  const expanded = row.expand?.[column.name];
  const field = column.relationLabel ?? 'id';
  const read = (item: unknown) =>
    typeof item === 'object' && item !== null
      ? String((item as Record<string, unknown>)[field] ?? '')
      : '';

  if (Array.isArray(expanded)) return expanded.map(read).filter(Boolean).join(', ');
  if (expanded) return read(expanded);

  // Not expanded, or hidden from this role by an API rule. Show nothing rather
  // than a raw 15-character id, which means nothing to an editor.
  return '';
}

function formatDate(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

/** The box shown when there is no file, or when the one on record will not load. */
function ImagePlaceholder() {
  return <span aria-hidden="true" className="block size-8 border border-line bg-panel-soft" />;
}

/**
 * A file field as a thumbnail.
 *
 * `alt` is empty on purpose: the row's title column names the record right
 * beside this, so describing the logo again would only add noise for a screen
 * reader. Three things can go wrong and all of them end at the placeholder
 * rather than a broken-image icon — no file, a record that arrived without its
 * `collectionId` (so no URL can be built), and a filename that 404s because
 * the file was removed from disk behind PocketBase's back.
 */
function ImageCell({ row, column }: { row: AdminRecord; column: ColumnDef }) {
  const [failed, setFailed] = useState(false);

  const value = row[column.name];
  // A multi-file field shows its first file; the rest are visible on the record.
  const filename = Array.isArray(value) ? value.find((v) => typeof v === 'string') : value;

  if (failed || typeof filename !== 'string' || !filename || !row.collectionId) {
    return <ImagePlaceholder />;
  }

  return (
    <img
      src={fileUrl(row, filename, column.thumb)}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-8 border border-line bg-panel-soft object-contain"
    />
  );
}

function TranslationCell({ row, fields }: { row: AdminRecord; fields: readonly string[] }) {
  const status = translationStatus(row, fields);
  const missing = (['en', 'ar', 'ku'] as const).filter((locale) => !status[locale]);

  if (!missing.length) return <Badge tone="good">All languages</Badge>;
  return <Badge tone="warn">Missing {missing.map((l) => l.toUpperCase()).join(', ')}</Badge>;
}

function Cell({
  row,
  column,
  locale,
}: {
  row: AdminRecord;
  column: ColumnDef;
  locale: ContentLocale;
}) {
  switch (column.kind) {
    case 'bool':
      return <BoolMark value={row[column.name]} />;
    case 'badge': {
      const value = row[column.name];
      return value ? <Badge>{String(value).replace(/_/g, ' ')}</Badge> : null;
    }
    case 'relation':
      return <span className="text-muted">{relationLabel(row, column)}</span>;
    case 'date':
      return <span className="text-muted tabular-nums">{formatDate(row[column.name])}</span>;
    case 'number':
      return <span className="text-body tabular-nums">{String(row[column.name] ?? '')}</span>;
    case 'image':
      return <ImageCell row={row} column={column} />;
    case 'translations':
      return <TranslationCell row={row} fields={column.fields ?? []} />;
    default: {
      const value = column.translatable
        ? localized(row, column.name, locale)
        : String(row[column.name] ?? '');
      return (
        <span dir="auto" className="text-body">
          {value}
        </span>
      );
    }
  }
}

export default function DataTable({
  def,
  rows,
  locale,
  sort,
  onSort,
}: {
  def: CollectionDef;
  rows: AdminRecord[];
  locale: ContentLocale;
  sort: string;
  onSort: (next: string) => void;
}) {
  if (!rows.length) {
    return (
      <EmptyState
        icon="search"
        title="No records match"
        description={
          def.canCreate
            ? `Try a different search, or create the first ${def.label.toLowerCase()}.`
            : 'Try a different search.'
        }
      />
    );
  }

  return (
    <div className="animate-fade-in overflow-x-auto">
      <table className="w-full text-start text-sm">
        <thead>
          <tr className="border-b border-line bg-panel-soft text-xs tracking-wide text-muted uppercase">
            {def.listColumns.map((column) => {
              const field = sortFieldFor(column);
              const active = field !== null && (sort === field || sort === `-${field}`);
              const descending = active && sort.startsWith('-');
              return (
                <th
                  key={column.name}
                  scope="col"
                  className="px-4 py-2.5 text-start font-bold"
                  aria-sort={active ? (descending ? 'descending' : 'ascending') : undefined}
                >
                  {field ? (
                    <button
                      type="button"
                      onClick={() => onSort(nextSort(sort, field))}
                      className={cn(
                        'group inline-flex items-center gap-1 uppercase transition-colors duration-150 hover:text-heading',
                        active && 'text-heading',
                      )}
                    >
                      {column.label}
                      {/* The arrow holds its space on every sortable column, so
                          the header row does not shift when the sort moves. */}
                      <Icon
                        name="arrow"
                        strokeWidth={2.4}
                        className={cn(
                          'size-3 transition-all duration-150',
                          active
                            ? descending
                              ? 'rotate-90 opacity-100'
                              : '-rotate-90 opacity-100'
                            : '-rotate-90 opacity-0 group-hover:opacity-40',
                        )}
                      />
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              );
            })}
            <th scope="col" className="px-4 py-2.5 text-end font-bold">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {rows.map((row) => (
            <tr key={row.id} className="transition-colors duration-150 hover:bg-panel-soft">
              {def.listColumns.map((column) => (
                <td key={column.name} className="max-w-xs truncate px-4 py-2.5 align-middle">
                  <Cell row={row} column={column} locale={locale} />
                </td>
              ))}
              <td className="px-4 py-2.5 text-end whitespace-nowrap">
                <Link
                  to="/$collection/$id"
                  params={{ collection: def.name, id: row.id }}
                  className="inline-flex items-center gap-1 font-semibold text-accent transition-opacity duration-150 hover:opacity-75"
                >
                  Edit
                  <Icon name="arrow" className="size-3.5 rtl:-scale-x-100" strokeWidth={2.2} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
