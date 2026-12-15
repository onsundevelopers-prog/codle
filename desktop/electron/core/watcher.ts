import path from "node:path";

import chokidar, { type FSWatcher } from "chokidar";

import type { ProjectRecord } from "../../shared/types";
import { IGNORED_DIRS } from "./scanner";

const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|py|html?|css|scss|less|json)$/i;

function ignored(candidate: string): boolean {
  const parts = candidate.split(path.sep);
  return parts.some((part) => IGNORED_DIRS.has(part) || part === ".git");
}

export class ProjectWatcher {
  private watchers = new Map<string, FSWatcher>();
  private timers = new Map<string, NodeJS.Timeout>();
  private onChange: ((projectId: string, file: string) => void) | null = null;

  setListener(listener: (projectId: string, file: string) => void): void {
    this.onChange = listener;
  }

  sync(projects: ProjectRecord[], enabled: boolean): void {
    this.stopAll();
    if (!enabled) return;
    for (const project of projects.filter((item) => item.monitor).slice(0, 5)) {
      const watcher = chokidar.watch(project.root, {
        ignored: (candidate) => ignored(candidate),
        ignoreInitial: true,
        persistent: true,
        depth: 12,
        awaitWriteFinish: { stabilityThreshold: 600, pollInterval: 100 },
      });
      const notify = (file: string) => {
        if (!CODE.test(file)) return;
        const existing = this.timers.get(project.id);
        if (existing) clearTimeout(existing);
        this.timers.set(
          project.id,
          setTimeout(() => {
            this.timers.delete(project.id);
            this.onChange?.(project.id, file);
          }, 1200),
        );
      };
      watcher.on("add", notify);
      watcher.on("change", notify);
      watcher.on("unlink", notify);
      watcher.on("error", () => {
        // A folder can disappear while it is being watched. Keep the others.
      });
      this.watchers.set(project.id, watcher);
    }
  }

  stop(projectId: string): void {
    const watcher = this.watchers.get(projectId);
    if (watcher) {
      void watcher.close();
      this.watchers.delete(projectId);
    }
    const timer = this.timers.get(projectId);
    if (timer) clearTimeout(timer);
    this.timers.delete(projectId);
  }

  stopAll(): void {
    for (const id of [...this.watchers.keys()]) this.stop(id);
  }
}
