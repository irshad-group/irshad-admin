import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import type { CollectionDef } from '@/lib/admin/registry';
import { getCollectionDef } from '@/lib/admin/registry';
import type { CollectionName } from '@/types/pb';
import { pb } from '~/lib/pb';
import { buildListFilter, buildPayload, displayFieldFor } from '~/lib/payload';

/**
 * Every read and write goes through here, so the cache keys stay consistent
 * and a mutation knows exactly what it has to invalidate.
 *
 * Keys are nested under `['collection', name]` on purpose: invalidating that
 * prefix after a save drops the lists, the single record and the relation
 * pickers for that collection in one call, without naming each one.
 */
export const queryKeys = {
  collection: (name: string) => ['collection', name] as const,
  list: (name: string, params: ListParams) => ['collection', name, 'list', params] as const,
  record: (name: string, id: string) => ['collection', name, 'record', id] as const,
  options: (name: string, labelField: string) =>
    ['collection', name, 'options', labelField] as const,
  dashboard: () => ['dashboard'] as const,
};

export type AdminRecord = Record<string, unknown> & {
  id: string;
  collectionId: string;
  collectionName: string;
  expand?: Record<string, unknown>;
};

export interface ListParams {
  page: number;
  perPage: number;
  sort: string;
  q: string;
  /** The registry's `listFilter` relation, when one is selected. */
  relationId?: string;
}

export interface ListPage {
  items: AdminRecord[];
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
}

/**
 * `def` is optional because the collection comes out of the URL: a bad name
 * has to render a 404, and a hook cannot be skipped to get there.
 */
export function useRecordList(
  def: CollectionDef | undefined,
  params: ListParams,
): UseQueryResult<ListPage> {
  return useQuery({
    queryKey: queryKeys.list(def?.name ?? '', params),
    enabled: !!def,
    queryFn: async (): Promise<ListPage> => {
      const result = await pb.collection(def!.name).getList(params.page, params.perPage, {
        sort: params.sort,
        filter: buildListFilter(def!, { q: params.q, relationId: params.relationId }),
        expand: def!.expand,
      });
      return result as unknown as ListPage;
    },
    /*
     * Holding the previous page on screen stops the table collapsing to a
     * spinner on every sort or page change — but only within one collection.
     * Carried across collections it would paint one registry's rows through
     * another's columns, so the previous key is checked first.
     */
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === def?.name ? previous : undefined,
  });
}

export function useRecord(
  def: CollectionDef | undefined,
  id: string | null,
): UseQueryResult<AdminRecord> {
  return useQuery({
    queryKey: queryKeys.record(def?.name ?? '', id ?? ''),
    enabled: !!def && !!id,
    queryFn: async (): Promise<AdminRecord> => {
      const record = await pb.collection(def!.name).getOne(id!, { expand: def!.expand });
      return record as unknown as AdminRecord;
    },
    retry: false,
  });
}

export type RelationOption = { id: string; label: string };

/**
 * Options for a relation picker.
 *
 * `getFullList` is deliberate: a paged picker would need search-as-you-type
 * against PocketBase, and every relation target here is a bounded set
 * (ministries, directorates, provinces, tags). Revisit if procedures grow past
 * a few hundred.
 */
export function useRelationOptions(
  target: CollectionName | undefined,
  /** Overrides the target's own title field — the registry's `listFilter`
   *  names the label it wants rather than inheriting one. */
  labelFieldOverride?: string,
): UseQueryResult<RelationOption[]> {
  const labelField =
    labelFieldOverride ?? displayFieldFor(target ? getCollectionDef(target) : undefined);
  return useQuery({
    queryKey: queryKeys.options(target ?? '', labelField),
    enabled: !!target,
    staleTime: 60_000,
    queryFn: async (): Promise<RelationOption[]> => {
      const items = await pb.collection(target!).getFullList({
        sort: labelField,
        fields: `id,${labelField}`,
      });
      return items.map((item) => ({
        id: item.id,
        label: String((item as Record<string, unknown>)[labelField] ?? item.id),
      }));
    },
  });
}

export interface SaveInput {
  data: Record<string, unknown>;
  formData: FormData;
}

export function useSaveRecord(
  def: CollectionDef,
  recordId: string | null,
): UseMutationResult<AdminRecord, unknown, SaveInput> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ data, formData }: SaveInput): Promise<AdminRecord> => {
      const payload = buildPayload(def, data, formData);
      const saved = recordId
        ? await pb.collection(def.name).update(recordId, payload)
        : await pb.collection(def.name).create(payload);
      return saved as unknown as AdminRecord;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.collection(def.name) });
      void client.invalidateQueries({ queryKey: queryKeys.dashboard() });
    },
  });
}

export function useDeleteRecord(def: CollectionDef): UseMutationResult<void, unknown, string> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (recordId: string) => {
      await pb.collection(def.name).delete(recordId);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.collection(def.name) });
      void client.invalidateQueries({ queryKey: queryKeys.dashboard() });
    },
  });
}

/** Moderation shortcut used by the dashboard queues and the comment/review lists. */
export function useSetApproval(
  collection: 'comments' | 'reviews',
): UseMutationResult<void, unknown, { id: string; approved: boolean }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, approved }) => {
      await pb.collection(collection).update(id, { approved });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.collection(collection) });
      void client.invalidateQueries({ queryKey: queryKeys.dashboard() });
    },
  });
}

export function useSetContactStatus(
  handlerId: string | undefined,
): UseMutationResult<void, unknown, { id: string; status: string }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }) => {
      await pb.collection('contact').update(id, {
        status,
        // Clearing the handler on "new" mirrors the Next action: an unhandled
        // message should not carry someone's name.
        handled_by: status === 'new' ? '' : (handlerId ?? ''),
      });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.collection('contact') });
      void client.invalidateQueries({ queryKey: queryKeys.dashboard() });
    },
  });
}

async function countRecords(collection: CollectionName, filter?: string): Promise<number> {
  const result = await pb.collection(collection).getList(1, 1, { filter, fields: 'id' });
  return result.totalItems;
}

export interface DashboardData {
  pendingComments: number;
  pendingReviews: number;
  newMessages: number;
  publishedProcedures: number;
  comments: AdminRecord[];
  reviews: AdminRecord[];
}

export function useDashboard(): UseQueryResult<DashboardData> {
  return useQuery({
    queryKey: [...queryKeys.dashboard(), 'summary'],
    queryFn: async (): Promise<DashboardData> => {
      const queue = { perPage: 5, filter: 'approved = false', sort: '-created' };
      const [pendingComments, pendingReviews, newMessages, publishedProcedures, comments, reviews] =
        await Promise.all([
          countRecords('comments', 'approved = false'),
          countRecords('reviews', 'approved = false'),
          countRecords('contact', 'status = "new"'),
          countRecords('procedures', 'enabled = true && archived = false'),
          pb
            .collection('comments')
            .getList(1, queue.perPage, { ...queue, expand: 'author,procedure' }),
          pb
            .collection('reviews')
            .getList(1, queue.perPage, { ...queue, expand: 'author,procedure' }),
        ]);

      return {
        pendingComments,
        pendingReviews,
        newMessages,
        publishedProcedures,
        comments: comments.items as unknown as AdminRecord[],
        reviews: reviews.items as unknown as AdminRecord[],
      };
    },
  });
}
