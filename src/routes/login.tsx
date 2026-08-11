import { useState } from 'react';
import { createRoute, Navigate, useNavigate } from '@tanstack/react-router';
import { isStaff, useAuth } from '~/lib/auth';
import ThemeToggle from '~/components/ThemeToggle';
import { Alert, buttonClass, Card, inputClass } from '~/components/ui';
import { rootRoute } from './root';

interface LoginSearch {
  next?: string;
}

export const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    next: typeof search.next === 'string' ? search.next : undefined,
  }),
  component: Login,
});

function Login() {
  const { signIn, user } = useAuth();
  const navigate = useNavigate();
  const { next } = loginRoute.useSearch();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await signIn(email, password);
      // `next` is a path this app produced, but it arrives through the URL bar,
      // so only a same-origin relative path is followed.
      const destination = next?.startsWith('/') && !next.startsWith('//') ? next : '/';
      // `href`, not `to`: the guard stores a full location, query string and
      // all. `to` is a route path — it would look for a route literally named
      // `/procedures?page=2` and find nothing.
      await navigate({ href: destination, replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed.');
      setPending(false);
    }
  }

  // Already signed in as staff — no reason to show the form again.
  if (isStaff(user)) return <Navigate to="/" replace />;

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-6 py-12">
      <div className="animate-rise w-full max-w-sm">
        <div className="mb-6 text-center">
          <span
            aria-hidden="true"
            className="mx-auto mb-4 flex size-11 items-center justify-center bg-nav text-2xl leading-none font-extrabold text-gold-400"
          >
            إ
          </span>
          <p className="text-xs font-bold tracking-[0.16em] text-accent uppercase">Irshad</p>
          <h1 className="mt-2 text-lg font-extrabold text-heading">Staff sign in</h1>
          <p className="mt-1 text-sm text-muted">
            Use the account you were given. Citizen accounts cannot open this section.
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? <Alert tone="error">{error}</Alert> : null}

            <div>
              <label htmlFor="email" className="mb-1 block text-sm font-medium text-body">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1 block text-sm font-medium text-body">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
              />
            </div>

            <button type="submit" disabled={pending} className={buttonClass('primary', 'w-full')}>
              {pending ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </Card>

        <div className="mx-auto mt-6 max-w-40">
          <ThemeToggle tone="panel" />
        </div>
      </div>
    </main>
  );
}
