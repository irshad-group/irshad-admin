import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FieldDef } from '@/lib/admin/registry';
import type { AdminRecord } from '~/lib/queries';
import { fileUrl } from '~/lib/pb';
import { cn } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';

/**
 * The file field, grown up: a drop zone instead of a bare `<input type=file>`,
 * thumbnails with a lightbox for images, and an ✕ on every file.
 *
 * It still speaks the generic form's multipart dialect, because submission
 * reads FormData off the DOM:
 *  - picked/dropped files sit in a real (hidden) input named `field.name` —
 *    drops are pushed into it through the DataTransfer API;
 *  - removing one stored file emits `<input hidden name="field__remove">` per
 *    filename; clearing everything emits `field__clear=on` — exactly the
 *    conventions `buildPayload` already understands.
 *
 * Removals here are *marked*, not performed — nothing changes until Save,
 * same as every other input on the form, and each mark can be undone.
 */

const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|avif|svg)$/i;

function storedFiles(record: AdminRecord | null, field: FieldDef): string[] {
  const value = record?.[field.name];
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === 'string' && value) return [value];
  return [];
}

interface LightboxState {
  url: string;
  name: string;
}

function Lightbox({ shown, onClose }: { shown: LightboxState; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  /*
   * Portalled to <body>: the app's <main> carries a transform animation
   * (animate-rise, fill-mode both), which makes it the containing block for
   * fixed descendants — rendered in place, this overlay would be trapped
   * inside the scrolling content column instead of covering the viewport.
   */
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={shown.name}
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-ink-950/85 p-6 animate-fade-in"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close preview"
        className="absolute top-4 end-4 p-2 text-white/80 transition-colors duration-150 hover:text-white"
      >
        <ExtraIcon name="close" className="size-6" strokeWidth={2.2} />
      </button>
      <img
        src={shown.url}
        alt={shown.name}
        className="max-h-[85vh] max-w-full border border-white/20 object-contain"
        onClick={(event) => event.stopPropagation()}
      />
      <p className="max-w-full truncate font-mono text-xs text-white/80">{shown.name}</p>
    </div>,
    document.body,
  );
}

function Tile({
  imageUrl,
  name,
  note,
  noteTone = 'accent',
  removed,
  onOpen,
  onRemove,
  onUndo,
}: {
  /** Thumb URL when the file is an image; text chip otherwise. */
  imageUrl: string | null;
  name: string;
  note?: string;
  noteTone?: 'accent' | 'warn';
  removed?: boolean;
  onOpen?: () => void;
  onRemove: () => void;
  onUndo?: () => void;
}) {
  return (
    <li className={cn('relative w-28', removed && 'opacity-45')}>
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen || removed}
        title={onOpen ? `Preview ${name}` : name}
        className={cn(
          'flex size-28 w-full items-center justify-center overflow-hidden border border-line bg-panel-soft',
          onOpen && !removed && 'cursor-zoom-in transition-colors duration-150 hover:border-accent',
        )}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={name} className="size-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1 px-1 text-faint">
            <ExtraIcon name="upload" className="size-5 rotate-180" />
            <span className="max-w-24 truncate font-mono text-[10px]">{name}</span>
          </span>
        )}
      </button>

      {removed ? (
        <button
          type="button"
          onClick={onUndo}
          className="absolute inset-0 flex items-center justify-center bg-ink-950/50 text-xs font-bold text-white"
        >
          Undo
        </button>
      ) : (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          className="absolute -top-2 -end-2 flex size-6 items-center justify-center border border-line bg-panel text-muted shadow-none transition-colors duration-150 hover:border-danger hover:text-danger"
        >
          <ExtraIcon name="close" className="size-3.5" strokeWidth={2.4} />
        </button>
      )}

      <p className="mt-1 truncate font-mono text-[10px] text-muted" title={name}>
        {name}
      </p>
      {note && !removed ? (
        <p className={cn('text-[10px] font-bold uppercase', noteTone === 'warn' ? 'text-warn-text' : 'text-accent')}>
          {note}
        </p>
      ) : null}
      {removed ? <p className="text-[10px] font-bold text-danger-text uppercase">will remove</p> : null}
    </li>
  );
}

export default function FileDropField({ field, record }: { field: FieldDef; record: AdminRecord | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<File[]>([]);
  const [removals, setRemovals] = useState<ReadonlySet<string>>(new Set());
  const [clearAll, setClearAll] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const existing = storedFiles(record, field);
  const imagesOnly = (field.accept ?? '').trim() === 'image/*';

  // Object URLs for previewing files that are not uploaded yet.
  const chosenUrls = useMemo(
    () => chosen.map((file) => (file.type.startsWith('image/') ? URL.createObjectURL(file) : null)),
    [chosen],
  );
  useEffect(
    () => () => {
      for (const url of chosenUrls) if (url) URL.revokeObjectURL(url);
    },
    [chosenUrls],
  );

  /** The hidden input is the single source FormData reads; mirror state into it. */
  function commitFiles(files: File[]) {
    const kept = field.multiple ? files : files.slice(-1);
    const transfer = new DataTransfer();
    for (const file of kept) transfer.items.add(file);
    if (inputRef.current) inputRef.current.files = transfer.files;
    setChosen(kept);
    // An upload beats a pending "clear": buildPayload would otherwise drop it.
    if (kept.length) setClearAll(false);
  }

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const incoming = Array.from(list).filter(
      (file) => !imagesOnly || file.type.startsWith('image/'),
    );
    if (!incoming.length) return;
    commitFiles(field.multiple ? [...chosen, ...incoming] : incoming);
  }

  const replacesCurrent = !field.multiple && !!existing.length && !!chosen.length;

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-body">
        {field.label}
        {field.required ? <span className="ms-0.5 text-danger-text">*</span> : null}
      </span>

      {existing.length || chosen.length ? (
        <ul className="mb-2 flex flex-wrap gap-4">
          {record
            ? existing.map((filename) => {
                const isImage = IMAGE_EXTENSIONS.test(filename);
                const marked = clearAll || removals.has(filename);
                return (
                  <Tile
                    key={filename}
                    imageUrl={isImage ? fileUrl(record, filename, '200x200') : null}
                    name={filename}
                    note={replacesCurrent ? 'will be replaced' : undefined}
                    noteTone="warn"
                    removed={marked && !replacesCurrent}
                    onOpen={isImage ? () => setLightbox({ url: fileUrl(record, filename), name: filename }) : undefined}
                    onRemove={() => {
                      if (field.multiple) setRemovals(new Set(removals).add(filename));
                      else setClearAll(true);
                    }}
                    onUndo={() => {
                      if (field.multiple) {
                        const next = new Set(removals);
                        next.delete(filename);
                        setRemovals(next);
                      }
                      setClearAll(false);
                    }}
                  />
                );
              })
            : null}
          {chosen.map((file, index) => (
            <Tile
              key={`${file.name}-${index}`}
              imageUrl={chosenUrls[index] ?? null}
              name={file.name}
              note="new"
              onOpen={chosenUrls[index] ? () => setLightbox({ url: chosenUrls[index]!, name: file.name }) : undefined}
              onRemove={() => commitFiles(chosen.filter((_, i) => i !== index))}
            />
          ))}
        </ul>
      ) : null}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          addFiles(event.dataTransfer.files);
        }}
        className={cn(
          'flex flex-col items-center gap-1 border border-dashed px-4 py-5 text-center transition-colors duration-150',
          dragOver ? 'border-accent bg-accent-soft' : 'border-line bg-panel',
        )}
      >
        <ExtraIcon name="upload" className={cn('size-5', dragOver ? 'text-accent' : 'text-faint')} />
        <p className="text-sm text-body">
          {field.multiple ? 'Drop files here, or ' : existing.length ? 'Drop a replacement here, or ' : 'Drop a file here, or '}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-accent underline transition-opacity duration-150 hover:opacity-75"
          >
            browse
          </button>
        </p>
        <p className="text-xs text-faint">{field.accept ?? 'Any file type'}</p>
      </div>

      {/* The real input FormData reads; drops are pushed into it above. */}
      <input
        ref={inputRef}
        id={field.name}
        name={field.name}
        type="file"
        accept={field.accept}
        multiple={field.multiple}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(event) => addFiles(event.target.files)}
      />
      {clearAll && !chosen.length ? <input type="hidden" name={`${field.name}__clear`} value="on" /> : null}
      {[...removals].map((filename) => (
        <input key={filename} type="hidden" name={`${field.name}__remove`} value={filename} />
      ))}

      <p className="mt-1 text-xs text-muted">
        {field.help ??
          (field.multiple
            ? 'New files are added to the ones above. Removals happen when you save.'
            : 'Nothing changes until you press Save.')}
      </p>

      {lightbox ? <Lightbox shown={lightbox} onClose={() => setLightbox(null)} /> : null}
    </div>
  );
}
