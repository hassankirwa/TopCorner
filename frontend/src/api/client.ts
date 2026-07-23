import { API_BASE_URL } from '@/api/config';
import { clearTokens, getTokens, setTokens, type Tokens } from '@/api/tokenStore';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** AuthContext registers a callback so a failed refresh can force sign-out. */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  onUnauthorized = fn;
}

function errorMessage(body: unknown, fallback: string): string {
  const m = (body as { message?: unknown })?.message;
  if (Array.isArray(m)) return m.join(', ');
  if (typeof m === 'string') return m;
  return fallback;
}

// Single-flight: many requests hitting 401 at once share one refresh call.
let refreshing: Promise<Tokens | null> | null = null;

async function refreshTokens(): Promise<Tokens | null> {
  const tokens = await getTokens();
  if (!tokens?.refreshToken) return null;
  const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: tokens.refreshToken }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as Tokens;
  const next = { accessToken: data.accessToken, refreshToken: data.refreshToken };
  await setTokens(next);
  return next;
}

function ensureRefreshed(): Promise<Tokens | null> {
  if (!refreshing) {
    refreshing = refreshTokens().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

/** Authenticated request: attaches the bearer token and refreshes once on 401. */
export async function apiFetch<T>(path: string, opts: Options = {}): Promise<T> {
  const request = (token?: string) => {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${API_BASE_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  };

  const tokens = await getTokens();
  let res = await request(tokens?.accessToken);

  if (res.status === 401 && tokens?.refreshToken) {
    const next = await ensureRefreshed();
    if (next) {
      res = await request(next.accessToken);
    } else {
      await clearTokens();
      onUnauthorized?.();
      throw new ApiError(401, 'Your session expired — please sign in again.');
    }
  }

  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, errorMessage(body, res.statusText), body);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Unauthenticated POST for the auth endpoints (no bearer, no refresh). */
export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let b: unknown;
    try {
      b = await res.json();
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, errorMessage(b, res.statusText), b);
  }
  return (await res.json()) as T;
}
