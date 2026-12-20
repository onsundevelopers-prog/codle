export interface DesktopOpenInBrowserResult {
  ok?: boolean;
  error?: string;
}

export interface DesktopSessionBridge {
  token?: string;
  openInBrowser?: (workspaceId: string) => Promise<DesktopOpenInBrowserResult>;
  close?: () => Promise<boolean>;
}

declare global {
  interface Window {
    codleDesktopSession?: DesktopSessionBridge;
  }
}

/** The desktop map window injects a short-lived local session through preload. */
export function desktopSession(): DesktopSessionBridge | null {
  if (typeof window === "undefined") return null;
  return window.codleDesktopSession ?? null;
}

export function readDesktopToken(): string | undefined {
  const token = desktopSession()?.token;
  return typeof token === "string" && token ? token : undefined;
}
