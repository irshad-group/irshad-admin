import { useMemo, useRef, useState } from 'react';
import { marked } from 'marked';
import { cn, inputClass } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';

/**
 * The Markdown editor behind every rich-text field, now that content is
 * Markdown rather than HTML: a toolbar over a plain textarea, with a Preview
 * tab rendered by `marked`.
 *
 * Two contracts worth knowing:
 *  - The textarea stays mounted (hidden, not unmounted) while previewing —
 *    the generic form reads it out of FormData by name, and an unmounted
 *    control simply would not submit.
 *  - Raw HTML is escaped before rendering, so the preview shows only what
 *    Markdown itself produces. Content is moving *away* from HTML; pasted
 *    tags should look like the text they now are.
 */

function renderMarkdown(source: string): string {
  const escaped = source.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return marked.parse(escaped, { async: false, gfm: true, breaks: true });
}

interface Selection {
  start: number;
  end: number;
}

function replaceRange(value: string, sel: Selection, text: string): string {
  return value.slice(0, sel.start) + text + value.slice(sel.end);
}

export default function MarkdownEditor({
  id,
  name,
  value,
  onChange,
  dir,
  lang,
  rows = 8,
  invalid,
}: {
  id?: string;
  /** Present when the surrounding form submits via FormData. */
  name?: string;
  value: string;
  onChange: (next: string) => void;
  dir?: 'ltr' | 'rtl';
  lang?: string;
  rows?: number;
  invalid?: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);

  const html = useMemo(() => (preview ? renderMarkdown(value) : ''), [preview, value]);

  function edit(mutate: (value: string, sel: Selection) => { next: string; select: Selection }) {
    const area = textareaRef.current;
    if (!area) return;
    const { next, select } = mutate(area.value, { start: area.selectionStart, end: area.selectionEnd });
    onChange(next);
    // Restore focus and selection after React repaints the controlled value.
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(select.start, select.end);
    });
  }

  /** Wraps the selection (or drops a placeholder) in `marker … marker`. */
  const wrap = (marker: string, placeholder: string) =>
    edit((current, sel) => {
      const selected = current.slice(sel.start, sel.end) || placeholder;
      const next = replaceRange(current, sel, `${marker}${selected}${marker}`);
      return {
        next,
        select: { start: sel.start + marker.length, end: sel.start + marker.length + selected.length },
      };
    });

  /** Prefixes every line touched by the selection — headings, lists, quotes. */
  const prefixLines = (prefix: (index: number) => string) =>
    edit((current, sel) => {
      const lineStart = current.lastIndexOf('\n', sel.start - 1) + 1;
      const lineEndRaw = current.indexOf('\n', sel.end);
      const lineEnd = lineEndRaw === -1 ? current.length : lineEndRaw;
      const block = current.slice(lineStart, lineEnd);
      const prefixed = block
        .split('\n')
        .map((line, index) => `${prefix(index)}${line}`)
        .join('\n');
      const next = current.slice(0, lineStart) + prefixed + current.slice(lineEnd);
      return { next, select: { start: lineStart, end: lineStart + prefixed.length } };
    });

  const insertLink = () =>
    edit((current, sel) => {
      const selected = current.slice(sel.start, sel.end) || 'link text';
      const text = `[${selected}](https://)`;
      const next = replaceRange(current, sel, text);
      const urlStart = sel.start + selected.length + 3;
      return { next, select: { start: urlStart, end: urlStart + 8 } };
    });

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.metaKey || event.ctrlKey)) return;
    if (event.key === 'b') {
      event.preventDefault();
      wrap('**', 'bold');
    } else if (event.key === 'i') {
      event.preventDefault();
      wrap('*', 'italic');
    }
  }

  const tool =
    'inline-flex min-w-7 items-center justify-center border border-line bg-panel px-1.5 py-1 text-xs font-semibold text-body transition-colors duration-150 hover:border-accent hover:text-accent';

  return (
    <div className={cn('border', invalid ? 'border-danger' : 'border-line')}>
      <div className="flex flex-wrap items-center gap-1 border-b border-line-soft bg-panel-soft px-2 py-1.5">
        <button type="button" onClick={() => wrap('**', 'bold')} title="Bold (⌘B)" className={cn(tool, 'font-extrabold')}>
          B
        </button>
        <button type="button" onClick={() => wrap('*', 'italic')} title="Italic (⌘I)" className={cn(tool, 'italic')}>
          I
        </button>
        <button type="button" onClick={() => prefixLines(() => '## ')} title="Heading" className={tool}>
          H
        </button>
        <button type="button" onClick={insertLink} title="Link" className={tool}>
          <ExtraIcon name="link" className="size-3.5" />
        </button>
        <button type="button" onClick={() => prefixLines(() => '- ')} title="Bulleted list" className={tool}>
          •&nbsp;–
        </button>
        <button type="button" onClick={() => prefixLines((i) => `${i + 1}. `)} title="Numbered list" className={tool}>
          1.
        </button>
        <button type="button" onClick={() => prefixLines(() => '> ')} title="Quote" className={tool}>
          &rdquo;
        </button>

        <div className="ms-auto inline-flex" role="tablist" aria-label="Editor mode">
          <button
            type="button"
            role="tab"
            aria-selected={!preview}
            onClick={() => setPreview(false)}
            className={cn(
              'border px-2 py-1 text-xs font-semibold transition-colors duration-150',
              !preview ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-panel text-muted hover:text-body',
            )}
          >
            Write
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={preview}
            onClick={() => setPreview(true)}
            className={cn(
              'border-s-0 border px-2 py-1 text-xs font-semibold transition-colors duration-150',
              preview ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-panel text-muted hover:text-body',
            )}
          >
            Preview
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        id={id}
        name={name}
        dir={dir}
        lang={lang}
        rows={rows}
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        className={cn(
          inputClass,
          'border-0 font-mono text-xs leading-relaxed focus:border-0',
          preview && 'hidden',
        )}
      />

      {preview ? (
        <div
          dir={dir}
          lang={lang}
          className="md-preview px-3 py-2.5 text-sm"
          style={{ minHeight: `${rows * 1.5}rem` }}
          // Rendered from the editor's own Markdown with raw HTML escaped above.
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : null}

      <p className="border-t border-line-soft px-2.5 py-1 text-[11px] text-faint">
        Markdown — **bold**, *italic*, ## heading, - list, [link](url)
      </p>
    </div>
  );
}
