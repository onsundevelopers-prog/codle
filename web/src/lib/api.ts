import { readDesktopToken } from "@/lib/desktop";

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
// The local loopback engine uses a per-run token instead of a signed JWT. The
// desktop app writes this key for the map page it opens in the system browser.
export const LOCAL_TOKEN_KEY = "codle.local.v1";
const UNAUTHORIZED_EVENT = "codle:unauthorized";

// localStorage can throw (for example in private mode). A memory fallback keeps
// the current tab usable instead of failing the whole sign-in.
let memoryToken: string | null = null;
// True when the last token read came from the local desktop bootstrap. The
// hosted sign-in page cannot replace such a session, so a 401 must not send
// the browser there.
let localSessionActive = false;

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

export function readToken(): string | undefined {
  const desktopToken = readDesktopToken();
  if (desktopToken) {
    localSessionActive = false;
    memoryToken = desktopToken;
    return desktopToken;
  }
  const localToken = storageGet(LOCAL_TOKEN_KEY);
  if (localToken) {
    localSessionActive = true;
    memoryToken = localToken;
    return localToken;
  }
  localSessionActive = false;
  const stored = storageGet(TOKEN_KEY) ?? memoryToken;
  if (!stored) return undefined;
  if (isTokenExpired(stored)) {
    clearToken();
    return undefined;
  }
  memoryToken = stored;
  return stored;
}

export function saveToken(token: string): void {
  localSessionActive = false;
  memoryToken = token;
  storageSet(TOKEN_KEY, token);
  storageRemove(LOCAL_TOKEN_KEY);
}

export function clearToken(): void {
  localSessionActive = false;
  memoryToken = null;
  storageRemove(TOKEN_KEY);
  storageRemove(LOCAL_TOKEN_KEY);
}

/** True when the page uses a local desktop session (not a hosted sign-in). */
export function isLocalSession(): boolean {
  return localSessionActive;
}

/**
 * A 401 means the backend rejected this session. Clear it and let the router
 * move to /login. The login page makes no authenticated request, so this
 * cannot loop.
 */
export function notifyUnauthorized(): void {
  const local = localSessionActive;
  clearToken();
  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { local } }));
}

export function onUnauthorized(listener: (info: { local: boolean }) => void): () => void {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<{ local?: boolean }>).detail;
    listener({ local: Boolean(detail && detail.local) });
  };
  window.addEventListener(UNAUTHORIZED_EVENT, handler);
  return () => window.removeEventListener(UNAUTHORIZED_EVENT, handler);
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
