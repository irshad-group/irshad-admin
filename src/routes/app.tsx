import { useEffect, useRef } from 'react';
import { createRoute, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { isStaff, useAuth } from '~/lib/auth';
import Sidebar from '~/components/Sidebar';
import { NotFoundScreen } from '~/components/ui';
import { rootRoute } from './root';

/**
 * The guard.
 *
 * No session → the login page, remembering where they were headed.
 * A session that is not staff → the same 404 an unknown URL gets, so a
 * signed-in citizen cannot map the admin by probing it. That is presentation;
 * the PocketBase API rules are what actually refuse the reads and writes.
 */
export const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  component: AppLayout,
});

function AppLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const href = useRouterState({ select: (state) => state.location.href });
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  function handleSignOut() {
    signOut();
    // Another person may sign in at this desk; nothing of this session's data
    // should still be sitting in the cache when they do.
    queryClient.clear();
    void navigate({ to: '/login', replace: true });
  }

  /*
   * One-shot redirect via an effect, NOT a render-time <Navigate>: navigating
   * updates `href`, which re-renders this component with a fresh `search`
   * object, which re-navigates — a synchronous loop that crashes the tab.
   *
   * `redirectTo` trails the current URL while a session exists and stops the
   * moment it does not, so the destination is frozen at the page the visitor
   * was actually on. This is a layout route: it does not remount as they move
   * between child routes, so capturing the href once at mount would send
   * everyone whose session expires back to wherever they first came in.
   */
  const redirectTo = useRef(href);
  const redirected = useRef(false);

  useEffect(() => {
    if (user) redirectTo.current = href;
  }, [user, href]);

  useEffect(() => {
    if (!user && !redirected.current) {
      redirected.current = true;
      void navigate({ to: '/login', search: { next: redirectTo.current }, replace: true });
    }
  }, [user, navigate]);

  if (!user) return null;
  if (!isStaff(user)) return <NotFoundScreen onSignOut={handleSignOut} />;

  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar user={user} onSignOut={handleSignOut} />
      {/*
        Keying the main region on the path replays the rise animation on every
        route change, which is what makes a client-side navigation legible —
        without it the content swaps with no signal that anything happened.
        The key is the path only, so paging or sorting a list does not replay it.
      */}
      <main key={pathname} className="animate-rise min-w-0 flex-1 px-6 py-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}
