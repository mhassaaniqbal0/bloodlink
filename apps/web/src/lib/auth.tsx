'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, apiFetch } from './api';
import { turnOffPush } from './push';
import type { Session, User } from './types';

/**
 * Sign-in state for the whole app.
 * - The access token (15 min) lives only in memory.
 * - The refresh token is kept in localStorage so a reload keeps you signed in;
 *   each one works once, and the API rotates it on every refresh.
 */
const REFRESH_KEY = 'bloodlink.refreshToken';

/**
 * Refresh tokens work once, and every open tab shares the one in
 * localStorage. Two tabs refreshing at the same moment would spend it twice,
 * which the API treats as theft and signs the user out. The Web Locks API
 * makes tabs take turns; browsers without it fall back to no lock.
 */
function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('bloodlink-refresh', fn) as Promise<T>;
  }
  return fn();
}

type Status = 'loading' | 'signed-in' | 'signed-out';

interface AuthContextValue {
  status: Status;
  user: User | null;
  logIn(email: string, password: string): Promise<User>;
  signUp(input: { name: string; email: string; password: string; phone?: string; role: 'DONOR' | 'REQUESTER' }): Promise<User>;
  /** Starts a private, temporary demo and signs in to it. */
  startDemo(): Promise<User>;
  logOut(): Promise<void>;
  /** An access token valid for at least another minute (for the live connection), or null when signed out. */
  getAccessToken(): Promise<string | null>;
  /** Calls the API as the signed-in user, refreshing the access token once if it has expired. */
  authFetch<T>(path: string, init?: RequestInit): Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const accessToken = useRef<string | null>(null);
  const accessExpiresAt = useRef(0);
  // One refresh at a time: two parallel refreshes with the same token would look like token theft.
  const refreshing = useRef<Promise<string | null> | null>(null);

  const accept = useCallback((session: Session) => {
    accessToken.current = session.accessToken;
    accessExpiresAt.current = Date.now() + session.expiresIn * 1000;
    localStorage.setItem(REFRESH_KEY, session.refreshToken);
    setUser(session.user);
    setStatus('signed-in');
    return session.user;
  }, []);

  const clear = useCallback(() => {
    accessToken.current = null;
    localStorage.removeItem(REFRESH_KEY);
    setUser(null);
    setStatus('signed-out');
  }, []);

  const refresh = useCallback((): Promise<string | null> => {
    refreshing.current ??= withRefreshLock(async () => {
      // Read inside the lock: another tab may have just rotated the token.
      const refreshToken = localStorage.getItem(REFRESH_KEY);
      if (!refreshToken) return null;
      try {
        const pair = await apiFetch<Omit<Session, 'user'>>('/auth/refresh', {
          method: 'POST',
          body: JSON.stringify({ refreshToken }),
        });
        accessToken.current = pair.accessToken;
        accessExpiresAt.current = Date.now() + pair.expiresIn * 1000;
        localStorage.setItem(REFRESH_KEY, pair.refreshToken);
        return pair.accessToken;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) clear();
        return null;
      } finally {
        refreshing.current = null;
      }
    });
    return refreshing.current;
  }, [clear]);

  const getAccessToken = useCallback(async () => {
    if (accessToken.current && accessExpiresAt.current - Date.now() > 60_000) return accessToken.current;
    return refresh();
  }, [refresh]);

  const authFetch = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      const token = accessToken.current ?? (await refresh());
      try {
        return await apiFetch<T>(path, { ...init, token });
      } catch (err) {
        if (!(err instanceof ApiError) || err.status !== 401) throw err;
        const fresh = await refresh();
        if (!fresh) throw err;
        return apiFetch<T>(path, { ...init, token: fresh });
      }
    },
    [refresh],
  );

  // On load: sign back in from the saved refresh token, if there is one.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await refresh();
      if (cancelled) return;
      if (!token) return setStatus('signed-out');
      try {
        const me = await apiFetch<User>('/users/me', { token });
        if (!cancelled) {
          setUser(me);
          setStatus('signed-in');
        }
      } catch {
        if (!cancelled) setStatus('signed-out');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      authFetch,
      getAccessToken,
      async logIn(email, password) {
        const session = await apiFetch<Session>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        return accept(session);
      },
      async signUp(input) {
        const session = await apiFetch<Session>('/auth/signup', { method: 'POST', body: JSON.stringify(input) });
        return accept(session);
      },
      async startDemo() {
        return accept(await apiFetch<Session>('/auth/demo', { method: 'POST' }));
      },
      async logOut() {
        // Stop this device's alerts first, while we can still prove who we are.
        await turnOffPush((path, init) => authFetch(path, init)).catch(() => {});
        const refreshToken = localStorage.getItem(REFRESH_KEY);
        clear();
        if (refreshToken) {
          await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) }).catch(() => {});
        }
      },
    }),
    [status, user, authFetch, getAccessToken, accept, clear],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
