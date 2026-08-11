import { createRouter } from '@tanstack/react-router';
import { rootRoute } from '~/routes/root';
import { loginRoute } from '~/routes/login';
import { appRoute } from '~/routes/app';
import { dashboardRoute } from '~/routes/dashboard';
import { collectionListRoute } from '~/routes/collection-list';
import { recordNewRoute } from '~/routes/record-new';
import { recordEditRoute } from '~/routes/record-edit';

/*
 * `/$collection/new` is declared before `/$collection/$id` for readability
 * only — the router ranks a literal segment above a parameter regardless of
 * declaration order, so `/procedures/new` can never be read as a record id.
 */
const routeTree = rootRoute.addChildren([
  loginRoute,
  appRoute.addChildren([dashboardRoute, collectionListRoute, recordNewRoute, recordEditRoute]),
]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  // TanStack Query owns the data cache; the router should not also try to.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
