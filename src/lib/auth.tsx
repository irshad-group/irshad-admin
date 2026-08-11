import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { RecordModel } from 'pocketbase';
import type { UserRole, UsersRecord } from '@/types/pb';
import { STAFF_ROLES } from '@/types/pb';
import { pb } from '~/lib/pb';

export type SessionUser = Pick<
  UsersRecord,
  'id' | 'email' | 'full_name' | 'job_title' | 'role' | 'avatar' | 'verified'
> & { collectionId: string };

export function isStaff(user: { role: UserRole } | null | undefined): boolean {
  return !!user && (STAFF_ROLES as readonly UserRole[]).includes(user.role);
}

export function isAdmin(user: { role: UserRole } | null | undefined): boolean {
  return user?.role === 'admin';
}

function toSessionUser(record: RecordModel | null): SessionUser | null {
  if (!record) return null;
  return {
    id: record.id,
    collectionId: record.collectionId,
    email: record.email,
    full_name: record.full_name,
    job_title: record.job_title,
    role: record.role,
    avatar: record.avatar,
    verified: record.verified,
  };
}

export interface AuthValue {
  /** False until the stored token has been checked against the server. */
  ready: boolean;
  user: SessionUser | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

/**
 * Session state for the whole app.
 *
 * The token in localStorage is not trusted on its own. On boot this
 * round-trips to PocketBase with `authRefresh`, so a revoked token, a deleted
 * account, or a role that was downgraded since sign-in is caught here instead
 * of being read back out of a stale payload — the same reasoning as the Next
 * app's `getSessionUser`, moved to the client.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function verify() {
      if (!pb.authStore.isValid || !pb.authStore.record) {
        if (!cancelled) setReady(true);
        return;
      }
      try {
        const { record } = await pb.collection('users').authRefresh();
        if (!cancelled) setUser(toSessionUser(record));
      } catch {
        pb.authStore.clear();
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    void verify();

    // Keeps React in step with the store when the SDK clears it itself —
    // an expired token during a background refetch, or another tab signing out.
    const unsubscribe = pb.authStore.onChange((_token, record) => {
      if (!cancelled) setUser(toSessionUser(record));
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      await pb.collection('users').authWithPassword(email, password);
    } catch {
      // Deliberately not distinguishing "no such user" from "wrong password".
      throw new Error('Those credentials were not recognised.');
    }

    const record = toSessionUser(pb.authStore.record);
    if (!isStaff(record)) {
      pb.authStore.clear();
      // Same wording as a bad password, so this cannot be used to discover
      // which addresses belong to staff.
      throw new Error('Those credentials were not recognised.');
    }
    setUser(record);
  }, []);

  const signOut = useCallback(() => {
    pb.authStore.clear();
    setUser(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ ready, user, signIn, signOut }),
    [ready, user, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}
