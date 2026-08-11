import { useState } from 'react';
import type { CollectionDef, FieldDef } from '@/lib/admin/registry';
import { storedFieldNames } from '@/lib/admin/registry';
import { checkSingleTarget, parseForm } from '@/lib/admin/schema';
import type { ContentLocale } from '@/types/pb';
import { errorMessage, fieldErrors, fileUrl } from '~/lib/pb';
import { localeDirection, localeLabels } from '~/lib/i18n';
import type { AdminRecord } from '~/lib/queries';
import { useRelationOptions, useSaveRecord } from '~/lib/queries';
import { Alert, buttonClass, cn, inputClass } from '~/components/ui';

/**
 * One form for all eighteen collections, generated from the registry.
 *
 * Every input is controlled. That was a deliberate decision in the Next admin
 * and it still holds here: a rejected save must not throw away a long
 * rich-text description the editor just typed.
 *
 * Validation reuses `@/lib/admin/schema` unchanged, so the rules the Server
 * Action used to enforce are the rules this form enforces. Neither is the real
 * authorization — the PocketBase API rules are, and they assume a hostile
 * client that skipped this form entirely.
 */

type Values = Record<string, unknown>;

const LOCALE_TABS: readonly ContentLocale[] = ['en', 'ar', 'ku'];

function FieldLabel({
  htmlFor,
  children,
  required,
}: {
  htmlFor: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-body">
      {children}
      {required ? <span className="ms-0.5 text-danger-text">*</span> : null}
    </label>
  );
}

function RelationInput({
  field,
  name,
  value,
  onChange,
  className,
}: {
  field: FieldDef;
  name: string;
  value: unknown;
  onChange: (next: unknown) => void;
  className: string;
}) {
  const { data: options = [], isPending } = useRelationOptions(field.relation?.collection);

  if (field.relation?.multiple) {
    const selected = Array.isArray(value) ? value.map(String) : [];
    return (
      <select
        id={name}
        name={name}
        multiple
        size={Math.min(8, Math.max(4, options.length))}
        value={selected}
        disabled={isPending}
        onChange={(event) =>
          onChange(Array.from(event.target.selectedOptions).map((option) => option.value))
        }
        className={className}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <select
      id={name}
      name={name}
      value={value === undefined || value === null ? '' : String(value)}
      disabled={isPending}
      onChange={(event) => onChange(event.target.value)}
      className={className}
    >
      <option value="">{isPending ? 'Loading…' : '—'}</option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function ScalarInput({
  field,
  name,
  value,
  onChange,
  dir,
  error,
}: {
  field: FieldDef;
  name: string;
  value: unknown;
  onChange: (next: unknown) => void;
  dir?: 'ltr' | 'rtl';
  error?: string;
}) {
  const text = value === undefined || value === null ? '' : String(value);
  const className = cn(inputClass, error && 'border-danger focus:border-danger');
  const shared = { id: name, name, dir, 'aria-invalid': error ? true : undefined, className };

  switch (field.kind) {
    case 'textarea':
      return (
        <textarea {...shared} rows={3} value={text} onChange={(e) => onChange(e.target.value)} />
      );
    case 'editor':
      return (
        <textarea
          {...shared}
          rows={8}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          className={cn(className, 'font-mono text-xs')}
        />
      );
    case 'json':
      // Always LTR: the punctuation is JSON's, not the content's, and mirroring
      // it puts the braces on the wrong side of an Arabic value.
      return (
        <textarea
          {...shared}
          dir="ltr"
          rows={9}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          className={cn(className, 'font-mono text-xs')}
        />
      );
    case 'bool':
      return (
        <label className="inline-flex items-center gap-2">
          <input
            id={name}
            name={name}
            type="checkbox"
            checked={value === true}
            onChange={(e) => onChange(e.target.checked)}
            className="size-4 accent-primary"
          />
          <span className="text-sm text-body">{field.label}</span>
        </label>
      );
    case 'number':
      return (
        <input
          {...shared}
          type="number"
          min={field.min}
          max={field.max}
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'email':
      return (
        <input {...shared} type="email" value={text} onChange={(e) => onChange(e.target.value)} />
      );
    case 'url':
      return (
        <input {...shared} type="url" value={text} onChange={(e) => onChange(e.target.value)} />
      );
    case 'date':
      return (
        <input
          {...shared}
          type="date"
          value={text.slice(0, 10)}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'select':
      return (
        <select {...shared} value={text} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      );
    case 'relation':
      return (
        <RelationInput
          field={field}
          name={name}
          value={value}
          onChange={onChange}
          className={className}
        />
      );
    default:
      return (
        <input {...shared} type="text" value={text} onChange={(e) => onChange(e.target.value)} />
      );
  }
}

/**
 * All three languages at once rather than behind a switcher, so an editor can
 * see at a glance which are still empty. Content here is routinely only partly
 * translated and that gap is the thing worth surfacing.
 */
function TranslatableGroup({
  field,
  values,
  setValue,
  errors,
}: {
  field: FieldDef;
  values: Values;
  setValue: (name: string, next: unknown) => void;
  errors: Record<string, string>;
}) {
  return (
    <fieldset className="border border-line p-3">
      <legend className="px-1 text-sm font-medium text-body">
        {field.label}
        {field.required ? <span className="ms-0.5 text-danger-text">*</span> : null}
      </legend>

      <div className="grid gap-3 md:grid-cols-3">
        {LOCALE_TABS.map((locale) => {
          const name = `${field.name}_${locale}`;
          const value = values[name];
          const empty = !String(value ?? '').trim();
          return (
            <div key={name}>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor={name} className="text-xs font-medium text-muted">
                  {localeLabels[locale]}
                </label>
                {empty ? <span className="text-xs font-medium text-warn-text">empty</span> : null}
              </div>
              <ScalarInput
                field={field}
                name={name}
                value={value}
                onChange={(next) => setValue(name, next)}
                dir={localeDirection[locale]}
                error={errors[name]}
              />
              {errors[name] ? <p className="mt-1 text-xs text-danger-text">{errors[name]}</p> : null}
            </div>
          );
        })}
      </div>
      {field.help ? <p className="mt-2 text-xs text-muted">{field.help}</p> : null}
    </fieldset>
  );
}

function currentFiles(record: AdminRecord | null, field: FieldDef): string[] {
  const value = record?.[field.name];
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === 'string' && value) return [value];
  return [];
}

const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|avif|svg)$/i;

function FileField({ field, record }: { field: FieldDef; record: AdminRecord | null }) {
  const files = currentFiles(record, field);

  return (
    <div>
      <FieldLabel htmlFor={field.name} required={field.required}>
        {field.label}
      </FieldLabel>

      {files.length && record ? (
        <ul className="mb-2 flex flex-wrap gap-3">
          {files.map((filename) => (
            <li
              key={filename}
              className="flex items-center gap-2 bg-panel-soft px-2 py-1.5 border border-line"
            >
              {IMAGE_EXTENSIONS.test(filename) ? (
                <img
                  src={fileUrl(record, filename, '80x80')}
                  alt=""
                  className="size-10 object-cover"
                />
              ) : null}
              <a
                href={fileUrl(record, filename)}
                target="_blank"
                rel="noreferrer"
                className="max-w-48 truncate font-mono text-xs text-accent transition-opacity duration-150 hover:opacity-75"
              >
                {filename}
              </a>
              {field.multiple ? (
                <label className="inline-flex items-center gap-1 text-xs text-body">
                  <input
                    type="checkbox"
                    name={`${field.name}__remove`}
                    value={filename}
                    className="size-3.5 accent-danger"
                  />
                  remove
                </label>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <input
        id={field.name}
        name={field.name}
        type="file"
        accept={field.accept}
        multiple={field.multiple}
        className="text-sm"
      />

      {files.length ? (
        <label className="mt-1.5 flex items-center gap-2">
          <input
            type="checkbox"
            name={`${field.name}__clear`}
            className="size-4 accent-primary"
          />
          <span className="text-xs text-body">
            {field.multiple ? 'Remove all files' : 'Remove the current file'}
          </span>
        </label>
      ) : null}

      <p className="mt-1 text-xs text-muted">
        {field.help ??
          (field.multiple
            ? 'New files are added to the ones above; nothing is replaced.'
            : 'Leave empty to keep the current file.')}
      </p>
    </div>
  );
}

function initialValues(def: CollectionDef, record: AdminRecord | null): Values {
  const values: Values = {};
  for (const field of def.fields) {
    if (field.kind === 'file') continue;
    for (const stored of storedFieldNames(field)) {
      const current = record?.[stored];
      // A JSON field holds a parsed value; the textarea needs it back as text.
      values[stored] =
        field.kind === 'json'
          ? current == null
            ? ''
            : JSON.stringify(current, null, 2)
          : (current ?? (field.relation?.multiple ? [] : ''));
    }
  }
  return values;
}

export default function EntityForm({
  def,
  record,
  onSaved,
  onCancel,
}: {
  def: CollectionDef;
  record: AdminRecord | null;
  onSaved: (saved: AdminRecord, created: boolean) => void;
  onCancel: () => void;
}) {
  const save = useSaveRecord(def, record?.id ?? null);
  const [values, setValues] = useState<Values>(() => initialValues(def, record));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const setValue = (name: string, next: unknown) =>
    setValues((prev) => ({ ...prev, [name]: next }));

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    const parsed = parseForm(def, formData);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      setMessage('Please correct the highlighted fields.');
      return;
    }

    const conflict = checkSingleTarget(def.name, parsed.data);
    if (conflict) {
      setErrors({});
      setMessage(conflict);
      return;
    }

    setErrors({});
    setMessage(null);
    save.mutate(
      { data: parsed.data, formData },
      {
        onSuccess: (saved) => onSaved(saved, !record),
        onError: (error) => {
          const detail = fieldErrors(error);
          setErrors(detail);
          setMessage(
            Object.keys(detail).length
              ? 'PocketBase rejected the record.'
              : errorMessage(error, 'Could not save.'),
          );
        },
      },
    );
  }

  /*
   * PocketBase rejects on fields this form does not render — `password` when
   * creating a user, `email` on an auth record a non-superuser may not change.
   * Without this they would vanish into a bare "rejected" and leave the editor
   * with no idea what to fix.
   */
  const rendered = new Set(
    def.fields.filter((f) => f.kind !== 'file').flatMap((f) => storedFieldNames(f)),
  );
  const unattached = Object.entries(errors).filter(([name]) => !rendered.has(name));

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {message ? (
        <Alert tone="error">
          {message}
          {unattached.length ? (
            <ul className="mt-1 list-disc ps-5">
              {unattached.map(([name, detail]) => (
                <li key={name}>
                  <span className="font-mono text-xs">{name}</span>: {detail}
                </li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}

      {def.fields.map((field) => {
        if (field.kind === 'file') {
          return <FileField key={field.name} field={field} record={record} />;
        }

        if (field.translatable) {
          return (
            <TranslatableGroup
              key={field.name}
              field={field}
              values={values}
              setValue={setValue}
              errors={errors}
            />
          );
        }

        if (field.kind === 'bool') {
          return (
            <div key={field.name}>
              <ScalarInput
                field={field}
                name={field.name}
                value={values[field.name]}
                onChange={(next) => setValue(field.name, next)}
              />
              {field.help ? <p className="mt-1 text-xs text-muted">{field.help}</p> : null}
            </div>
          );
        }

        return (
          <div key={field.name}>
            <FieldLabel htmlFor={field.name} required={field.required}>
              {field.label}
            </FieldLabel>
            <ScalarInput
              field={field}
              name={field.name}
              value={values[field.name]}
              onChange={(next) => setValue(field.name, next)}
              error={errors[field.name]}
            />
            {errors[field.name] ? (
              <p className="mt-1 text-xs text-danger-text">{errors[field.name]}</p>
            ) : null}
            {field.help ? <p className="mt-1 text-xs text-muted">{field.help}</p> : null}
          </div>
        );
      })}

      <div className="flex items-center gap-3 border-t border-line pt-4">
        <button type="submit" disabled={save.isPending} className={buttonClass('primary')}>
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={onCancel} className={buttonClass('secondary')}>
          Cancel
        </button>
        <span className="text-xs text-faint">Nothing is saved until you press Save.</span>
      </div>
    </form>
  );
}
