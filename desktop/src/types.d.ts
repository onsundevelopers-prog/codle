import type {
  AppConfig,
  ExtensionInfo,
  FileScanResult,
  RepairPreview,
  RepairResult,
  ScanFinding,
  ScanProgress,
  ScanResult,
} from "@codle/core";

export interface AppInfo {
  version: string;
  platform: string;
  config: AppConfig;
  userData: string;
}

export interface SecretStatus {
  available: boolean;
  hasKey: boolean;
}

export interface KeyTestResult {
  ok: boolean;
  models?: string[];
  error?: string;
}

export interface ExplainResult {
  ok: boolean;
  text?: string;
  error?: string;
}

export interface GithubUser {
  id?: string;
  login?: string;
  name?: string;
  email?: string;
  picture?: string;
  plan?: string;
}

export interface GithubStatus {
  available: boolean;
  signedIn: boolean;
  user: GithubUser | null;
}

export interface GithubPending {
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

export interface GithubLoginResult {
  signedIn: boolean;
  cancelled?: boolean;
  user?: GithubUser | null;
}

export interface EditorApp {
  id: string;
  name: string;
}

export interface OpenInEditorResult {
  ok: boolean;
  editor: string;
}

export interface SavedMap {
  id: string;
  name: string;
  root: string;
  updatedAt: string;
  boards: number;
  cards: number;
}

export interface ConfirmApplyInfo {
  title?: string;
  message?: string;
  detail?: string;
}

export interface CodleApi {
  readonly platform: string;
  appInfo(): Promise<AppInfo>;
  chooseFile(): Promise<string | null>;
  chooseFolder(): Promise<string | null>;
  scanFile(filePath: string): Promise<FileScanResult>;
  scanFolder(root: string): Promise<ScanResult>;
  cancelScan(): Promise<boolean>;
  onScanProgress(callback: (progress: ScanProgress) => void): () => void;
  previewRepair(root: string, finding: ScanFinding): Promise<RepairPreview>;
  confirmApply(info: ConfirmApplyInfo): Promise<boolean>;
  applyRepair(root: string, finding: ScanFinding, expectedOriginalHash: string): Promise<RepairResult>;
  extensions(): Promise<ExtensionInfo[]>;
  editors(): Promise<EditorApp[]>;
  openInEditor(filePath: string, line: number, column: number, editor: string): Promise<OpenInEditorResult>;
  openMap(root: string): Promise<{ opened: boolean; workspaceId: string }>;
  savedMaps(): Promise<SavedMap[]>;
  openSavedMap(workspaceId: string): Promise<{ opened: boolean; workspaceId: string }>;
  onMapsChanged(callback: () => void): () => void;
  getSettings(): Promise<AppConfig>;
  saveSettings(config: AppConfig): Promise<AppConfig>;
  secretStatus(): Promise<SecretStatus>;
  saveKey(key: string): Promise<{ ok: boolean }>;
  clearKey(): Promise<{ ok: boolean }>;
  testKey(): Promise<KeyTestResult>;
  explain(finding: ScanFinding): Promise<ExplainResult>;
  engineHealth(): Promise<boolean>;
  githubStatus(): Promise<GithubStatus>;
  githubLogin(): Promise<GithubLoginResult>;
  githubCancel(): Promise<boolean>;
  githubLogout(): Promise<{ signedIn: boolean }>;
  onGithubPending(callback: (info: GithubPending) => void): () => void;
  openExternal(url: string): Promise<boolean>;
  minimizeWindow(): Promise<boolean>;
  toggleMaximizeWindow(): Promise<boolean>;
  closeWindow(): Promise<boolean>;
}

declare global {
  interface Window {
    codle?: CodleApi;
  }
}

export {};
