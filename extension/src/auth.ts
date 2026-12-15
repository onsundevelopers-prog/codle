import * as vscode from "vscode";
import { runDeviceLogin } from "./deviceFlow";
import { AuthResponse } from "./types";

const TOKEN_KEY = "codle.accessToken";
const USER_KEY = "codle.user";

export class AuthManager {
  constructor(private readonly secrets: vscode.SecretStorage) {}

  async getToken(): Promise<string | undefined> {
    return this.secrets.get(TOKEN_KEY);
  }

  async getUser(): Promise<AuthResponse["user"] | undefined> {
    const raw = await this.secrets.get(USER_KEY);
    if (!raw) return undefined;
    try {
      return JSON.parse(raw) as AuthResponse["user"];
    } catch {
      return undefined;
    }
  }

  async isAuthenticated(): Promise<boolean> {
    return !!(await this.getToken());
  }

  async saveSession(response: AuthResponse): Promise<void> {
    await this.secrets.store(TOKEN_KEY, response.access_token);
    await this.secrets.store(USER_KEY, JSON.stringify(response.user));
  }

  async clearSession(): Promise<void> {
    await this.secrets.delete(TOKEN_KEY);
    await this.secrets.delete(USER_KEY);
  }

  /**
   * Real GitHub sign-in through the Codle backend device flow.
   * The token is stored in VS Code SecretStorage, never in workspace files.
   */
  async login(
    backendUrl: string,
    onCode: (info: { userCode: string; verificationUri: string; expiresInSeconds: number }) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<AuthResponse["user"]> {
    const session = await runDeviceLogin({ backendUrl, onCode, signal });
    const response: AuthResponse = {
      access_token: session.access_token,
      token_type: session.token_type ?? "bearer",
      user: session.user,
    };
    await this.saveSession(response);
    return session.user;
  }
}
