import { createRootRoute, Outlet } from '@tanstack/react-router';
import { NotFoundScreen } from '~/components/ui';

/**
 * Routes are defined in code rather than generated from the filesystem: one
 * plugin fewer, no generated route tree in the repository, and the whole tree
 * is six routes. Each file owns its own route object so a component can call
 * `Route.useSearch()` on itself without importing the router — which would be
 * an import cycle.
 *
 * The guards are components, not `beforeLoad` hooks. `beforeLoad` reads router
 * context, which lags a React state update by a render; a sign-out that
 * navigates in the same tick would be checked against the session it just
 * cleared. Redirecting from the component reads the live state and cannot.
 */
export const rootRoute = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: () => <NotFoundScreen />,
});
