import { createRoute } from '@tanstack/react-router';
import { getCollectionDef } from '@/lib/admin/registry';
import { isAdmin, useAuth } from '~/lib/auth';
import RecordEditor from '~/components/RecordEditor';
import { NotFoundScreen } from '~/components/ui';
import { appRoute } from './app';

export const recordNewRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/$collection/new',
  component: NewRecord,
});

function NewRecord() {
  const { collection } = recordNewRoute.useParams();
  const { user } = useAuth();
  const def = getCollectionDef(collection);

  // `canCreate: false` collections (the inbox) have no create screen at all.
  if (!def?.canCreate || (def.adminOnly && !isAdmin(user))) return <NotFoundScreen />;

  return <RecordEditor def={def} record={null} />;
}
