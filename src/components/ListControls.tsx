import { useEffect, useState } from 'react';
import type { ListFilterDef } from '@/lib/admin/registry';
import { useRelationOptions } from '~/lib/queries';
import { buttonClass, cn, Icon, inputClass } from '~/components/ui';

/**
 * The relation dropdown a collection can declare through `listFilter` — the
 * directorates list filtered by ministry, for instance.
 *
 * The empty option reads "Ministry: all" so the closed select still says what
 * it filters; the chosen options are then just the ministry names, which is
 * how it reads once something is picked.
 */
export function RelationFilter({
  def,
  value,
  onChange,
}: {
  def: ListFilterDef;
  value: string;
  onChange: (next: string) => void;
}) {
  const { data: options = [], isPending } = useRelationOptions(def.collection, def.labelField);

  return (
    <select
      value={value}
      disabled={isPending}
      aria-label={`Filter by ${def.label.toLowerCase()}`}
      onChange={(event) => onChange(event.target.value)}
      className={cn(inputClass, 'w-full sm:w-56')}
    >
      <option value="">
        {def.label}: {isPending ? 'loading…' : 'all'}
      </option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function SearchBox({
  value,
  placeholder,
  onSearch,
}: {
  value: string;
  placeholder: string;
  onSearch: (next: string) => void;
}) {
  const [draft, setDraft] = useState(value);

  // The URL is the source of truth: a back-button navigation or a click on a
  // different collection has to put the box back in step with it.
  useEffect(() => setDraft(value), [value]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(draft.trim());
      }}
      className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
    >
      <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
        <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-faint">
          <Icon name="search" className="size-4" />
        </span>
        <input
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={cn(inputClass, 'w-full ps-9')}
        />
      </div>
      <button type="submit" className={buttonClass('secondary')}>
        Search
      </button>
      {value ? (
        <button type="button" onClick={() => onSearch('')} className={buttonClass('ghost')}>
          Clear
        </button>
      ) : null}
    </form>
  );
}

export function Pagination({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (next: number) => void;
}) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between border-t border-line px-4 py-3">
      <button
        type="button"
        onClick={() => onPage(page - 1)}
        disabled={page <= 1}
        className={buttonClass('secondary')}
      >
        <Icon name="arrow" className="size-4 rotate-180 rtl:rotate-0" strokeWidth={2.2} />
        Previous
      </button>
      <span className="text-sm text-muted tabular-nums">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        onClick={() => onPage(page + 1)}
        disabled={page >= totalPages}
        className={buttonClass('secondary')}
      >
        Next
        <Icon name="arrow" className="size-4 rtl:rotate-180" strokeWidth={2.2} />
      </button>
    </div>
  );
}
