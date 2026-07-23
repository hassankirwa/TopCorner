import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { apiFetch, apiPost, clearTokens, getTokens, setTokens, setUnauthorizedHandler } from '../api/client';

export interface Me {
  id: string;
  email?: string;
  roles: string[];
  displayName: string;
}

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  status: Status;
  me: Me | null;
  isAdmin: boolean;
  isOwner: boolean;
  signIn: (identifier: string, password: string) => Promise<Me>;
  signOut: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

async function fetchMe(): Promise<Me> {
  const raw = await apiFetch<{ id: string; email?: string; roles: string[]; profile?: { displayName?: string } }>('/me');
  return { id: raw.id, email: raw.email, roles: raw.roles ?? [], displayName: raw.profile?.displayName ?? 'You' };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setMe(null);
      setStatus('signedOut');
    });
    if (!getTokens()) {
      setStatus('signedOut');
      return;
    }
    fetchMe()
      .then((m) => {
        setMe(m);
        setStatus('signedIn');
      })
      .catch(() => {
        clearTokens();
        setStatus('signedOut');
      });
    return () => setUnauthorizedHandler(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      me,
      isAdmin: !!me?.roles.includes('PLATFORM_ADMIN'),
      isOwner: !!me?.roles.includes('VENUE_OWNER'),
      async signIn(identifier, password) {
        const res = await apiPost<{ accessToken: string; refreshToken: string }>('/auth/login', {
          identifier,
          password,
        });
        setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
        const m = await fetchMe();
        setMe(m);
        setStatus('signedIn');
        return m;
      },
      signOut() {
        clearTokens();
        setMe(null);
        setStatus('signedOut');
      },
    }),
    [status, me],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
