/**
 * GitHub device sign-in for the VS Code extension.
 *
 * The flow talks only to the Codle backend:
 *   1. GET  /api/v1/github/device/start -> user code + verification URL
 *   2. the user approves the code on GitHub
 *   3. GET  /api/v1/github/device/poll  -> Codle session (JWT)
 *
 * This module has no `vscode` import, so it can be tested in plain Node.
 */

export interface DeviceCode {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in?: number;
  interval?: number;
}

export interface DeviceUser {
  id: string;
  email: string;
  name: string;
  picture?: string | null;
  plan: string;
  github_login?: string | null;
}

export interface DeviceSession {
  access_token: string;
  token_type?: string;
  user: DeviceUser;
}

export type PollResult =
  | { status: "pending" }
  | ({ status: "ok" } & DeviceSession);

export interface DeviceLoginOptions {
  backendUrl: string;
  onCode: (info: {
    userCode: string;
    verificationUri: string;
    expiresInSeconds: number;
  }) => void | Promise<void>;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  now?: () => number;
  signal?: AbortSignal;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/** Validate and normalize the backend origin. Remote hosts must use https. */
export function normalizeBackendUrl(raw: string): string {
  const value = (raw || "").trim().replace(/\/+$/, "");
  if (!value) {
    throw new Error("Set codle.backendUrl to your Codle backend URL.");
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`The Codle backend URL is not valid: ${raw}`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("The Codle backend URL must start with https:// or http://.");
  }
  if (parsed.protocol === "http:" && !LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("Use https:// for a Codle backend that is not on this computer.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Do not put a password in the Codle backend URL.");
  }
  return value;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const body = (await response.json()) as unknown;
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function errorDetail(body: Record<string, unknown>, status: number, fallback: string): string {
  const detail = typeof body.detail === "string" ? body.detail : "";
  return detail || `${fallback} (HTTP ${status}).`;
}

export async function startDeviceLogin(
  backendUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DeviceCode> {
  const base = normalizeBackendUrl(backendUrl);
  let response: Response;
  try {
    response = await fetchImpl(`${base}/api/v1/github/device/start`, {
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new Error(`Codle could not reach ${base}. Check the network and codle.backendUrl.`);
  }
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(errorDetail(body, response.status, "GitHub sign-in could not start"));
  }
  if (
    typeof body.device_code !== "string" ||
    typeof body.user_code !== "string" ||
    typeof body.verification_uri !== "string"
  ) {
    throw new Error("The Codle backend did not return a GitHub sign-in code.");
  }
  return body as unknown as DeviceCode;
}

export async function pollDeviceLogin(
  backendUrl: string,
  deviceCode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PollResult> {
  const base = normalizeBackendUrl(backendUrl);
  const url = `${base}/api/v1/github/device/poll?device_code=${encodeURIComponent(deviceCode)}`;
  let response: Response;
  try {
    response = await fetchImpl(url, { headers: { Accept: "application/json" } });
  } catch {
    // A real network drop is not a denial. Try again on the next tick.
    return { status: "pending" };
  }
  const body = await readJson(response);
  if (response.status === 429) {
    // The poll cap is generous; back off and keep waiting until expiry.
    return { status: "pending" };
  }
  if (!response.ok) {
    throw new Error(errorDetail(body, response.status, "GitHub sign-in failed"));
  }
  if (body.status === "pending") {
    return { status: "pending" };
  }
  if (typeof body.access_token === "string" && body.access_token) {
    const user = body.user as DeviceUser | undefined;
    if (!user || typeof user.id !== "string") {
      throw new Error("The Codle server did not return the signed-in account.");
    }
    return {
      status: "ok",
      access_token: body.access_token,
      token_type: typeof body.token_type === "string" ? body.token_type : "bearer",
      user,
    };
  }
  throw new Error("The Codle server sent an unexpected sign-in reply.");
}

export function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("Sign-in cancelled."));
      return;
    }
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(new Error("Sign-in cancelled."));
    };
    const cleanup = () => signal?.removeEventListener("abort", onAbort);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function abortIfNeeded(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error("Sign-in cancelled.");
  }
}

/** Run the whole device flow and resolve with the Codle session. */
export async function runDeviceLogin(options: DeviceLoginOptions): Promise<DeviceSession> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? delay;
  const now = options.now ?? Date.now;
  const signal = options.signal;

  abortIfNeeded(signal);
  const device = await startDeviceLogin(options.backendUrl, fetchImpl);
  const expiresInSeconds = device.expires_in && device.expires_in > 0 ? device.expires_in : 900;
  await options.onCode({
    userCode: device.user_code,
    verificationUri: device.verification_uri,
    expiresInSeconds,
  });

  const intervalMs = Math.max(5, device.interval ?? 5) * 1000;
  const expiresAt = now() + expiresInSeconds * 1000;
  for (;;) {
    abortIfNeeded(signal);
    if (now() >= expiresAt) {
      throw new Error("The GitHub code expired. Run \"Codle: Connect GitHub\" again for a new code.");
    }
    await sleep(intervalMs, signal);
    abortIfNeeded(signal);
    if (now() >= expiresAt) {
      throw new Error("The GitHub code expired. Run \"Codle: Connect GitHub\" again for a new code.");
    }
    const result = await pollDeviceLogin(options.backendUrl, device.device_code, fetchImpl);
    if (result.status === "ok") {
      return result;
    }
  }
}
