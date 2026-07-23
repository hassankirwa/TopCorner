import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { apiPost, setUnauthorizedHandler } from '@/api/client';
import { clearTokens, getTokens, setTokens } from '@/api/tokenStore';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface TokenResponse {
  userId: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface RegisterResult {
  userId: string;
  /** Present in dev (OTP_DEV_ECHO) — the code to enter on the verify step. */
  devCode?: string;
}

interface AuthValue {
  status: Status;
  userId: string | null;
  signIn: (identifier: string, password: string) => Promise<void>;
  register: (params: {
    email?: string;
    phone?: string;
    password: string;
    displayName: string;
  }) => Promise<RegisterResult>;
  verifyOtp: (identifier: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [userId, setUserId] = useState<string | null>(null);

  // Bootstrap from stored tokens on launch.
  useEffect(() => {
    getTokens().then((t) => setStatus(t ? 'signedIn' : 'signedOut'));
  }, []);

  // A failed refresh (in the API client) forces us back to signed-out.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUserId(null);
      setStatus('signedOut');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      userId,
      async signIn(identifier, password) {
        const res = await apiPost<TokenResponse>('/auth/login', { identifier, password });
        await setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
        setUserId(res.userId);
        setStatus('signedIn');
      },
      async register(params) {
        const res = await apiPost<{ userId: string; verification?: { devCode?: string } }>(
          '/auth/register',
          params,
        );
        return { userId: res.userId, devCode: res.verification?.devCode };
      },
      async verifyOtp(identifier, code) {
        const res = await apiPost<TokenResponse>('/auth/verify-otp', { identifier, code });
        await setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
        setUserId(res.userId);
        setStatus('signedIn');
      },
      async signOut() {
        await clearTokens();
        setUserId(null);
        setStatus('signedOut');
      },
    }),
    [status, userId],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
