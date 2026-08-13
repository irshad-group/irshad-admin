import { useEffect, useRef, useState } from 'react';
import { createRoute, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { isStaff, useAuth } from '~/lib/auth';
import Sidebar from '~/components/Sidebar';
import { NotFoundScreen } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';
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

  /*
   * Below `lg` the rail becomes a drawer. It closes itself on every route
   * change — following a link is the one thing someone does in it.
   */
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => setNavOpen(false), [pathname]);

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
      {navOpen ? (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setNavOpen(false)}
          className="fixed inset-0 z-30 bg-ink-950/50 lg:hidden"
        />
      ) : null}

      <Sidebar user={user} onSignOut={handleSignOut} open={navOpen} onClose={() => setNavOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* The phone-width top bar: the only chrome until the drawer opens. */}
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-nav-line bg-nav px-4 py-2.5 lg:hidden">
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label="Open menu"
            aria-expanded={navOpen}
            className="text-nav-text"
          >
            <ExtraIcon name="menu" className="size-5" strokeWidth={2} />
          </button>
          <span
            aria-hidden="true"
            className="flex size-7 items-center justify-center bg-gold-400 text-base leading-none font-extrabold text-ink-950"
          >
            إ
          </span>
          <span className="text-sm font-extrabold tracking-tight text-nav-text">Irshad admin</span>
        </header>

        {/*
          Keying the main region on the path replays the rise animation on every
          route change, which is what makes a client-side navigation legible —
          without it the content swaps with no signal that anything happened.
          The key is the path only, so paging or sorting a list does not replay it.
        */}
        <main key={pathname} className="animate-rise min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
