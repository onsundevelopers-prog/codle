export type Severity = "critical" | "warning" | "suggestion" | "info";
export type Confidence = "confirmed" | "high" | "suggested";
export type DiagnosticSource =
  | "typescript"
  | "python"
  | "codle-rule"
  | "markup"
  | "json"
  | "ai";

export type AppPage =
  | "overview"
  | "projects"
  | "intelligence"
  | "diagnostics"
  | "assistant"
  | "changes"
  | "settings";

export interface Diagnostic {
  id: string;
  projectId: string;
  file: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  severity: Severity;
  title: string;
  message: string;
  why: string;
  recommendation: string;
  confidence: Confidence;
  source: DiagnosticSource;
  code?: string;
  fixAvailable: boolean;
  fixDescription?: string;
}

export interface DiagnosticFix {
  path: string;
  before: string;
  after: string;
  description: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  root: string;
  addedAt: string;
  lastScanAt: string | null;
  monitor: boolean;
}

export interface LanguageStat {
  name: string;
  files: number;
  percent: number;
}

export interface ImportEdge {
  from: string;
  to: string;
  external: boolean;
}

export interface SourceFile {
  path: string;
  language: string;
}

export interface ProjectIntelligence {
  projectId: string;
  root: string;
  name: string;
  scannedAt: string;
  fileCount: number;
  sourceFileCount: number;
  languages: LanguageStat[];
  frameworks: string[];
  packageManager: string;
  scripts: Record<string, string>;
  dependencies: string[];
  devDependencies: string[];
  entryPoints: string[];
  readmeExcerpt: string;
  imports: ImportEdge[];
  unusedDependencies: string[];
  sourceFiles: SourceFile[];
  hasGit: boolean;
  gitBranch: string | null;
  truncated: boolean;
}

export interface VSCodeInfo {
  found: boolean;
  path: string | null;
  version: string | null;
  label: string;
  error: string | null;
}

export interface WorkspaceInfo {
  folder: string;
  title: string;
}

export interface VSCodeStatus {
  running: boolean;
  workspaces: WorkspaceInfo[];
  error: string | null;
}

export interface CoreStatus {
  state: "starting" | "ready" | "failed" | "stopped";
  error: string | null;
  logPath: string | null;
}

export interface AIStatus {
  provider: "gemini" | "openai" | "local" | "";
  model: string;
  configured: boolean;
  localReachable: boolean;
  localModels: string[];
  hasKey: boolean;
  error: string | null;
}

export interface PublicAISettings {
  provider: "gemini" | "openai" | "local";
  model: string;
  baseUrl: string;
  hasKey: boolean;
}

export interface PublicSettings {
  backgroundMonitoring: boolean;
  launchAtStartup: boolean;
  autoUpdate: boolean;
  vscodePath: string | null;
  ai: PublicAISettings;
}

export type ChangeStatus =
  | "pending"
  | "applied"
  | "rejected"
  | "failed"
  | "rolled-back";

export interface ChangeFile {
  path: string;
  created: boolean;
  beforeHash: string;
  afterHash: string;
}

export interface ChangeRecord {
  id: string;
  projectId: string;
  title: string;
  summary: string;
  source: "typescript-fix" | "codle-rule" | "jsx-fix" | "assistant";
  confidence: Confidence;
  status: ChangeStatus;
  createdAt: string;
  appliedAt: string | null;
  files: ChangeFile[];
  diff: string;
  verification: string;
  error: string | null;
}

export interface AssistantAskRequest {
  projectId: string;
  task: "explain" | "fix" | "refactor" | "generate" | "architecture";
  filePath: string;
  instruction: string;
  includeDiagnostics: boolean;
}

export interface AssistantAnswer {
  answer: string;
  provider: string;
  model: string;
  change: ChangeRecord | null;
}

export interface ProjectCheckResult {
  script: string;
  ok: boolean;
  output: string;
  durationMs: number;
}

export interface Bootstrap {
  appVersion: string;
  platform: string;
  firstRun: boolean;
  settings: PublicSettings;
  projects: ProjectRecord[];
  activeProjectId: string | null;
  vscode: VSCodeInfo;
  vscodeStatus: VSCodeStatus;
  core: CoreStatus;
  ai: AIStatus;
  diagnostics: Diagnostic[];
  lastAnalysisAt: string | null;
  notes: string[];
  intelligence: ProjectIntelligence | null;
  changes: ChangeRecord[];
}

export interface ScanProgress {
  projectId: string;
  phase: "scanning" | "analyzing" | "done" | "error";
  message: string;
}

export interface CodleApi {
  bootstrap(): Promise<Bootstrap>;
  openFullWindow(page?: AppPage): Promise<void>;
  showSidePanel(): Promise<void>;
  hideSidePanel(): Promise<void>;
  setSidePanelPinned(pinned: boolean): Promise<void>;
  chooseProject(): Promise<ProjectRecord | null>;
  addProject(root: string): Promise<ProjectRecord>;
  removeProject(projectId: string): Promise<void>;
  setActiveProject(projectId: string): Promise<void>;
  scanProject(projectId: string): Promise<ProjectIntelligence>;
  setProjectMonitor(projectId: string, monitor: boolean): Promise<void>;
  openProjectInVSCode(projectId: string): Promise<void>;
  runProjectCheck(projectId: string, script: string): Promise<ProjectCheckResult>;
  openDiagnostic(diagnosticId: string): Promise<void>;
  prepareFix(diagnosticId: string): Promise<ChangeRecord>;
  detectVSCode(): Promise<VSCodeInfo>;
  locateVSCode(): Promise<VSCodeInfo | null>;
  askAssistant(request: AssistantAskRequest): Promise<AssistantAnswer>;
  applyChange(changeId: string): Promise<ChangeRecord>;
  rejectChange(changeId: string): Promise<void>;
  rollbackChange(changeId: string): Promise<ChangeRecord>;
  saveSettings(patch: SettingsPatch): Promise<PublicSettings>;
  setApiKey(apiKey: string): Promise<PublicSettings>;
  testAI(): Promise<{ ok: boolean; provider: string; model: string; error: string }>;
  openDataFolder(): Promise<void>;
  openExternal(url: string): Promise<void>;
  checkForUpdates(): Promise<string>;
  onState(listener: (state: Bootstrap) => void): () => void;
  onScanProgress(listener: (progress: ScanProgress) => void): () => void;
  onDiagnostics(listener: (diagnostics: Diagnostic[]) => void): () => void;
  onChanges(listener: (changes: ChangeRecord[]) => void): () => void;
  onToast(listener: (message: string) => void): () => void;
  onNavigate(listener: (page: AppPage) => void): () => void;
}

export interface SettingsPatch {
  backgroundMonitoring?: boolean;
  launchAtStartup?: boolean;
  autoUpdate?: boolean;
  vscodePath?: string | null;
  ai?: {
    provider?: "gemini" | "openai" | "local";
    model?: string;
    baseUrl?: string;
  };
}
