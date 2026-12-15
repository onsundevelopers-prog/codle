import fs from "node:fs";
import path from "node:path";

import type {
  AssistantAnswer,
  AssistantAskRequest,
  Diagnostic,
  ProjectIntelligence,
  ProjectRecord,
} from "../../shared/types";
import type { BackendSupervisor } from "./backend";
import {
  createChange,
  resolveInside,
  type ChangeDraft,
  type ChangeStore,
} from "./changes";
import { projectSummary } from "./scanner";

interface AssistantResponse {
  answer: string;
  changes: Array<{ path: string; content: string; summary?: string }>;
  provider: string;
  model: string;
}

/**
 * The answer plus the in-memory file drafts for any proposed change. The
 * drafts stay out of the IPC payload (the renderer only needs the change id)
 * and out of the project until the user approves the diff.
 */
export interface AssistantResult {
  answer: AssistantAnswer;
  drafts: ChangeDraft["files"] | null;
}

export class AssistantService {
  constructor(
    private readonly core: () => BackendSupervisor,
    private readonly store: ChangeStore,
    private readonly diagnostics: () => Diagnostic[],
  ) {}

  async ask(
    project: ProjectRecord,
    intelligence: ProjectIntelligence,
    request: AssistantAskRequest,
  ): Promise<AssistantResult> {
    const absolute = resolveInside(project.root, request.filePath);
    let content: string;
    try {
      content = fs.readFileSync(absolute, "utf8");
    } catch {
      throw new Error(`The file could not be read: ${request.filePath}`);
    }
    if (content.length > 200_000) {
      throw new Error("This file is too large for the assistant. Select a smaller file.");
    }
    const related = request.includeDiagnostics
      ? this.diagnostics()
          .filter((item) => item.file === request.filePath)
          .slice(0, 20)
          .map((item) => ({
            line: item.line,
            severity: item.severity,
            title: item.title,
            message: item.message,
          }))
      : [];

    const response = await this.core().request<AssistantResponse>("/api/v1/assistant", {
      method: "POST",
      body: JSON.stringify({
        task: request.task,
        file_path: request.filePath,
        language: intelligence.sourceFiles.find((file) => file.path === request.filePath)?.language || "text",
        content,
        project_root: project.root,
        instruction: request.instruction,
        selection: "",
        diagnostics: related,
        project_summary: projectSummary(intelligence),
      }),
    });

    let change = null;
    let drafts: ChangeDraft["files"] | null = null;
    if (response.changes.length > 0) {
      const proposedDrafts: ChangeDraft["files"] = [];
      for (const proposed of response.changes) {
        const target = resolveInside(project.root, proposed.path);
        let before = "";
        try {
          before = fs.readFileSync(target, "utf8");
        } catch {
          // A new file is allowed when the model proposes one.
        }
        if (proposed.path === request.filePath && before !== content) {
          throw new Error("The file changed while the assistant was answering. Try again.");
        }
        proposedDrafts.push({
          path: proposed.path,
          before,
          after: proposed.content,
          description: proposed.summary,
        });
      }
      change = createChange(this.store, project.root, {
        projectId: project.id,
        title: `AI: ${request.task} ${path.basename(request.filePath)}`,
        summary:
          response.changes.map((item) => item.summary).filter(Boolean).join(" · ") ||
          `Proposed by ${response.provider}/${response.model}`,
        source: "assistant",
        confidence: "suggested",
        files: proposedDrafts,
      });
      drafts = proposedDrafts;
    }

    return {
      answer: {
        answer: response.answer,
        provider: response.provider,
        model: response.model,
        change,
      },
      drafts,
    };
  }
}
