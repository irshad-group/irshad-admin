import { createRoute, Link } from '@tanstack/react-router';
import type { CollectionName } from '@/types/pb';
import { useAuth } from '~/lib/auth';
import { errorMessage } from '~/lib/pb';
import type { AdminRecord } from '~/lib/queries';
import { useDashboard, useSetApproval } from '~/lib/queries';
import {
  Alert,
  Badge,
  buttonClass,
  Card,
  CardSkeleton,
  EmptyState,
  Icon,
  PageHeader,
  cn,
  type IconName,
} from '~/components/ui';
import { appRoute } from './app';

export const dashboardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  component: Dashboard,
});

/**
 * The stat tiles borrow the public site's stats strip: an icon, a large
 * tabular number, a quiet label. Gold on the icon is the one warm mark on the
 * page, and it is decorative — the number and label say everything.
 */
function Stat({
  label,
  value,
  icon,
  to,
}: {
  label: string;
  value: number;
  icon: IconName;
  to: CollectionName;
}) {
  return (
    <Link
      to="/$collection"
      params={{ collection: to }}
      className={cn(
        'flex items-center gap-3.5 border border-line bg-panel px-4 py-5',
        'transition-colors duration-150 hover:border-accent',
      )}
    >
      <Icon name={icon} className="size-5 text-gold-800 dark:text-gold-400" />
      <span className="min-w-0">
        <span className="block text-2xl font-extrabold tracking-tight text-heading tabular-nums">
          {value}
        </span>
        <span className="block truncate text-xs font-semibold text-muted">{label}</span>
      </span>
    </Link>
  );
}

function authorName(row: AdminRecord): string {
  const author = row.expand?.author;
  if (author && typeof author === 'object') {
    return String((author as Record<string, unknown>).full_name ?? '');
  }
  return '';
}

function Queue({
  title,
  collection,
  rows,
}: {
  title: string;
  collection: 'comments' | 'reviews';
  rows: AdminRecord[];
}) {
  const approve = useSetApproval(collection);

  return (
    <section>
      <h2 className="mb-2 text-sm font-bold text-heading">{title}</h2>
      <Card>
        {approve.isError ? (
          <div className="p-3">
            <Alert tone="error">
              {errorMessage(approve.error, 'Could not update moderation status.')}
            </Alert>
          </div>
        ) : null}
        {rows.length === 0 ? (
          <EmptyState
            icon="check"
            title="Nothing waiting"
            description="Everything in this queue has been moderated."
          />
        ) : (
          <ul className="divide-y divide-line-soft">
            {rows.map((row) => (
              <li
                key={row.id}
                className="px-4 py-3 transition-colors duration-150 hover:bg-panel-soft"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {collection === 'reviews' ? (
                      <Badge tone="neutral">{String(row.rating ?? '')} / 5</Badge>
                    ) : null}
                    <p dir="auto" className="mt-1 line-clamp-2 text-sm text-body">
                      {String(row.body ?? '')}
                    </p>
                    <p className="mt-1 text-xs text-muted">{authorName(row)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={approve.isPending}
                      onClick={() => approve.mutate({ id: row.id, approved: true })}
                      className={buttonClass('primary', 'px-2.5 py-1 text-xs')}
                    >
                      <Icon name="check" className="size-3.5" strokeWidth={2.4} />
                      Approve
                    </button>
                    <Link
                      to="/$collection/$id"
                      params={{ collection, id: row.id }}
                      className={buttonClass('secondary', 'px-2.5 py-1 text-xs')}
                    >
                      Open
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

function Dashboard() {
  const { user } = useAuth();
  const { data, isPending, isError, error } = useDashboard();

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={user ? `Signed in as ${user.full_name}.` : undefined}
      />

      {isError ? (
        <Alert tone="error">{errorMessage(error, 'Could not load the dashboard.')}</Alert>
      ) : null}

      {isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : data ? (
        <div className="animate-rise">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Comments awaiting review"
              value={data.pendingComments}
              icon="users"
              to="comments"
            />
            <Stat
              label="Reviews awaiting review"
              value={data.pendingReviews}
              icon="shield"
              to="reviews"
            />
            <Stat label="New messages" value={data.newMessages} icon="alert" to="contact" />
            <Stat
              label="Published procedures"
              value={data.publishedProcedures}
              icon="doc"
              to="procedures"
            />
          </div>

          <div className="mt-8 grid gap-6 xl:grid-cols-2">
            <Queue title="Pending comments" collection="comments" rows={data.comments} />
            <Queue title="Pending reviews" collection="reviews" rows={data.reviews} />
          </div>
        </div>
      ) : null}
    </>
  );
}
