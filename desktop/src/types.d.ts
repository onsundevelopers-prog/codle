import type {
  AppConfig,
  ExtensionInfo,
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

export interface CodleApi {
  appInfo(): Promise<AppInfo>;
  chooseProject(): Promise<string | null>;
  scan(root: string): Promise<ScanResult>;
  cancelScan(): Promise<boolean>;
  onScanProgress(callback: (progress: ScanProgress) => void): () => void;
  previewRepair(root: string, finding: ScanFinding): Promise<RepairPreview>;
  applyRepair(root: string, finding: ScanFinding, expectedOriginalHash: string): Promise<RepairResult>;
  extensions(): Promise<ExtensionInfo[]>;
  getSettings(): Promise<AppConfig>;
  saveSettings(config: AppConfig): Promise<AppConfig>;
  secretStatus(): Promise<SecretStatus>;
  saveKey(key: string): Promise<{ ok: boolean }>;
  clearKey(): Promise<{ ok: boolean }>;
  testKey(): Promise<KeyTestResult>;
  explain(finding: ScanFinding): Promise<ExplainResult>;
  backendHealth(): Promise<boolean>;
  githubStatus(): Promise<GithubStatus>;
  githubLogin(): Promise<GithubLoginResult>;
  githubCancel(): Promise<boolean>;
  githubLogout(): Promise<{ signedIn: boolean }>;
  onGithubPending(callback: (info: GithubPending) => void): () => void;
  openExternal(url: string): Promise<boolean>;
}

declare global {
  interface Window {
    codle?: CodleApi;
  }
}

export {};
