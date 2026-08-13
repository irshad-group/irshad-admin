import { useRef } from 'react';
import type { DocDraft, DraftErrors, StepDraft } from '~/lib/procedure-editor';
import { DOC_PARENT_PROCEDURE, emptyDoc } from '~/lib/procedure-editor';
import { fileUrl } from '~/lib/pb';
import { cn, inputClass } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';
import LangInput from '~/components/procedure/LangInput';

/**
 * Downloadable forms and documents, attached right here instead of on their
 * own admin page. Each row is one `files` record: a title, an upload or an
 * external URL, and where it hangs — the procedure as a whole or one of its
 * steps (PocketBase allows exactly one of the two).
 */

const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,image/jpeg,image/png';

function UploadControl({ doc, onChange }: { doc: DocDraft; onChange: (patch: Partial<DocDraft>) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const kept = doc.existingFile && !doc.removeFile;

  return (
    <div className="space-y-1.5">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          if (file) onChange({ file, removeFile: false });
        }}
      />

      {doc.file ? (
        <span className="flex items-center gap-2 border border-line bg-panel-soft px-2 py-1.5">
          <ExtraIcon name="upload" className="size-4 shrink-0 text-accent" />
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-body">{doc.file.name}</span>
          <span className="shrink-0 text-[10px] font-bold text-accent uppercase">will upload</span>
          <button
            type="button"
            aria-label="Discard chosen file"
            onClick={() => {
              onChange({ file: null });
              if (inputRef.current) inputRef.current.value = '';
            }}
            className="shrink-0 text-muted hover:text-danger"
          >
            <ExtraIcon name="close" className="size-3.5" strokeWidth={2.2} />
          </button>
        </span>
      ) : kept ? (
        <span className="flex items-center gap-2 border border-line bg-panel-soft px-2 py-1.5">
          <ExtraIcon name="upload" className="size-4 shrink-0 text-success-text" />
          {doc.fileRecord?.collectionId ? (
            <a
              href={fileUrl(doc.fileRecord, doc.existingFile!)}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 flex-1 truncate font-mono text-xs text-accent transition-opacity duration-150 hover:opacity-75"
            >
              {doc.existingFile}
            </a>
          ) : (
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-body">{doc.existingFile}</span>
          )}
          <button
            type="button"
            aria-label="Remove the stored file"
            onClick={() => onChange({ removeFile: true })}
            className="shrink-0 text-muted hover:text-danger"
          >
            <ExtraIcon name="trash" className="size-3.5" />
          </button>
        </span>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 border border-line px-2.5 py-1.5 text-xs font-semibold text-body transition-colors duration-150 hover:border-accent hover:text-accent"
        >
          <ExtraIcon name="upload" className="size-3.5" />
          {doc.file || kept ? 'Replace file' : 'Choose file'}
        </button>
        {doc.removeFile && doc.existingFile ? (
          <button
            type="button"
            onClick={() => onChange({ removeFile: false })}
            className="text-xs font-semibold text-warn-text hover:underline"
          >
            File will be removed on save — keep it
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function DocsSection({
  docs,
  steps,
  onChange,
  onRemove,
  errors,
  onTranslateField,
  translating,
}: {
  docs: DocDraft[];
  steps: StepDraft[];
  onChange: (next: DocDraft[]) => void;
  onRemove: (doc: DocDraft) => void;
  errors: DraftErrors;
  onTranslateField: (key: string) => void;
  translating: boolean;
}) {
  const update = (key: string, patch: Partial<DocDraft>) =>
    onChange(docs.map((doc) => (doc.key === key ? { ...doc, ...patch } : doc)));

  return (
    <div>
      <ul className="space-y-3">
        {docs.map((doc) => {
          const saveError = errors[`doc.${doc.key}.save`];
          const sourceError = errors[`doc.${doc.key}.source`];
          return (
            <li key={doc.key} className="space-y-4 border border-line bg-panel p-3">
              {saveError ? <p className="text-xs font-semibold text-danger-text">{saveError}</p> : null}

              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <LangInput
                    label="Document title"
                    required
                    value={doc.title}
                    onChange={(next) => update(doc.key, { title: next })}
                    onTranslate={() => onTranslateField(`d.${doc.key}.title`)}
                    translating={translating}
                    errors={{
                      ar: errors[`doc.${doc.key}.title.ar`],
                      en: errors[`doc.${doc.key}.title.en`],
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(doc)}
                  aria-label="Remove document"
                  className="mt-6 shrink-0 p-1 text-muted transition-colors duration-150 hover:text-danger"
                >
                  <ExtraIcon name="trash" className="size-4" />
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-1 text-sm font-medium text-body">File</p>
                  <UploadControl doc={doc} onChange={(patch) => update(doc.key, patch)} />
                </div>
                <div>
                  <label htmlFor={`doc-url-${doc.key}`} className="mb-1 block text-sm font-medium text-body">
                    …or external URL
                  </label>
                  <input
                    id={`doc-url-${doc.key}`}
                    type="url"
                    dir="ltr"
                    value={doc.external_url}
                    placeholder="https://…"
                    onChange={(event) => update(doc.key, { external_url: event.target.value })}
                    className={cn(inputClass, sourceError && 'border-danger focus:border-danger')}
                  />
                  <p className="mt-1 text-xs text-muted">
                    For forms the directorate hosts itself rather than supplying to us.
                  </p>
                </div>
              </div>
              {sourceError ? <p className="text-xs text-danger-text">{sourceError}</p> : null}

              <div>
                <label htmlFor={`doc-parent-${doc.key}`} className="mb-1 block text-sm font-medium text-body">
                  Attached to
                </label>
                <select
                  id={`doc-parent-${doc.key}`}
                  value={doc.parent}
                  onChange={(event) => update(doc.key, { parent: event.target.value })}
                  className={inputClass}
                >
                  <option value={DOC_PARENT_PROCEDURE}>The whole procedure</option>
                  {steps.map((step, index) => (
                    <option key={step.key} value={step.key}>
                      Step {index + 1} — {step.title.ar || step.title.en || 'untitled'}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={() => onChange([...docs, emptyDoc()])}
        className={cn(
          'mt-3 flex w-full items-center justify-center gap-2 border border-dashed border-line px-3 py-2.5',
          'text-sm font-semibold text-muted transition-colors duration-150 hover:border-accent hover:text-accent',
        )}
      >
        <span aria-hidden="true" className="text-base leading-none">
          +
        </span>
        Add form or document
      </button>
    </div>
  );
}
