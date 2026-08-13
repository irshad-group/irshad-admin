import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { getCollectionDef } from '@/lib/admin/registry';
import { slugify } from '~/lib/lang';
import { localeState } from '~/lib/lang';
import type { DocDraft, DraftErrors, ProcedureDraft, StepDraft } from '~/lib/procedure-editor';
import {
  absorbOutcome,
  applyTranslations,
  collectTranslatables,
  DOC_PARENT_PROCEDURE,
  pendingTranslateItems,
  ProcedureSaveError,
  useSaveProcedureDraft,
  validateDraft,
} from '~/lib/procedure-editor';
import type { TranslateItem } from '~/lib/translate';
import { translateBatch } from '~/lib/translate';
import { errorMessage, pb } from '~/lib/pb';
import { queryKeys, useRelationOptions } from '~/lib/queries';
import { useQuery } from '@tanstack/react-query';
import DeleteButton from '~/components/DeleteButton';
import { Alert, buttonClass, Card, cn, inputClass, PageHeader } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';
import LangInput from '~/components/procedure/LangInput';
import StepsSection from '~/components/procedure/StepsSection';
import DocsSection from '~/components/procedure/DocsSection';
import TagPicker from '~/components/procedure/TagPicker';

/**
 * The whole procedure on one page: content, steps, forms & documents and tags
 * together, authored in Arabic first. English and Kurdish are filled by the
 * Translate pass (or by hand behind each field's locale chips) and reviewed
 * before saving — the server requires English and Arabic titles, so a draft
 * cannot ship untranslated by accident.
 */

/** PocketBase's stored column names, mapped back onto the draft's error keys. */
function mapServerFieldErrors(fields: Record<string, string>): DraftErrors {
  const out: DraftErrors = {};
  for (const [field, message] of Object.entries(fields)) {
    const translatable = /^(title|summary|description|processing_time)_(en|ar|ku)$/.exec(field);
    out[translatable ? `${translatable[1]}.${translatable[2]}` : field] = message;
  }
  return out;
}

/** Team members for the author picker, labelled Arabic-first like the tags. */
function useTeamOptions() {
  return useQuery({
    queryKey: [...queryKeys.collection('team'), 'author-options'],
    staleTime: 60_000,
    queryFn: async () => {
      const items = await pb
        .collection('team')
        .getFullList({ sort: 'sort_order', fields: 'id,name_ar,name_en' });
      return items.map((item) => {
        const row = item as Record<string, unknown>;
        return { id: item.id, label: String(row.name_ar || row.name_en || item.id) };
      });
    },
  });
}

function SectionHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="border-b border-line-soft px-4 py-3 sm:px-5">
      <h2 className="text-sm font-bold tracking-wide text-heading uppercase">{title}</h2>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function CheckRow({
  label,
  help,
  checked,
  onChange,
}: {
  label: string;
  help?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 accent-primary"
      />
      <span className="min-w-0">
        <span className="block text-sm text-body">{label}</span>
        {help ? <span className="block text-xs text-muted">{help}</span> : null}
      </span>
    </label>
  );
}

export default function ProcedureEditor({ initial }: { initial: ProcedureDraft }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<ProcedureDraft>(initial);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const save = useSaveProcedureDraft();
  const { data: directorates = [], isPending: directoratesPending } = useRelationOptions('directorates');
  const { data: teamOptions = [], isPending: teamPending } = useTeamOptions();

  const proceduresDef = getCollectionDef('procedures')!;

  /*
   * The slug proposes itself from the English title (or a transliteration of
   * the Arabic until English exists) and stops the moment it is edited by
   * hand — or once the record exists, because changing it breaks public URLs.
   */
  useEffect(() => {
    if (draft.slugTouched) return;
    const proposal = slugify(draft.title.en || draft.title.ar);
    if (proposal !== draft.slug) setDraft((d) => ({ ...d, slug: proposal }));
  }, [draft.slugTouched, draft.title.en, draft.title.ar, draft.slug]);

  /* ------------------------------------------------------------ translate */

  const refs = collectTranslatables(draft);
  const hasArabic = refs.some((r) => r.value.ar.trim());
  const enGaps = refs.filter((r) => r.value.ar.trim() && localeState(r.value, 'en') !== 'filled').length;
  const kuGaps = refs.filter((r) => r.value.ar.trim() && localeState(r.value, 'ku') !== 'filled').length;

  async function runTranslate(items: TranslateItem[]) {
    if (!items.length || translating) return;
    setTranslating(true);
    setMessage(null);
    try {
      const results = await translateBatch(items);
      setDraft((d) => applyTranslations(d, results));
      setFlash(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Translation failed.');
    } finally {
      setTranslating(false);
    }
  }

  const translateMissing = () => void runTranslate(pendingTranslateItems(draft));

  const translateField = (key: string) => {
    const ref = collectTranslatables(draft).find((r) => r.key === key);
    if (ref && ref.value.ar.trim()) void runTranslate([{ key, text: ref.value.ar, html: ref.html }]);
  };

  /* ----------------------------------------------------------------- save */

  function handleSave() {
    const found = validateDraft(draft);
    setErrors(found);
    setFlash(null);
    if (Object.keys(found).length) {
      setMessage('Please correct the highlighted fields.');
      return;
    }
    setMessage(null);

    save.mutate(draft, {
      onSuccess: (outcome) => {
        const merged = absorbOutcome(draft, outcome);

        if (!outcome.itemErrors.length && outcome.procedureId) {
          if (outcome.createdProcedure) {
            void navigate({ to: '/procedures/$id', params: { id: outcome.procedureId } });
            return;
          }
          setDraft(merged);
          setFlash('Saved.');
          return;
        }

        // Something saved and something did not: absorb the ids that exist so
        // the next Save retries only the failures, and pin each one to its row.
        setDraft(merged);
        const itemErrors: DraftErrors = {};
        const deleteFailures: string[] = [];
        for (const item of outcome.itemErrors) {
          if (item.scope === 'delete') deleteFailures.push(item.message);
          else itemErrors[`${item.scope === 'tag' ? 'tag' : item.scope}.${item.key}.save`] = item.message;
        }
        setErrors(itemErrors);
        setMessage(
          [
            outcome.procedureId
              ? `Saved with ${outcome.itemErrors.length} problem${outcome.itemErrors.length === 1 ? '' : 's'} — see below.`
              : 'Nothing was saved — fix the tag problems below first.',
            ...deleteFailures,
          ].join(' '),
        );
      },
      onError: (error) => {
        if (error instanceof ProcedureSaveError && Object.keys(error.fieldErrors).length) {
          setErrors(mapServerFieldErrors(error.fieldErrors));
          setMessage('PocketBase rejected the procedure.');
        } else {
          setMessage(errorMessage(error, 'Could not save.'));
        }
      },
    });
  }

  /* -------------------------------------------------------------- removal */

  function removeStep(step: StepDraft) {
    setDraft((d) => ({
      ...d,
      steps: d.steps.filter((s) => s.key !== step.key),
      // Documents hanging off the removed step move to the whole procedure
      // rather than being cascade-deleted with it.
      docs: d.docs.map((doc) => (doc.parent === step.key ? { ...doc, parent: DOC_PARENT_PROCEDURE } : doc)),
      deletedStepIds: step.id ? [...d.deletedStepIds, step.id] : d.deletedStepIds,
    }));
  }

  function removeDoc(doc: DocDraft) {
    setDraft((d) => ({
      ...d,
      docs: d.docs.filter((x) => x.key !== doc.key),
      deletedDocIds: doc.id ? [...d.deletedDocIds, doc.id] : d.deletedDocIds,
    }));
  }

  /* ----------------------------------------------------------------- view */

  const newTagErrors = draft.newTags
    .map((tag) => {
      const detail = errors[`tag.${tag.key}.ar`] ?? errors[`tag.${tag.key}.en`] ?? errors[`tag.${tag.key}.save`];
      return detail ? `“${tag.name.ar || tag.name.en}”: ${detail}` : null;
    })
    .filter(Boolean) as string[];

  return (
    <>
      <PageHeader
        title={draft.id ? draft.title.ar || draft.title.en || 'Edit procedure' : 'New procedure'}
        description={draft.id ? undefined : 'Write it in Arabic; translate before you save.'}
        actions={
          <Link to="/$collection" params={{ collection: 'procedures' }} className={buttonClass('secondary')}>
            Back
          </Link>
        }
      />

      {message ? (
        <div className="mb-4">
          <Alert tone="error">{message}</Alert>
        </div>
      ) : null}
      {flash ? (
        <div className="mb-4">
          <Alert tone="success">{flash}</Alert>
        </div>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ------------------------------------------------- main column */}
        <div className="min-w-0 space-y-6">
          <Card>
            <SectionHeading title="Procedure" />
            <div className="space-y-5 p-4 sm:p-5">
              <LangInput
                label="Title"
                required
                value={draft.title}
                onChange={(next) => setDraft((d) => ({ ...d, title: next }))}
                onTranslate={() => translateField('p.title')}
                translating={translating}
                errors={{ ar: errors['title.ar'], en: errors['title.en'], ku: errors['title.ku'] }}
              />
              <LangInput
                label="Summary"
                kind="textarea"
                value={draft.summary}
                onChange={(next) => setDraft((d) => ({ ...d, summary: next }))}
                onTranslate={() => translateField('p.summary')}
                translating={translating}
                errors={{ ar: errors['summary.ar'], en: errors['summary.en'], ku: errors['summary.ku'] }}
                help="A sentence or two for list pages and search results."
              />
              <LangInput
                label="Description"
                kind="editor"
                value={draft.description}
                onChange={(next) => setDraft((d) => ({ ...d, description: next }))}
                onTranslate={() => translateField('p.description')}
                translating={translating}
                errors={{ ar: errors['description.ar'], en: errors['description.en'], ku: errors['description.ku'] }}
                help="Markdown. The full introduction shown above the steps."
              />
            </div>
          </Card>

          <Card>
            <SectionHeading title="Steps" hint="What the citizen does, in order. Drag to reorder." />
            <div className="p-4 sm:p-5">
              <StepsSection
                steps={draft.steps}
                onChange={(steps) => setDraft((d) => ({ ...d, steps }))}
                onRemove={removeStep}
                errors={errors}
                onTranslateField={translateField}
                translating={translating}
              />
            </div>
          </Card>

          <Card>
            <SectionHeading
              title="Forms & documents"
              hint="Downloadable forms, attached to the procedure or to one step."
            />
            <div className="p-4 sm:p-5">
              <DocsSection
                docs={draft.docs}
                steps={draft.steps}
                onChange={(docs) => setDraft((d) => ({ ...d, docs }))}
                onRemove={removeDoc}
                errors={errors}
                onTranslateField={translateField}
                translating={translating}
              />
            </div>
          </Card>
        </div>

        {/* --------------------------------------------------- side panel */}
        <div className="min-w-0 space-y-6 xl:sticky xl:top-6">
          <Card>
            <SectionHeading title="Publish" />
            <div className="space-y-3.5 p-4 sm:p-5">
              <CheckRow
                label="Published"
                help="Visible on the public site."
                checked={draft.enabled}
                onChange={(enabled) => setDraft((d) => ({ ...d, enabled }))}
              />
              <CheckRow
                label="Featured on home"
                checked={draft.featured}
                onChange={(featured) => setDraft((d) => ({ ...d, featured }))}
              />
              <CheckRow
                label="Archived"
                help="Hidden from the public site but kept for reference."
                checked={draft.archived}
                onChange={(archived) => setDraft((d) => ({ ...d, archived }))}
              />
              <div className="grid grid-cols-2 gap-3 border-t border-line-soft pt-3.5">
                <div>
                  <label htmlFor="p-publish-date" className="mb-1 block text-sm font-medium text-body">
                    Publish date
                  </label>
                  <input
                    id="p-publish-date"
                    type="date"
                    value={draft.publish_date}
                    onChange={(event) => setDraft((d) => ({ ...d, publish_date: event.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="p-sort" className="mb-1 block text-sm font-medium text-body">
                    Sort order
                  </label>
                  <input
                    id="p-sort"
                    type="number"
                    value={draft.sort_order}
                    onChange={(event) => setDraft((d) => ({ ...d, sort_order: event.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <SectionHeading title="Classification" />
            <div className="space-y-4 p-4 sm:p-5">
              <div>
                <label htmlFor="p-directorate" className="mb-1 block text-sm font-medium text-body">
                  Directorate<span className="ms-0.5 text-danger-text">*</span>
                </label>
                <select
                  id="p-directorate"
                  value={draft.directorate}
                  disabled={directoratesPending}
                  onChange={(event) => setDraft((d) => ({ ...d, directorate: event.target.value }))}
                  className={cn(inputClass, errors.directorate && 'border-danger focus:border-danger')}
                >
                  <option value="">{directoratesPending ? 'Loading…' : '—'}</option>
                  {directorates.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.directorate ? <p className="mt-1 text-xs text-danger-text">{errors.directorate}</p> : null}
              </div>

              <div>
                <p className="mb-1 text-sm font-medium text-body">Tags</p>
                <TagPicker
                  selected={draft.tags}
                  newTags={draft.newTags}
                  onChangeSelected={(tags) => setDraft((d) => ({ ...d, tags }))}
                  onChangeNewTags={(newTags) => setDraft((d) => ({ ...d, newTags }))}
                  error={errors.tags}
                />
                {newTagErrors.map((detail) => (
                  <p key={detail} className="mt-1 text-xs text-danger-text">
                    {detail}
                  </p>
                ))}
              </div>
            </div>
          </Card>

          <Card>
            <SectionHeading title="Author" />
            <div className="space-y-3.5 p-4 sm:p-5">
              <div>
                <label htmlFor="p-author" className="mb-1 block text-sm font-medium text-body">
                  Team member
                </label>
                <select
                  id="p-author"
                  dir="auto"
                  value={draft.author}
                  disabled={teamPending}
                  onChange={(event) => setDraft((d) => ({ ...d, author: event.target.value }))}
                  className={inputClass}
                >
                  <option value="">{teamPending ? 'Loading…' : '— No author —'}</option>
                  {teamOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <CheckRow
                label="Show author details"
                help="Display the author's name, photo and job title on the public procedure page."
                checked={draft.show_author}
                onChange={(show_author) => setDraft((d) => ({ ...d, show_author }))}
              />
            </div>
          </Card>

          <Card>
            <SectionHeading title="Details" />
            <div className="space-y-4 p-4 sm:p-5">
              <div>
                <label htmlFor="p-slug" className="mb-1 block text-sm font-medium text-body">
                  Slug<span className="ms-0.5 text-danger-text">*</span>
                </label>
                <input
                  id="p-slug"
                  type="text"
                  dir="ltr"
                  value={draft.slug}
                  onChange={(event) =>
                    setDraft((d) => ({ ...d, slug: event.target.value, slugTouched: true }))
                  }
                  className={cn(inputClass, 'font-mono text-xs', errors.slug && 'border-danger focus:border-danger')}
                />
                {errors.slug ? <p className="mt-1 text-xs text-danger-text">{errors.slug}</p> : null}
                <p className="mt-1 text-xs text-muted">
                  {draft.id
                    ? 'Used in the public URL — changing it breaks existing links.'
                    : 'Proposed from the English title; edit to override.'}
                </p>
              </div>

              <div>
                <label htmlFor="p-fee" className="mb-1 block text-sm font-medium text-body">
                  Fee (IQD)
                </label>
                <input
                  id="p-fee"
                  type="number"
                  min={0}
                  value={draft.fee_iqd}
                  onChange={(event) => setDraft((d) => ({ ...d, fee_iqd: event.target.value }))}
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-muted">Main government fee. Use 0 when the service is free.</p>
              </div>

              <LangInput
                label="Processing time"
                value={draft.processing_time}
                onChange={(next) => setDraft((d) => ({ ...d, processing_time: next }))}
                onTranslate={() => translateField('p.processing_time')}
                translating={translating}
                errors={{ ar: errors['processing_time.ar'], en: errors['processing_time.en'] }}
                help="As citizens should read it — for example: ٣ أيام عمل"
              />
            </div>
          </Card>

          {draft.id ? (
            <div className="border-t border-line pt-5">
              <DeleteButton
                def={proceduresDef}
                recordId={draft.id}
                onDeleted={() => void navigate({ to: '/$collection', params: { collection: 'procedures' } })}
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* --------------------------------------------------- action bar */}
      <div className="sticky bottom-0 z-20 mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border border-line bg-panel px-4 py-3">
        <p className="text-sm text-muted">
          {!hasArabic ? (
            'Write in Arabic, then translate.'
          ) : enGaps || kuGaps ? (
            <>
              Translations:{' '}
              <span className={cn(enGaps > 0 && 'font-semibold text-warn-text')}>EN {enGaps} to fill</span>
              {' · '}
              <span className={cn(kuGaps > 0 && 'font-semibold text-warn-text')}>KU {kuGaps} to fill</span>
            </>
          ) : (
            <span className="font-semibold text-success-text">Translations complete ✓</span>
          )}
        </p>

        <div className="ms-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={translateMissing}
            disabled={translating || (!enGaps && !kuGaps)}
            className={buttonClass('secondary')}
          >
            <ExtraIcon name="sparkle" className={cn('size-4', translating && 'animate-pulse')} />
            {translating ? 'Translating…' : 'Translate missing'}
          </button>
          <Link to="/$collection" params={{ collection: 'procedures' }} className={buttonClass('ghost')}>
            Cancel
          </Link>
          <button type="button" onClick={handleSave} disabled={save.isPending || translating} className={buttonClass('primary')}>
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </>
  );
}
