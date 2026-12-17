import { LocalEngine } from "./localEngine";
import { AnalyzeResponse } from "./types";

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

/**
 * Client for the Codle desktop app's local engine.
 *
 * The desktop app runs the engine on a free loopback port and writes the URL
 * and per-run token to desktop-engine.json. This client reads that file, sends
 * the token as a bearer credential and retries once with a fresh read when the
 * engine restarted (new port or new token).
 */
export class CodleApi {
  constructor(private readonly engine: LocalEngine = new LocalEngine()) {}

  private async request<T>(
    pathname: string,
    init: RequestInit = {},
    timeoutMs = 45000
  ): Promise<T> {
    let lastError: CodleApiError | undefined;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const runtime = await this.engine.locate(attempt > 0);
      if (!runtime) {
        throw new CodleApiError(
          "Codle desktop is not running. Start the Codle desktop app, then try again.",
          0
        );
      }

      const headers = new Headers(init.headers);
      if (init.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      headers.set("Authorization", `Bearer ${runtime.token}`);

      let response: Response;
      try {
        response = await fetch(`${runtime.url}${pathname}`, {
          ...init,
          headers,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const reason = error instanceof Error ? error.message : "network error";
        lastError = new CodleApiError(
          `Codle cannot reach the local engine. Start the Codle desktop app and try again. (${reason})`,
          0
        );
        // The desktop app may have restarted with a new port and token.
        continue;
      }

      if (response.status === 401 && attempt === 0) {
        // The engine may have restarted with a new per-run token.
        lastError = new CodleApiError("The local Codle engine did not accept the connection.", 401);
        continue;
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
    throw lastError ?? new CodleApiError("Codle could not reach the local engine.", 0);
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
      45000
    );
  }

  /** True when the desktop app wrote its engine file and the engine answers. */
  async isAvailable(): Promise<boolean> {
    const runtime = await this.engine.locate(true);
    if (!runtime) {
      return false;
    }
    try {
      const response = await fetch(`${runtime.url}/health/live`, {
        signal: AbortSignal.timeout(1500),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Post-apply syntax check. Returns undefined when the engine can't be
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
        8000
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
        25000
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
}
