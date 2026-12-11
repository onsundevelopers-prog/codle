// The Vite dev proxy forwards /api to the local backend, and vercel.json
// routes /api/* to the backend service in production. The default is therefore
// same-origin, which also keeps the session token out of cross-origin calls.
// VITE_API_URL is optional and only used when an operator sets it explicitly.
function resolveApiUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return "/api/v1";
  const trimmed = value.replace(/\/+$/, "");
  if (trimmed.endsWith("/api/v1")) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return `${trimmed}/api/v1`;
  return `${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}/api/v1`;
}

export const API_URL = resolveApiUrl(
  (import.meta.env.VITE_API_URL as string | undefined) ?? ""
);

// The version suffix lets a future format change ignore old values.
export const TOKEN_KEY = "codle.session.v1";
const LEGACY_TOKEN_KEY = "codle.access_token";
const UNAUTHORIZED_EVENT = "codle:unauthorized";

// localStorage can throw (for example in private mode). A memory fallback keeps
// the current tab usable instead of failing the whole sign-in.
let memoryToken: string | null = null;

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Keep the value in memory for this tab.
  }
}

function storageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to remove.
  }
}

interface JwtPayload {
  exp?: number;
}

function decodePayload(token: string): JwtPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const json = decodeURIComponent(
      window
        .atob(padded)
        .split("")
        .map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`)
        .join("")
    );
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

/** Treat an unreadable token as expired: the backend will reject it anyway. */
export function isTokenExpired(token: string, skewSeconds = 30): boolean {
  const payload = decodePayload(token);
  if (!payload || typeof payload.exp !== "number") return true;
  return payload.exp * 1000 <= Date.now() + skewSeconds * 1000;
}

function migrateLegacyToken(): string | null {
  let legacy: string | null = null;
  try {
    legacy = window.sessionStorage.getItem(LEGACY_TOKEN_KEY);
    window.sessionStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    legacy = null;
  }
  if (!legacy) legacy = storageGet(LEGACY_TOKEN_KEY);
  storageRemove(LEGACY_TOKEN_KEY);
  if (legacy) storageSet(TOKEN_KEY, legacy);
  return legacy;
}

export function readToken(): string | undefined {
  const stored = storageGet(TOKEN_KEY) ?? memoryToken ?? migrateLegacyToken();
  if (!stored) return undefined;
  if (isTokenExpired(stored)) {
    clearToken();
    return undefined;
  }
  memoryToken = stored;
  return stored;
}

export function saveToken(token: string): void {
  memoryToken = token;
  storageSet(TOKEN_KEY, token);
}

export function clearToken(): void {
  memoryToken = null;
  storageRemove(TOKEN_KEY);
  storageRemove(LEGACY_TOKEN_KEY);
  try {
    window.sessionStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // Storage is unavailable; the memory value is already cleared.
  }
}

/**
 * A 401 means the backend rejected this session. Clear it and let the router
 * move to /login. The login page makes no authenticated request, so this
 * cannot loop.
 */
export function notifyUnauthorized(): void {
  clearToken();
  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
}

export function onUnauthorized(listener: () => void): () => void {
  window.addEventListener(UNAUTHORIZED_EVENT, listener);
  return () => window.removeEventListener(UNAUTHORIZED_EVENT, listener);
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export async function api<T>(
  path: string,
  token: string | undefined,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
  });
  if (!response.ok) {
    if (response.status === 401 && token) {
      notifyUnauthorized();
    }
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) message = body.detail;
    } catch {
      // Keep the status message when the body is not JSON.
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
