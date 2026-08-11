import { createRoute } from '@tanstack/react-router';
import { getCollectionDef } from '@/lib/admin/registry';
import { isAdmin, useAuth } from '~/lib/auth';
import { errorMessage, isNotFound } from '~/lib/pb';
import { useRecord } from '~/lib/queries';
import RecordEditor from '~/components/RecordEditor';
import { Alert, NotFoundScreen, Spinner } from '~/components/ui';
import { appRoute } from './app';

export const recordEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/$collection/$id',
  component: EditRecord,
});

function EditRecord() {
  const { collection, id } = recordEditRoute.useParams();
  const { user } = useAuth();

  const def = getCollectionDef(collection);
  const allowed = def && (!def.adminOnly || isAdmin(user));
  const query = useRecord(allowed ? def : undefined, id);

  if (!def || !allowed) return <NotFoundScreen />;
  if (query.isPending) return <Spinner />;

  // PocketBase answers 404 both for a missing record and for one an API rule
  // hides from this user. Treating the two alike is the point of the rule.
  if (isNotFound(query.error)) return <NotFoundScreen />;
  if (query.isError) {
    return <Alert tone="error">{errorMessage(query.error, 'Could not load this record.')}</Alert>;
  }

  return <RecordEditor def={def} record={query.data} />;
}
