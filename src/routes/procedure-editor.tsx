import { createRoute } from '@tanstack/react-router';
import { errorMessage, isNotFound } from '~/lib/pb';
import { isRecordId } from '~/lib/payload';
import { draftFromBundle, emptyDraft, useProcedureBundle } from '~/lib/procedure-editor';
import ProcedureEditor from '~/components/procedure/ProcedureEditor';
import { Alert, NotFoundScreen, Spinner } from '~/components/ui';
import { appRoute } from './app';

/**
 * The composite procedure editor. These literal `/procedures/…` paths outrank
 * the generic `/$collection/…` parameter routes, so every existing link —
 * list rows, the New button, dashboard shortcuts — lands here without any of
 * them changing. The other collections keep the registry-driven form.
 */

export const procedureNewRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/procedures/new',
  component: NewProcedure,
});

function NewProcedure() {
  return <ProcedureEditor initial={emptyDraft()} />;
}

export const procedureEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/procedures/$id',
  component: EditProcedure,
});

function EditProcedure() {
  const { id } = procedureEditRoute.useParams();
  const bundle = useProcedureBundle(id);

  // A malformed id never becomes a query, so it would sit "pending" forever.
  if (!isRecordId(id)) return <NotFoundScreen />;
  if (bundle.isPending) return <Spinner label="Loading procedure" />;
  if (isNotFound(bundle.error)) return <NotFoundScreen />;
  if (bundle.isError) {
    return <Alert tone="error">{errorMessage(bundle.error, 'Could not load this procedure.')}</Alert>;
  }

  return (
    <ProcedureEditor
      // Keyed on the id alone, NOT the `updated` stamp: a save refetches the
      // bundle in the background, and remounting on the new stamp would throw
      // away the flash and any keystrokes made while it was in flight. The
      // draft absorbs saved ids itself, so it stays the source of truth.
      key={bundle.data.procedure.id}
      initial={draftFromBundle(bundle.data)}
    />
  );
}
