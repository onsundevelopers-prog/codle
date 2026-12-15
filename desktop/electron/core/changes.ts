import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { createTwoFilesPatch } from "diff";

import type {
  ChangeFile,
  ChangeRecord,
  ChangeStatus,
  Confidence,
} from "../../shared/types";

export interface ChangeDraftFile {
  path: string;
  before: string;
  after: string;
  description?: string;
}

export interface ChangeDraft {
  projectId: string;
  title: string;
  summary: string;
  source: ChangeRecord["source"];
  confidence: Confidence;
  files: ChangeDraftFile[];
}

export interface VerifyResult {
  ok: boolean;
  message: string;
}

export type VerifyChange = (record: ChangeRecord, root: string) => Promise<VerifyResult>;

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** Resolve a relative path and reject absolute paths, `..`, and empty paths. */
export function resolveInside(root: string, relative: string): string {
  const cleaned = relative.replace(/\\/g, "/").trim();
  if (!cleaned || cleaned.startsWith("/") || cleaned.startsWith("~")) {
    throw new Error("A proposed path must be relative to the project.");
  }
  if (/^[A-Za-z]:/.test(cleaned)) {
    throw new Error("A proposed path must not contain a drive letter.");
  }
  const target = path.resolve(root, cleaned);
  const rel = path.relative(path.resolve(root), target);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("A proposed path is outside the authorized project.");
  }
  return target;
}

function readIfExists(file: string): string | null {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function writeAtomic(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.codle-${process.pid}-${Date.now()}.tmp`;
  fs.writeFileSync(temp, content, { encoding: "utf8", mode: 0o600 });
  try {
    fs.renameSync(temp, file);
  } catch (error) {
    try {
      fs.unlinkSync(temp);
    } catch {
      // Ignore cleanup failure.
    }
    throw error;
  }
}

function diffFor(files: ChangeDraftFile[]): string {
  return files
    .map((file) =>
      createTwoFilesPatch(
        `a/${file.path}`,
        `b/${file.path}`,
        file.before,
        file.after,
        "before",
        "after",
        { context: 3 },
      ),
    )
    .join("\n");
}

export class ChangeStore {
  private readonly file: string;
  private readonly backupRoot: string;
  private records: ChangeRecord[] = [];

  constructor(dataDir: string) {
    this.file = path.join(dataDir, "changes.json");
    this.backupRoot = path.join(dataDir, "backups");
    this.load();
  }

  private load(): void {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, "utf8")) as unknown;
      if (Array.isArray(parsed)) {
        this.records = parsed
          .filter(
            (item): item is ChangeRecord =>
              Boolean(
                item &&
                  typeof item === "object" &&
                  "id" in item &&
                  "status" in item &&
                  Array.isArray((item as ChangeRecord).files) &&
                  typeof (item as ChangeRecord).diff === "string",
              ),
          )
          .map((record) =>
            record.status === "pending"
              ? {
                  ...record,
                  status: "failed",
                  verification: "Preview expired",
                  error:
                    "The preview expired when Codle restarted. Prepare the fix again.",
                }
              : record,
          );
      }
    } catch {
      this.records = [];
    }
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    writeAtomic(this.file, JSON.stringify(this.records.slice(-200), null, 2));
  }

  list(): ChangeRecord[] {
    return [...this.records].reverse();
  }

  get(id: string): ChangeRecord | null {
    return this.records.find((record) => record.id === id) ?? null;
  }

  add(record: ChangeRecord): void {
    this.records.push(record);
    if (this.records.length > 200) this.records = this.records.slice(-200);
    this.persist();
  }

  update(record: ChangeRecord): void {
    const index = this.records.findIndex((item) => item.id === record.id);
    if (index === -1) this.records.push(record);
    else this.records[index] = record;
    this.persist();
  }

  removeProject(projectId: string): void {
    const removed = this.records.filter((record) => record.projectId === projectId);
    this.records = this.records.filter((record) => record.projectId !== projectId);
    for (const record of removed) {
      try {
        fs.rmSync(this.backupDir(record.id), { recursive: true, force: true });
      } catch {
        // The backup may already be gone.
      }
    }
    this.persist();
  }

  backupDir(id: string): string {
    return path.join(this.backupRoot, id);
  }

  saveBackup(record: ChangeRecord, root: string, drafts: ChangeDraftFile[]): void {
    const dir = this.backupDir(record.id);
    fs.mkdirSync(dir, { recursive: true });
    for (const draft of drafts) {
      const absolute = resolveInside(root, draft.path);
      const existing = readIfExists(absolute);
      if (existing === null) continue;
      const target = path.join(dir, "files", draft.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, existing, { encoding: "utf8", mode: 0o600 });
    }
    fs.writeFileSync(
      path.join(dir, "meta.json"),
      JSON.stringify({ id: record.id, projectId: record.projectId, files: record.files }, null, 2),
      { encoding: "utf8", mode: 0o600 },
    );
  }

  readBackup(record: ChangeRecord, relative: string): string | null {
    const base = path.resolve(this.backupRoot, record.id, "files");
    const target = path.resolve(base, relative);
    const inside = path.relative(base, target);
    if (!inside || inside.startsWith("..") || path.isAbsolute(inside)) return null;
    return readIfExists(target);
  }
}

export function createChange(
  store: ChangeStore,
  root: string,
  draft: ChangeDraft,
): ChangeRecord {
  if (draft.files.length === 0) throw new Error("There is nothing to change.");
  if (draft.files.length > 8) throw new Error("A change can touch at most 8 files.");

  const files: ChangeFile[] = [];
  const seen = new Set<string>();
  for (const file of draft.files) {
    const normalized = file.path.replace(/\\/g, "/");
    if (seen.has(normalized)) {
      throw new Error(`The same file appears twice in the change: ${file.path}`);
    }
    seen.add(normalized);
    const absolute = resolveInside(root, file.path);
    const current = readIfExists(absolute);
    const created = current === null;
    if (!created && current !== file.before) {
      throw new Error(
        `The file changed since analysis: ${file.path}. Rescan and prepare the fix again.`,
      );
    }
    if (file.after.length > 2_000_000) {
      throw new Error(`The proposed content is too large: ${file.path}`);
    }
    files.push({
      path: normalized,
      created,
      beforeHash: sha256(file.before),
      afterHash: sha256(file.after),
    });
  }

  const record: ChangeRecord = {
    id: crypto.randomUUID(),
    projectId: draft.projectId,
    title: draft.title,
    summary: draft.summary,
    source: draft.source,
    confidence: draft.confidence,
    status: "pending",
    createdAt: new Date().toISOString(),
    appliedAt: null,
    files,
    diff: diffFor(draft.files),
    verification: "Not applied yet",
    error: null,
  };
  store.add(record);
  return record;
}

function restore(
  store: ChangeStore,
  record: ChangeRecord,
  root: string,
  drafts: ChangeDraftFile[],
): void {
  for (const draft of drafts) {
    const normalized = draft.path.replace(/\\/g, "/");
    const meta = record.files.find((item) => item.path === normalized);
    const absolute = resolveInside(root, draft.path);
    if (meta?.created) {
      try {
        fs.unlinkSync(absolute);
      } catch {
        // The file was already absent.
      }
      continue;
    }
    const backup = store.readBackup(record, normalized);
    if (backup === null) {
      throw new Error(
        `The backup for ${draft.path} is missing; the file was left in place.`,
      );
    }
    writeAtomic(absolute, backup);
  }
}

function restoreSafely(
  store: ChangeStore,
  record: ChangeRecord,
  root: string,
  drafts: ChangeDraftFile[],
): string | null {
  try {
    restore(store, record, root, drafts);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "The backup could not be restored.";
  }
}

export async function applyChange(
  store: ChangeStore,
  record: ChangeRecord,
  root: string,
  drafts: ChangeDraftFile[],
  verify: VerifyChange,
): Promise<ChangeRecord> {
  if (record.status !== "pending") {
    throw new Error(`This change is already ${record.status}.`);
  }
  if (drafts.length !== record.files.length) {
    throw new Error("The change files no longer match the preview.");
  }

  for (const file of drafts) {
    const absolute = resolveInside(root, file.path);
    const current = readIfExists(absolute);
    const meta = record.files.find((item) => item.path === file.path.replace(/\\/g, "/"));
    if (!meta) throw new Error(`Unknown file in change: ${file.path}`);
    if (meta.created && current !== null) {
      throw new Error(`A file appeared after the preview: ${file.path}`);
    }
    if (!meta.created && current === null) {
      throw new Error(`The file was removed after the preview: ${file.path}`);
    }
    if (!meta.created && sha256(current ?? "") !== meta.beforeHash) {
      throw new Error(`The file changed after the preview: ${file.path}`);
    }
  }

  store.saveBackup(record, root, drafts);
  try {
    for (const file of drafts) {
      writeAtomic(resolveInside(root, file.path), file.after);
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "A file could not be written.";
    const restoreError = restoreSafely(store, record, root, drafts);
    const failed: ChangeRecord = {
      ...record,
      status: "failed",
      verification: restoreError
        ? `The write failed and the backup could not be fully restored: ${restoreError}`
        : "The write failed and the backup was restored.",
      error: restoreError ? `${message} ${restoreError}` : message,
    };
    store.update(failed);
    return failed;
  }

  let verification: VerifyResult;
  try {
    verification = await verify(record, root);
  } catch (error) {
    verification = {
      ok: false,
      message: error instanceof Error ? error.message : "The verification failed.",
    };
  }

  if (!verification.ok) {
    const restoreError = restoreSafely(store, record, root, drafts);
    const failed: ChangeRecord = {
      ...record,
      status: "failed",
      verification: restoreError
        ? `${verification.message} The backup could not be fully restored: ${restoreError}`
        : verification.message,
      error: restoreError
        ? `${verification.message} ${restoreError}`
        : verification.message,
    };
    store.update(failed);
    return failed;
  }

  const applied: ChangeRecord = {
    ...record,
    status: "applied",
    appliedAt: new Date().toISOString(),
    verification: verification.message,
    error: null,
  };
  store.update(applied);
  return applied;
}

export function rejectChange(store: ChangeStore, record: ChangeRecord): ChangeRecord {
  if (record.status !== "pending") {
    throw new Error(`This change is already ${record.status}.`);
  }
  const rejected: ChangeRecord = { ...record, status: "rejected" };
  store.update(rejected);
  return rejected;
}

export function rollbackChange(
  store: ChangeStore,
  record: ChangeRecord,
  root: string,
): ChangeRecord {
  if (record.status !== "applied") {
    throw new Error("Only an applied change can be rolled back.");
  }
  const actions: Array<{ absolute: string; backup: string | null; created: boolean }> = [];
  for (const meta of record.files) {
    const absolute = resolveInside(root, meta.path);
    const current = readIfExists(absolute);
    if (meta.created) {
      if (current === null) continue;
      if (sha256(current) !== meta.afterHash) {
        throw new Error(
          `The file changed after Codle applied it: ${meta.path}. Rollback would overwrite newer work.`,
        );
      }
      actions.push({ absolute, backup: null, created: true });
      continue;
    }
    if (current === null || sha256(current) !== meta.afterHash) {
      throw new Error(
        `The file changed after Codle applied it: ${meta.path}. Rollback would overwrite newer work.`,
      );
    }
    const backup = store.readBackup(record, meta.path);
    if (backup === null) {
      throw new Error(`The backup for ${meta.path} is missing.`);
    }
    actions.push({ absolute, backup, created: false });
  }
  for (const action of actions) {
    if (action.created) fs.unlinkSync(action.absolute);
    else writeAtomic(action.absolute, action.backup ?? "");
  }
  const rolledBack: ChangeRecord = {
    ...record,
    status: "rolled-back",
    verification: "Restored the backup",
    error: null,
  };
  store.update(rolledBack);
  return rolledBack;
}

export function changeStatusLabel(status: ChangeStatus): string {
  return status === "rolled-back" ? "Rolled back" : status.charAt(0).toUpperCase() + status.slice(1);
}
