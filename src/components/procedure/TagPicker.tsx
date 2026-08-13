import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { pb } from '~/lib/pb';
import { queryKeys } from '~/lib/queries';
import type { NewTagDraft } from '~/lib/procedure-editor';
import { draftKey } from '~/lib/procedure-editor';
import { emptyLText, setLocaleText } from '~/lib/lang';
import { cn, inputClass } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';

/**
 * Tags as removable chips with a search box, replacing the native
 * multi-`<select>`. Typing filters across all three names and the slug; a
 * name nobody has used yet becomes a new tag inline — written in Arabic like
 * everything else, translated with the rest of the page, and created on Save.
 */

interface TagOption {
  id: string;
  slug: string;
  name_en: string;
  name_ar: string;
  name_ku: string;
}

function useAllTags() {
  return useQuery({
    // Nested under the tags collection key so a save's invalidation refreshes it.
    queryKey: [...queryKeys.collection('tags'), 'picker'],
    staleTime: 60_000,
    queryFn: async (): Promise<TagOption[]> => {
      const items = await pb
        .collection('tags')
        .getFullList({ sort: 'name_ar', fields: 'id,slug,name_en,name_ar,name_ku' });
      return items as unknown as TagOption[];
    },
  });
}

function tagLabel(tag: TagOption): string {
  return tag.name_ar || tag.name_en || tag.slug;
}

function Chip({ children, isNew, onRemove }: { children: string; isNew?: boolean; onRemove: () => void }) {
  return (
    <span
      dir="auto"
      className={cn(
        'inline-flex items-center gap-1.5 border px-2 py-1 text-sm',
        isNew ? 'border-accent/40 bg-accent-soft text-accent' : 'border-line bg-panel-soft text-body',
      )}
    >
      {children}
      {isNew ? <span className="text-[10px] font-bold uppercase">new</span> : null}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove tag ${children}`}
        className="text-muted transition-colors duration-150 hover:text-danger"
      >
        <ExtraIcon name="close" className="size-3.5" strokeWidth={2.2} />
      </button>
    </span>
  );
}

export default function TagPicker({
  selected,
  newTags,
  onChangeSelected,
  onChangeNewTags,
  error,
}: {
  selected: string[];
  newTags: NewTagDraft[];
  onChangeSelected: (next: string[]) => void;
  onChangeNewTags: (next: NewTagDraft[]) => void;
  error?: string;
}) {
  const { data: allTags = [], isPending } = useAllTags();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const byId = useMemo(() => new Map(allTags.map((tag) => [tag.id, tag])), [allTags]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const available = allTags.filter((tag) => !selected.includes(tag.id));
    if (!q) return available.slice(0, 8);
    return available
      .filter((tag) =>
        [tag.name_ar, tag.name_en, tag.name_ku, tag.slug].some((name) => name.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [allTags, query, selected]);

  const trimmed = query.trim();
  const exactExists = allTags.some((tag) =>
    [tag.name_ar, tag.name_en, tag.name_ku].some((name) => name.trim() === trimmed),
  );
  const canCreate = !!trimmed && !exactExists;

  function addExisting(id: string) {
    onChangeSelected([...selected, id]);
    setQuery('');
    inputRef.current?.focus();
  }

  function addNew() {
    if (!canCreate) return;
    onChangeNewTags([
      ...newTags,
      { key: draftKey('tag'), name: setLocaleText(emptyLText(), 'ar', trimmed) },
    ]);
    setQuery('');
    inputRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = matches[0];
      if (first) addExisting(first.id);
      else addNew();
    } else if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'Backspace' && !query) {
      // Backspace in the empty box removes the last chip, the way every
      // token input behaves.
      if (newTags.length) onChangeNewTags(newTags.slice(0, -1));
      else if (selected.length) onChangeSelected(selected.slice(0, -1));
    }
  }

  return (
    <div>
      {selected.length || newTags.length ? (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {selected.map((id) => (
            <Chip key={id} onRemove={() => onChangeSelected(selected.filter((s) => s !== id))}>
              {byId.has(id) ? tagLabel(byId.get(id)!) : id}
            </Chip>
          ))}
          {newTags.map((tag) => (
            <Chip key={tag.key} isNew onRemove={() => onChangeNewTags(newTags.filter((t) => t.key !== tag.key))}>
              {tag.name.ar || tag.name.en}
            </Chip>
          ))}
        </div>
      ) : null}

      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          dir="auto"
          value={query}
          disabled={isPending}
          placeholder={isPending ? 'Loading tags…' : 'Search tags, or type a new one…'}
          aria-label="Search or add tags"
          className={cn(inputClass, error && 'border-danger focus:border-danger')}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
        />

        {open && (matches.length || canCreate) ? (
          <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto border border-line bg-panel py-1 text-sm shadow-none">
            {matches.map((tag) => (
              <li key={tag.id}>
                <button
                  type="button"
                  // Fires before the input's blur closes the list.
                  onMouseDown={(event) => {
                    event.preventDefault();
                    addExisting(tag.id);
                  }}
                  className="flex w-full items-center justify-between gap-3 px-3 py-1.5 text-start transition-colors duration-150 hover:bg-panel-soft"
                >
                  <span dir="auto" className="text-body">
                    {tagLabel(tag)}
                  </span>
                  <span className="truncate font-mono text-xs text-faint">{tag.slug}</span>
                </button>
              </li>
            ))}
            {canCreate ? (
              <li>
                <button
                  type="button"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    addNew();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-start font-semibold text-accent transition-colors duration-150 hover:bg-panel-soft"
                >
                  <span aria-hidden="true" className="text-base leading-none">
                    +
                  </span>
                  Create tag “{trimmed}”
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>

      {error ? <p className="mt-1 text-xs text-danger-text">{error}</p> : null}
      <p className="mt-1 text-xs text-muted">
        Up to 12 tags. New tags are created when you save, and translated with the rest of the page.
      </p>
    </div>
  );
}
