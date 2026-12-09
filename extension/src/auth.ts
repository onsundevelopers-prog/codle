import * as vscode from "vscode";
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
    return raw ? JSON.parse(raw) : undefined;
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

  async login(): Promise<boolean> {
    // Do not create a fake local session. A real GitHub OAuth callback must
    // return a backend-issued session before this command can sign in.
    vscode.window.showErrorMessage(
      "Codle: GitHub sign-in is not configured in this build. Start the backend with its GitHub OAuth settings first."
    );
    return false;
  }
}
