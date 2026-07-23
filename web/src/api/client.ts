import { API_BASE_URL } from './config';

interface Tokens {
  accessToken: string;
  refreshToken: string;
}
const KEY = 'topcorner.web.tokens';

export function getTokens(): Tokens | null {
  const raw = localStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as Tokens) : null;
}
export function setTokens(t: Tokens): void {
  localStorage.setItem(KEY, JSON.stringify(t));
}
export function clearTokens(): void {
  localStorage.removeItem(KEY);
}

export class ApiError extends Error {
  status: number;
  body?: unknown;
  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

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

let refreshing: Promise<Tokens | null> | null = null;
async function refreshTokens(): Promise<Tokens | null> {
  const tokens = getTokens();
  if (!tokens?.refreshToken) return null;
  const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: tokens.refreshToken }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as Tokens;
  const next = { accessToken: data.accessToken, refreshToken: data.refreshToken };
  setTokens(next);
  return next;
}
function ensureRefreshed(): Promise<Tokens | null> {
  if (!refreshing) refreshing = refreshTokens().finally(() => (refreshing = null));
  return refreshing;
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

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

  const tokens = getTokens();
  let res = await request(tokens?.accessToken);
  if (res.status === 401 && tokens?.refreshToken) {
    const next = await ensureRefreshed();
    if (next) res = await request(next.accessToken);
    else {
      clearTokens();
      onUnauthorized?.();
      throw new ApiError(401, 'Session expired — sign in again.');
    }
  }
  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      /* non-JSON */
    }
    throw new ApiError(res.status, errorMessage(body, res.statusText), body);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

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
      /* non-JSON */
    }
    throw new ApiError(res.status, errorMessage(b, res.statusText), b);
  }
  return (await res.json()) as T;
}
