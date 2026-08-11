import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { AuthProvider, useAuth } from '~/lib/auth';
import { ContentLocaleProvider } from '~/lib/content-locale';
import { ThemeProvider } from '~/lib/theme';
import { configError } from '~/lib/pb';
import { Alert, Spinner } from '~/components/ui';
import { router } from '~/router';
import '~/styles.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Admin data is small and changes under other people's hands. A short
      // stale window keeps the cache useful for tab-switching without showing
      // an editor a list that someone else changed five minutes ago.
      staleTime: 10_000,
      refetchOnWindowFocus: true,
      // A 403 or 404 from an API rule is an answer, not a blip. Only retry once.
      retry: 1,
    },
  },
});

/**
 * Nothing renders until the stored token has been checked against PocketBase.
 * Without that wait, every guarded route would see `user: null` on the first
 * frame and bounce a signed-in editor to the login page on each reload.
 */
function App() {
  const { ready } = useAuth();
  if (!ready) return <Spinner label="Checking your session" />;
  return <RouterProvider router={router} />;
}

function ConfigError({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <Alert tone="error">{message}</Alert>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      {configError ? (
        <ConfigError message={configError} />
      ) : (
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <ContentLocaleProvider>
              <App />
            </ContentLocaleProvider>
          </AuthProvider>
        </QueryClientProvider>
      )}
    </ThemeProvider>
  </StrictMode>,
);
