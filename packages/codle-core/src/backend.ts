import type { AnalyzeResponse } from "./types";
import { readConfig } from "./config";

export interface BackendOptions {
  baseUrl?: string;
  token?: string;
  timeoutMs?: number;
}

export async function backendBaseUrl(override?: string): Promise<string> {
  if (override) {
    return override.replace(/\/+$/, "");
  }
  if (process.env.CODLE_BACKEND_URL) {
    return process.env.CODLE_BACKEND_URL.replace(/\/+$/, "");
  }
  return (await readConfig()).backendUrl;
}

function headers(token?: string): Record<string, string> {
  const result: Record<string, string> = { "Content-Type": "application/json" };
  if (token) {
    result.Authorization = `Bearer ${token}`;
  }
  return result;
}

async function requestJson<T>(url: string, body: unknown, opts: BackendOptions): Promise<T> {
  const timeout = opts.timeoutMs ?? 45_000;
  const response = await fetch(url, {
    method: "POST",
    headers: headers(opts.token || process.env.CODLE_TOKEN),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    const text = (await response.text()).slice(0, 500);
    throw new Error(`Codle backend returned ${response.status}: ${text || response.statusText}`);
  }
  return (await response.json()) as T;
}

export async function backendHealth(opts: BackendOptions = {}): Promise<boolean> {
  try {
    const base = await backendBaseUrl(opts.baseUrl);
    const response = await fetch(`${base}/health`, {
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function analyzeFile(
  filePath: string,
  language: string,
  content: string,
  opts: BackendOptions = {}
): Promise<AnalyzeResponse> {
  const base = await backendBaseUrl(opts.baseUrl);
  return requestJson<AnalyzeResponse>(`${base}/api/v1/analyze`, {
    file_path: filePath,
    language,
    content,
  }, opts);
}

export async function verifyContent(
  language: string,
  content: string,
  opts: BackendOptions = {}
): Promise<{ valid: boolean; error?: string | null }> {
  const base = await backendBaseUrl(opts.baseUrl);
  return requestJson<{ valid: boolean; error?: string | null }>(
    `${base}/api/v1/analyze/verify`,
    { language, content },
    { ...opts, timeoutMs: opts.timeoutMs ?? 15_000 }
  );
}
