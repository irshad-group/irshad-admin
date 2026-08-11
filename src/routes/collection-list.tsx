import { createRoute, Link, useNavigate } from '@tanstack/react-router';
import { getCollectionDef } from '@/lib/admin/registry';
import { isAdmin, useAuth } from '~/lib/auth';
import { useContentLocale } from '~/lib/content-locale';
import { errorMessage } from '~/lib/pb';
import { isRecordId } from '~/lib/payload';
import { useRecordList } from '~/lib/queries';
import DataTable from '~/components/DataTable';
import { Pagination, RelationFilter, SearchBox } from '~/components/ListControls';
import {
  Alert,
  buttonClass,
  Card,
  Icon,
  NotFoundScreen,
  PageHeader,
  TableSkeleton,
} from '~/components/ui';
import { appRoute } from './app';

const PER_PAGE = 25;

interface ListSearch {
  q?: string;
  page?: number;
  sort?: string;
  /** The `listFilter` relation id. One per collection, so the name is generic. */
  filter?: string;
}

export const collectionListRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/$collection',
  validateSearch: (search: Record<string, unknown>): ListSearch => ({
    q: typeof search.q === 'string' && search.q ? search.q : undefined,
    page: Number(search.page) > 1 ? Math.floor(Number(search.page)) : undefined,
    sort: typeof search.sort === 'string' && search.sort ? search.sort : undefined,
    // Rejected here as well as in `buildListFilter`, so a hand-edited URL
    // never reaches the select as a value it cannot show.
    filter: isRecordId(search.filter as string | undefined) ? (search.filter as string) : undefined,
  }),
  component: CollectionList,
});

function CollectionList() {
  const { collection } = collectionListRoute.useParams();
  const search = collectionListRoute.useSearch();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { locale } = useContentLocale();

  const def = getCollectionDef(collection);

  // An unknown collection and an admin-only one a moderator asked for are the
  // same screen, so neither can be told apart by probing.
  const allowed = def && (!def.adminOnly || isAdmin(user));

  const page = search.page ?? 1;
  const sort = search.sort ?? def?.defaultSort ?? '-created';
  const q = search.q ?? '';
  const relationId = search.filter;

  const list = useRecordList(allowed ? def : undefined, {
    page,
    perPage: PER_PAGE,
    sort,
    q,
    relationId,
  });

  if (!def || !allowed) return <NotFoundScreen />;

  const go = (next: ListSearch) =>
    void navigate({ to: '/$collection', params: { collection }, search: next });

  return (
    <>
      <PageHeader
        title={def.labelPlural}
        description={def.description}
        actions={
          def.canCreate ? (
            <Link
              to="/$collection/new"
              params={{ collection }}
              className={buttonClass('primary')}
            >
              <Icon name="plus" className="size-4" strokeWidth={2.4} />
              New {def.label.toLowerCase()}
            </Link>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox
            value={q}
            placeholder={`Search ${def.labelPlural.toLowerCase()}`}
            // Any change to the filter invalidates the page number.
            onSearch={(next) => go({ ...search, q: next || undefined, page: undefined })}
          />
          {def.listFilter ? (
            <RelationFilter
              def={def.listFilter}
              value={relationId ?? ''}
              onChange={(next) => go({ ...search, filter: next || undefined, page: undefined })}
            />
          ) : null}
        </div>
        <span className="text-sm text-muted">
          {list.data ? `${list.data.totalItems} record${list.data.totalItems === 1 ? '' : 's'}` : ''}
        </span>
      </div>

      {list.isError ? (
        <Alert tone="error">{errorMessage(list.error, 'Could not load this list.')}</Alert>
      ) : null}

      <Card>
        {list.isPending ? (
          // Shaped like the table that is coming, so nothing jumps when it lands.
          <TableSkeleton columns={Math.min(6, def.listColumns.length)} />
        ) : list.data ? (
          <>
            <DataTable
              def={def}
              rows={list.data.items}
              locale={locale}
              sort={sort}
              onSort={(next) => go({ ...search, sort: next, page: undefined })}
            />
            <Pagination
              page={list.data.page}
              totalPages={list.data.totalPages}
              onPage={(next) => go({ ...search, page: next > 1 ? next : undefined })}
            />
          </>
        ) : null}
      </Card>
    </>
  );
}
