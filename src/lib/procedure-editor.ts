import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { pb } from '~/lib/pb';
import { isRecordId } from '~/lib/payload';
import { queryKeys } from '~/lib/queries';
import type { AdminRecord } from '~/lib/queries';
import type { LText } from '~/lib/lang';
import {
  applyAiFill,
  emptyLText,
  ltextFromRecord,
  ltextToRecord,
  needsTranslation,
  SLUG_PATTERN,
  slugify,
} from '~/lib/lang';
import type { TranslateItem, TranslateResult } from '~/lib/translate';

/**
 * Everything the one-page procedure editor is made of: the draft model that
 * holds a procedure together with its steps, documents and tags, and the save
 * orchestration that writes them back to PocketBase as separate records.
 *
 * PocketBase has no transactions over REST, so a save is a sequence: new tags,
 * then the procedure, then each step, then each document. Failures after the
 * procedure exists do not roll anything back — they come back as per-item
 * errors, the draft absorbs the ids that did save, and the next Save retries
 * only what is still unsaved. That is also why every created id is reported
 * back instead of just refetching.
 */

/* ------------------------------------------------------------------ model */

export interface StepDraft {
  /** Local identity, stable across reorders. Existing steps use the record id. */
  key: string;
  id: string | null;
  title: LText;
  description: LText;
  url: string;
  enabled: boolean;
}

export const DOC_PARENT_PROCEDURE = 'procedure';

export interface DocDraft {
  key: string;
  id: string | null;
  title: LText;
  /** Newly chosen upload, not yet sent. */
  file: File | null;
  /** Filename already stored on the record, for the preview link. */
  existingFile: string | null;
  /** Minimal record stub so `fileUrl` can build a preview URL. */
  fileRecord: { id: string; collectionId: string; collectionName: string } | null;
  removeFile: boolean;
  external_url: string;
  /** `DOC_PARENT_PROCEDURE` or the `key` of a step. */
  parent: string;
}

export interface NewTagDraft {
  key: string;
  name: LText;
}

export interface ProcedureDraft {
  id: string | null;
  title: LText;
  summary: LText;
  description: LText;
  processing_time: LText;
  slug: string;
  /** True once the editor touched the slug by hand; proposals stop then. */
  slugTouched: boolean;
  directorate: string;
  /** Team member credited as the author; empty for none. */
  author: string;
  show_author: boolean;
  tags: string[];
  newTags: NewTagDraft[];
  fee_iqd: string;
  publish_date: string;
  enabled: boolean;
  featured: boolean;
  sort_order: string;
  archived: boolean;
  steps: StepDraft[];
  docs: DocDraft[];
  deletedStepIds: string[];
  deletedDocIds: string[];
}

let keyCounter = 0;
export function draftKey(prefix: string): string {
  keyCounter += 1;
  return `${prefix}-${keyCounter}`;
}

export function emptyStep(): StepDraft {
  return { key: draftKey('step'), id: null, title: emptyLText(), description: emptyLText(), url: '', enabled: true };
}

export function emptyDoc(): DocDraft {
  return {
    key: draftKey('doc'),
    id: null,
    title: emptyLText(),
    file: null,
    existingFile: null,
    fileRecord: null,
    removeFile: false,
    external_url: '',
    parent: DOC_PARENT_PROCEDURE,
  };
}

export function emptyDraft(): ProcedureDraft {
  return {
    id: null,
    title: emptyLText(),
    summary: emptyLText(),
    description: emptyLText(),
    processing_time: emptyLText(),
    slug: '',
    slugTouched: false,
    directorate: '',
    author: '',
    show_author: false,
    tags: [],
    newTags: [],
    fee_iqd: '',
    publish_date: '',
    enabled: false,
    featured: false,
    sort_order: '',
    archived: false,
    steps: [],
    docs: [],
    deletedStepIds: [],
    deletedDocIds: [],
  };
}

/* ------------------------------------------------------------------ load */

export interface ProcedureBundle {
  procedure: AdminRecord;
  steps: AdminRecord[];
  files: AdminRecord[];
}

export function useProcedureBundle(id: string | null): UseQueryResult<ProcedureBundle> {
  return useQuery({
    queryKey: ['procedure-editor', id ?? ''],
    enabled: !!id && isRecordId(id),
    retry: false,
    queryFn: async (): Promise<ProcedureBundle> => {
      const [procedure, steps, files] = await Promise.all([
        pb.collection('procedures').getOne(id!),
        pb.collection('procedure_items').getFullList({ filter: `procedure = "${id}"`, sort: 'sort_order' }),
        pb
          .collection('files')
          .getFullList({ filter: `procedure = "${id}" || procedure_item.procedure = "${id}"`, sort: 'sort_order' }),
      ]);
      return {
        procedure: procedure as unknown as AdminRecord,
        steps: steps as unknown as AdminRecord[],
        files: files as unknown as AdminRecord[],
      };
    },
  });
}

function text(record: AdminRecord, field: string): string {
  const value = record[field];
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

export function draftFromBundle({ procedure, steps, files }: ProcedureBundle): ProcedureDraft {
  const stepDrafts: StepDraft[] = steps.map((step) => ({
    key: step.id,
    id: step.id,
    title: ltextFromRecord(step, 'title'),
    description: ltextFromRecord(step, 'description'),
    url: text(step, 'url'),
    enabled: step.enabled !== false,
  }));

  return {
    ...emptyDraft(),
    id: procedure.id,
    title: ltextFromRecord(procedure, 'title'),
    summary: ltextFromRecord(procedure, 'summary'),
    description: ltextFromRecord(procedure, 'description'),
    processing_time: ltextFromRecord(procedure, 'processing_time'),
    slug: text(procedure, 'slug'),
    slugTouched: true,
    directorate: text(procedure, 'directorate'),
    author: text(procedure, 'author'),
    show_author: procedure.show_author === true,
    tags: Array.isArray(procedure.tags) ? procedure.tags.map(String) : [],
    fee_iqd: procedure.fee_iqd == null || procedure.fee_iqd === '' ? '' : String(procedure.fee_iqd),
    publish_date: text(procedure, 'publish_date').slice(0, 10),
    enabled: procedure.enabled === true,
    featured: procedure.featured === true,
    sort_order: procedure.sort_order == null || procedure.sort_order === '' ? '' : String(procedure.sort_order),
    archived: procedure.archived === true,
    steps: stepDrafts,
    docs: files.map((file) => ({
      key: file.id,
      id: file.id,
      title: ltextFromRecord(file, 'title'),
      file: null,
      existingFile: text(file, 'document') || null,
      fileRecord: { id: file.id, collectionId: file.collectionId, collectionName: file.collectionName },
      removeFile: false,
      external_url: text(file, 'external_url'),
      parent: text(file, 'procedure_item') || DOC_PARENT_PROCEDURE,
    })),
  };
}

/* ------------------------------------------------------------- validation */

export type DraftErrors = Record<string, string>;

const MAX_TAGS = 12;

/**
 * Mirrors what PocketBase will enforce, so a rejection almost never happens a
 * round-trip late. Both `_ar` and `_en` titles are server-required — Arabic is
 * what the editor writes, English is what Translate fills.
 */
export function validateDraft(draft: ProcedureDraft): DraftErrors {
  const errors: DraftErrors = {};

  if (!draft.title.ar.trim()) errors['title.ar'] = 'The Arabic title is required.';
  if (!draft.title.en.trim()) errors['title.en'] = 'English is required — use Translate, or fill it by hand.';
  if (!draft.slug.trim()) errors.slug = 'The slug is required.';
  else if (!SLUG_PATTERN.test(draft.slug)) errors.slug = 'Lowercase letters and digits, separated by hyphens.';
  if (!draft.directorate) errors.directorate = 'Select the directorate that owns this procedure.';
  if (draft.tags.length + draft.newTags.length > MAX_TAGS) {
    errors.tags = `At most ${MAX_TAGS} tags.`;
  }

  for (const tag of draft.newTags) {
    if (!tag.name.ar.trim()) errors[`tag.${tag.key}.ar`] = 'The Arabic name is required.';
    if (!tag.name.en.trim()) errors[`tag.${tag.key}.en`] = 'English is required — use Translate first.';
  }

  for (const step of draft.steps) {
    if (!step.title.ar.trim()) errors[`step.${step.key}.title.ar`] = 'The Arabic title is required.';
    if (!step.title.en.trim())
      errors[`step.${step.key}.title.en`] = 'English is required — use Translate, or fill it by hand.';
  }

  for (const doc of draft.docs) {
    if (!doc.title.ar.trim()) errors[`doc.${doc.key}.title.ar`] = 'The Arabic title is required.';
    if (!doc.title.en.trim())
      errors[`doc.${doc.key}.title.en`] = 'English is required — use Translate, or fill it by hand.';
    const hasFile = !!doc.file || (!!doc.existingFile && !doc.removeFile);
    if (!hasFile && !doc.external_url.trim()) {
      errors[`doc.${doc.key}.source`] = 'Upload a file or give an external URL.';
    }
  }

  return errors;
}

/* ------------------------------------------------------------ translation */

interface TranslatableRef {
  key: string;
  value: LText;
  html: boolean;
  write: (draft: ProcedureDraft, next: LText) => ProcedureDraft;
}

function procedureField(name: 'title' | 'summary' | 'description' | 'processing_time', html = false): TranslatableRef[] {
  return [
    {
      key: `p.${name}`,
      value: emptyLText(), // replaced by collect()
      html,
      write: (draft, next) => ({ ...draft, [name]: next }),
    },
  ];
}

/** Every translatable slot in the draft, with a writer to put a fill back. */
export function collectTranslatables(draft: ProcedureDraft): TranslatableRef[] {
  const refs: TranslatableRef[] = [];

  const fields = [
    ...procedureField('title'),
    ...procedureField('summary'),
    ...procedureField('description', true),
    ...procedureField('processing_time'),
  ];
  for (const ref of fields) {
    const name = ref.key.slice(2) as 'title' | 'summary' | 'description' | 'processing_time';
    refs.push({ ...ref, value: draft[name] });
  }

  for (const step of draft.steps) {
    refs.push({
      key: `s.${step.key}.title`,
      value: step.title,
      html: false,
      write: (d, next) => ({
        ...d,
        steps: d.steps.map((s) => (s.key === step.key ? { ...s, title: next } : s)),
      }),
    });
    refs.push({
      key: `s.${step.key}.description`,
      value: step.description,
      html: true,
      write: (d, next) => ({
        ...d,
        steps: d.steps.map((s) => (s.key === step.key ? { ...s, description: next } : s)),
      }),
    });
  }

  for (const doc of draft.docs) {
    refs.push({
      key: `d.${doc.key}.title`,
      value: doc.title,
      html: false,
      write: (d, next) => ({
        ...d,
        docs: d.docs.map((x) => (x.key === doc.key ? { ...x, title: next } : x)),
      }),
    });
  }

  for (const tag of draft.newTags) {
    refs.push({
      key: `t.${tag.key}.name`,
      value: tag.name,
      html: false,
      write: (d, next) => ({
        ...d,
        newTags: d.newTags.map((x) => (x.key === tag.key ? { ...x, name: next } : x)),
      }),
    });
  }

  return refs;
}

/** The items a translate pass should send: Arabic present, en or ku missing/stale. */
export function pendingTranslateItems(draft: ProcedureDraft): TranslateItem[] {
  return collectTranslatables(draft)
    .filter((ref) => needsTranslation(ref.value))
    .map((ref) => ({ key: ref.key, text: ref.value.ar, html: ref.html }));
}

export function applyTranslations(draft: ProcedureDraft, results: TranslateResult[]): ProcedureDraft {
  const byKey = new Map(results.map((r) => [r.key, r]));
  let next = draft;
  for (const ref of collectTranslatables(draft)) {
    const result = byKey.get(ref.key);
    if (result) next = ref.write(next, applyAiFill(ref.value, result.en, result.ku));
  }
  return next;
}

/* ------------------------------------------------------------------ save */

export interface ItemError {
  /** Draft key of the step/doc/tag the failure belongs to. */
  key: string;
  scope: 'tag' | 'step' | 'doc' | 'delete';
  message: string;
}

export interface SaveOutcome {
  procedureId: string;
  createdProcedure: boolean;
  /** Draft key → created record id, so the draft can absorb what saved. */
  createdTags: Record<string, string>;
  createdSteps: Record<string, string>;
  createdDocs: Record<string, string>;
  itemErrors: ItemError[];
}

/** Thrown when the procedure record itself is rejected. */
export class ProcedureSaveError extends Error {
  fieldErrors: Record<string, string>;
  constructor(message: string, fields: Record<string, string>) {
    super(message);
    this.fieldErrors = fields;
  }
}

function itemMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const response = (error as { response?: { data?: Record<string, { message?: string }>; message?: string } }).response;
    const fields = Object.entries(response?.data ?? {});
    if (fields.length) {
      return fields.map(([field, detail]) => `${field}: ${detail?.message ?? 'invalid'}`).join(' ');
    }
    if ('status' in error && (error as { status?: number }).status === 403) {
      return 'PocketBase refused this — only admins may delete.';
    }
    if (response?.message) return response.message;
  }
  return 'Could not save this item.';
}

function numberOr(value: string, fallback: '' | number): number | '' {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function saveDraft(draft: ProcedureDraft): Promise<SaveOutcome> {
  const outcome: SaveOutcome = {
    procedureId: draft.id ?? '',
    createdProcedure: false,
    createdTags: {},
    createdSteps: {},
    createdDocs: {},
    itemErrors: [],
  };

  // 1. New tags first: the procedure payload needs their ids. A failure here
  //    stops the save before anything else is written.
  const tagIds = [...draft.tags];
  for (const tag of draft.newTags) {
    try {
      const record = await pb.collection('tags').create({
        slug: tagSlug(tag),
        ...ltextToRecord(tag.name, 'name'),
      });
      outcome.createdTags[tag.key] = record.id;
      tagIds.push(record.id);
    } catch (error) {
      outcome.itemErrors.push({ key: tag.key, scope: 'tag', message: itemMessage(error) });
    }
  }
  if (outcome.itemErrors.length) return outcome;

  // 2. The procedure itself. Its rejection is fatal for the whole save.
  const payload: Record<string, unknown> = {
    ...ltextToRecord(draft.title, 'title'),
    ...ltextToRecord(draft.summary, 'summary'),
    ...ltextToRecord(draft.description, 'description'),
    ...ltextToRecord(draft.processing_time, 'processing_time'),
    slug: draft.slug.trim(),
    directorate: draft.directorate,
    author: draft.author,
    show_author: draft.show_author,
    tags: tagIds,
    fee_iqd: numberOr(draft.fee_iqd, ''),
    publish_date: draft.publish_date,
    enabled: draft.enabled,
    featured: draft.featured,
    sort_order: numberOr(draft.sort_order, ''),
    archived: draft.archived,
  };

  try {
    const saved = draft.id
      ? await pb.collection('procedures').update(draft.id, payload)
      : await pb.collection('procedures').create(payload);
    outcome.procedureId = saved.id;
    outcome.createdProcedure = !draft.id;
  } catch (error) {
    const response = (error as { response?: { data?: Record<string, { message?: string }> } }).response;
    const fields: Record<string, string> = {};
    for (const [field, detail] of Object.entries(response?.data ?? {})) {
      if (detail?.message) fields[field] = detail.message;
    }
    throw new ProcedureSaveError('PocketBase rejected the procedure.', fields);
  }

  // 3. Steps, in display order. Order is encoded as spaced sort_order values so
  //    a future manual insert between two steps has room.
  const stepIds = new Map<string, string>();
  for (const [index, step] of draft.steps.entries()) {
    const stepPayload = {
      procedure: outcome.procedureId,
      ...ltextToRecord(step.title, 'title'),
      ...ltextToRecord(step.description, 'description'),
      url: step.url.trim(),
      sort_order: (index + 1) * 10,
      enabled: step.enabled,
    };
    try {
      if (step.id) {
        await pb.collection('procedure_items').update(step.id, stepPayload);
        stepIds.set(step.key, step.id);
      } else {
        const created = await pb.collection('procedure_items').create(stepPayload);
        stepIds.set(step.key, created.id);
        outcome.createdSteps[step.key] = created.id;
      }
    } catch (error) {
      outcome.itemErrors.push({ key: step.key, scope: 'step', message: itemMessage(error) });
    }
  }

  // 4. Documents. FormData throughout: a row may carry a fresh upload, and the
  //    multipart modifiers (`document` = '' clears) only exist on that path.
  for (const [index, doc] of draft.docs.entries()) {
    const parentStepId = doc.parent === DOC_PARENT_PROCEDURE ? null : (stepIds.get(doc.parent) ?? null);
    if (doc.parent !== DOC_PARENT_PROCEDURE && !parentStepId) {
      outcome.itemErrors.push({
        key: doc.key,
        scope: 'doc',
        message: 'Its step did not save, so this document was skipped.',
      });
      continue;
    }

    const form = new FormData();
    for (const [field, value] of Object.entries(ltextToRecord(doc.title, 'title'))) form.append(field, value);
    form.append('external_url', doc.external_url.trim());
    form.append('sort_order', String((index + 1) * 10));
    form.append('procedure', parentStepId ? '' : outcome.procedureId);
    form.append('procedure_item', parentStepId ?? '');
    if (doc.file) form.append('document', doc.file);
    else if (doc.removeFile) form.append('document', '');

    try {
      if (doc.id) {
        await pb.collection('files').update(doc.id, form);
      } else {
        const created = await pb.collection('files').create(form);
        outcome.createdDocs[doc.key] = created.id;
      }
    } catch (error) {
      outcome.itemErrors.push({ key: doc.key, scope: 'doc', message: itemMessage(error) });
    }
  }

  // 5. Deletions last: nothing above depends on them, and a refused delete
  //    (moderators may not delete steps) should not block the content saving.
  for (const stepId of draft.deletedStepIds) {
    try {
      await pb.collection('procedure_items').delete(stepId);
    } catch (error) {
      outcome.itemErrors.push({ key: stepId, scope: 'delete', message: itemMessage(error) });
    }
  }
  for (const docId of draft.deletedDocIds) {
    try {
      await pb.collection('files').delete(docId);
    } catch (error) {
      outcome.itemErrors.push({ key: docId, scope: 'delete', message: itemMessage(error) });
    }
  }

  return outcome;
}

function tagSlug(tag: NewTagDraft): string {
  return slugify(tag.name.en || tag.name.ar);
}

export function useSaveProcedureDraft(): UseMutationResult<SaveOutcome, unknown, ProcedureDraft> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: saveDraft,
    onSettled: (outcome) => {
      // Even a failed save may have created records before it stopped.
      for (const name of ['procedures', 'procedure_items', 'files', 'tags'] as const) {
        void client.invalidateQueries({ queryKey: queryKeys.collection(name) });
      }
      void client.invalidateQueries({ queryKey: queryKeys.dashboard() });
      if (outcome?.procedureId) {
        void client.invalidateQueries({ queryKey: ['procedure-editor', outcome.procedureId] });
      }
    },
  });
}

/**
 * Folds a save's results back into the draft, so the next Save updates what
 * already exists instead of creating duplicates.
 */
export function absorbOutcome(draft: ProcedureDraft, outcome: SaveOutcome): ProcedureDraft {
  const failedTags = new Set(outcome.itemErrors.filter((e) => e.scope === 'tag').map((e) => e.key));
  return {
    ...draft,
    id: outcome.procedureId || draft.id,
    tags: [...draft.tags, ...Object.values(outcome.createdTags)],
    newTags: draft.newTags.filter((tag) => failedTags.has(tag.key) || !outcome.createdTags[tag.key]),
    slugTouched: true,
    steps: draft.steps.map((step) => {
      const created = outcome.createdSteps[step.key];
      return created ? { ...step, id: created } : step;
    }),
    docs: draft.docs.map((doc) => {
      const created = outcome.createdDocs[doc.key];
      if (!created && !doc.id) return doc;
      // A saved upload is now on the server; the local File must not upload again.
      const id = created ?? doc.id!;
      return {
        ...doc,
        id,
        file: null,
        existingFile: doc.file ? doc.file.name : doc.removeFile ? null : doc.existingFile,
        removeFile: false,
        fileRecord: doc.fileRecord ?? { id, collectionId: '', collectionName: 'files' },
      };
    }),
    deletedStepIds: draft.deletedStepIds.filter((id) =>
      outcome.itemErrors.some((e) => e.scope === 'delete' && e.key === id),
    ),
    deletedDocIds: draft.deletedDocIds.filter((id) =>
      outcome.itemErrors.some((e) => e.scope === 'delete' && e.key === id),
    ),
  };
}
