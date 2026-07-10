import * as vscode from "vscode";
import { AnalyzeResponse } from "./types";

export class CodleApi {
  constructor(
    private readonly getToken: () => Promise<string | undefined>
  ) {}

  private get backendUrl(): string {
    return vscode.workspace.getConfiguration("codle").get<string>("backendUrl", "http://127.0.0.1:8000");
  }

  async analyze(
    filePath: string,
    language: string,
    content: string,
    projectRoot?: string,
    focusLines?: number[]
  ): Promise<AnalyzeResponse> {
    const token = await this.getToken();

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token && token !== "dev-mock-token") {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const resp = await fetch(`${this.backendUrl}/api/v1/analyze`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        file_path: filePath,
        language,
        content,
        project_root: projectRoot,
        // 1-based lines the user recently edited — AI prioritizes these hotspots
        focus_lines: focusLines && focusLines.length > 0 ? focusLines : undefined,
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!resp.ok) {
      throw new Error(`Codle API error: ${resp.status} ${await resp.text()}`);
    }

    return (await resp.json()) as AnalyzeResponse;
  }

  async healthCheck(): Promise<boolean> {
    try {
      const resp = await fetch(`${this.backendUrl}/health`, {
        signal: AbortSignal.timeout(5000),
      });
      return resp.ok;
    } catch {
      return false;
    }
  }
}
