import { useId, useState } from 'react';
import type { LText, SecondaryLocale } from '~/lib/lang';
import { localeState, setLocaleText } from '~/lib/lang';
import { cn, inputClass } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';
import MarkdownEditor from '~/components/MarkdownEditor';

/**
 * A translatable field, Arabic first.
 *
 * Editors author in Arabic, so Arabic is the one input always on screen. The
 * other locales collapse into two chips that wear their state — filled, empty,
 * or stale because the Arabic moved on after they were translated — and expand
 * on demand for review. This is what keeps a form with four translatable
 * fields from being twelve inputs tall.
 */

export interface LangErrors {
  ar?: string;
  en?: string;
  ku?: string;
}

type Kind = 'text' | 'textarea' | 'editor';

const CHIP_TONES = {
  empty: 'border-line bg-panel-soft text-muted',
  filled: 'border-success-line bg-success-soft text-success-text',
  stale: 'border-warn-text/25 bg-warn-soft text-warn-text',
} as const;

const CHIP_HINTS = {
  empty: 'Not translated yet',
  filled: 'Translated',
  stale: 'The Arabic changed after this was translated — review it',
} as const;

const LOCALE_TITLES: Record<SecondaryLocale, string> = { en: 'English', ku: 'کوردی (Kurdish)' };

function LocaleChip({
  locale,
  value,
  open,
  onToggle,
}: {
  locale: SecondaryLocale;
  value: LText;
  open: boolean;
  onToggle: () => void;
}) {
  const state = localeState(value, locale);
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      title={`${LOCALE_TITLES[locale]} — ${CHIP_HINTS[state]}`}
      className={cn(
        'inline-flex items-center gap-1 border px-1.5 py-0.5 text-[11px] font-bold uppercase transition-colors duration-150',
        CHIP_TONES[state],
        open && 'outline-1 outline-accent',
      )}
    >
      {locale}
      <span aria-hidden="true">{state === 'filled' ? '✓' : state === 'stale' ? '↻' : '+'}</span>
    </button>
  );
}

function Input({
  kind,
  id,
  dir,
  lang,
  value,
  compact,
  invalid,
  onChange,
}: {
  kind: Kind;
  id: string;
  dir: 'ltr' | 'rtl';
  lang: string;
  value: string;
  compact?: boolean;
  invalid?: boolean;
  onChange: (next: string) => void;
}) {
  const className = cn(inputClass, invalid && 'border-danger focus:border-danger');
  const shared = { id, dir, lang, value, 'aria-invalid': invalid || undefined };

  if (kind === 'textarea') {
    return (
      <textarea
        {...shared}
        rows={compact ? 2 : 3}
        className={className}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  if (kind === 'editor') {
    return (
      <MarkdownEditor
        id={id}
        value={value}
        onChange={onChange}
        dir={dir}
        lang={lang}
        rows={compact ? 5 : 8}
        invalid={invalid}
      />
    );
  }
  return <input {...shared} type="text" className={className} onChange={(e) => onChange(e.target.value)} />;
}

export default function LangInput({
  label,
  kind = 'text',
  required,
  help,
  value,
  onChange,
  onTranslate,
  translating,
  errors,
}: {
  label: string;
  kind?: Kind;
  required?: boolean;
  help?: string;
  value: LText;
  onChange: (next: LText) => void;
  /** Translate just this field. Omit to leave only the page-level button. */
  onTranslate?: () => void;
  translating?: boolean;
  errors?: LangErrors;
}) {
  const idBase = useId();
  const [open, setOpen] = useState<Record<SecondaryLocale, boolean>>({ en: false, ku: false });

  // An error in a collapsed locale must not stay invisible.
  const isOpen = (locale: SecondaryLocale) => open[locale] || !!errors?.[locale];

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <label htmlFor={`${idBase}-ar`} className="text-sm font-medium text-body">
          {label}
          {required ? <span className="ms-0.5 text-danger-text">*</span> : null}
        </label>
        <span className="ms-auto inline-flex items-center gap-1">
          {(['en', 'ku'] as const).map((locale) => (
            <LocaleChip
              key={locale}
              locale={locale}
              value={value}
              open={isOpen(locale)}
              onToggle={() => setOpen((prev) => ({ ...prev, [locale]: !isOpen(locale) }))}
            />
          ))}
          {onTranslate ? (
            <button
              type="button"
              onClick={onTranslate}
              disabled={translating || !value.ar.trim()}
              title="Translate this field to English and Kurdish"
              className="inline-flex items-center border border-line px-1.5 py-0.5 text-muted transition-colors duration-150 hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ExtraIcon name="sparkle" className={cn('size-3.5', translating && 'animate-pulse')} />
            </button>
          ) : null}
        </span>
      </div>

      <Input
        kind={kind}
        id={`${idBase}-ar`}
        dir="rtl"
        lang="ar"
        value={value.ar}
        invalid={!!errors?.ar}
        onChange={(next) => onChange(setLocaleText(value, 'ar', next))}
      />
      {errors?.ar ? <p className="mt-1 text-xs text-danger-text">{errors.ar}</p> : null}

      {(['en', 'ku'] as const).map((locale) =>
        isOpen(locale) ? (
          <div key={locale} className="mt-2 border-s-2 border-line ps-3">
            <label
              htmlFor={`${idBase}-${locale}`}
              className="mb-1 flex items-center gap-2 text-xs font-medium text-muted"
            >
              {LOCALE_TITLES[locale]}
              {localeState(value, locale) === 'stale' ? (
                <span className="font-semibold text-warn-text">outdated — the Arabic changed</span>
              ) : null}
            </label>
            <Input
              kind={kind}
              id={`${idBase}-${locale}`}
              dir={locale === 'ku' ? 'rtl' : 'ltr'}
              lang={locale}
              value={value[locale]}
              compact
              invalid={!!errors?.[locale]}
              onChange={(next) => onChange(setLocaleText(value, locale, next))}
            />
            {errors?.[locale] ? <p className="mt-1 text-xs text-danger-text">{errors[locale]}</p> : null}
          </div>
        ) : null,
      )}

      {help ? <p className="mt-1 text-xs text-muted">{help}</p> : null}
    </div>
  );
}
