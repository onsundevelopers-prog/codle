import * as vscode from "vscode";
import { AnalyzeResponse, AuthResponse } from "./types";

/** The public Codle API. Users can point `codle.backendUrl` at a self-hosted API. */
export const DEFAULT_BACKEND_URL = "https://codle-snowy.vercel.app";

/** An API failure with the HTTP status, so callers can tell 401 from offline. */
export class CodleApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "CodleApiError";
  }
}

export interface DeviceStart {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in?: number;
  interval?: number;
}

export interface DevicePoll {
  status?: string;
  access_token?: string;
  token_type?: string;
  user?: AuthResponse["user"];
  detail?: string;
}

export class CodleApi {
  constructor(private readonly getToken: () => Promise<string | undefined>) {}

  get backendUrl(): string {
    const configured = vscode.workspace
      .getConfiguration("codle")
      .get<string>("backendUrl", DEFAULT_BACKEND_URL);
    return (configured || DEFAULT_BACKEND_URL).trim().replace(/\/+$/, "");
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    options: { auth?: boolean; timeoutMs?: number } = {}
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (options.auth !== false) {
      const token = await this.getToken();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    }

    let response: Response;
    try {
      response = await fetch(`${this.backendUrl}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(options.timeoutMs ?? 45000),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "network error";
      throw new CodleApiError(
        `Codle cannot reach ${this.backendUrl}. Check the codle.backendUrl setting. (${reason})`,
        0
      );
    }

    if (!response.ok) {
      let detail = `Request failed (${response.status})`;
      try {
        const body = (await response.json()) as { detail?: string };
        if (body.detail) {
          detail = body.detail;
        }
      } catch {
        // Keep the status message when the body is not JSON.
      }
      throw new CodleApiError(detail, response.status);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  }

  async analyze(
    filePath: string,
    language: string,
    content: string,
    projectRoot?: string,
    focusLines?: number[]
  ): Promise<AnalyzeResponse> {
    return this.request<AnalyzeResponse>(
      "/api/v1/analyze",
      {
        method: "POST",
        body: JSON.stringify({
          file_path: filePath,
          language,
          content,
          project_root: projectRoot,
          // 1-based lines the user recently edited — AI prioritizes these hotspots
          focus_lines: focusLines && focusLines.length > 0 ? focusLines : undefined,
        }),
      },
      { timeoutMs: 45000 }
    );
  }

  /** Current account for a saved session. Throws 401 when the token is stale. */
  async me(): Promise<AuthResponse["user"]> {
    return this.request<AuthResponse["user"]>("/api/v1/auth/me", {}, { timeoutMs: 10000 });
  }

  /** Start GitHub's device flow. No localhost callback server is needed. */
  async deviceStart(): Promise<DeviceStart> {
    return this.request<DeviceStart>("/api/v1/github/device/start", {}, { auth: false, timeoutMs: 20000 });
  }

  async devicePoll(deviceCode: string): Promise<DevicePoll> {
    return this.request<DevicePoll>(
      `/api/v1/github/device/poll?device_code=${encodeURIComponent(deviceCode)}`,
      {},
      { auth: false, timeoutMs: 20000 }
    );
  }

  /**
   * Post-apply syntax check. Returns undefined when the backend can't be
   * reached — callers treat that as "unknown" and keep the user's edit.
   */
  async verify(
    language: string,
    content: string
  ): Promise<{ valid: boolean; error?: string | null } | undefined> {
    try {
      return await this.request<{ valid: boolean; error?: string | null }>(
        "/api/v1/analyze/verify",
        { method: "POST", body: JSON.stringify({ language, content }) },
        { timeoutMs: 8000 }
      );
    } catch {
      return undefined;
    }
  }

  /**
   * Auto-repair a broken Accept: may add imports / define missing vars.
   * Returns null when no verified repair is available.
   */
  async repair(params: {
    language: string;
    content: string;
    line: number;
    endLine?: number;
    title: string;
    message: string;
    failedFix: string;
    error: string;
  }): Promise<{ fix_code: string; line: number; end_line: number } | null> {
    try {
      const data = await this.request<{
        fix_code?: string | null;
        line?: number | null;
        end_line?: number | null;
      }>(
        "/api/v1/analyze/repair",
        {
          method: "POST",
          body: JSON.stringify({
            language: params.language,
            content: params.content,
            line: params.line,
            end_line: params.endLine,
            title: params.title,
            message: params.message,
            failed_fix: params.failedFix,
            error: params.error,
          }),
        },
        { timeoutMs: 25000 }
      );
      if (!data.fix_code || !data.line) {
        return null;
      }
      return {
        fix_code: data.fix_code,
        line: data.line,
        end_line: data.end_line ?? data.line,
      };
    } catch {
      return null;
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.request<unknown>("/health", {}, { auth: false, timeoutMs: 5000 });
      return true;
    } catch {
      return false;
    }
  }
}
