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
    const config = vscode.workspace.getConfiguration("codle");
    const clientId = config.get<string>("googleClientId", "");

    if (!clientId) {
      // Dev mode: mock login for local testing without Google OAuth
      const backendUrl = config.get<string>("backendUrl", "http://127.0.0.1:8000");
      const mockToken = "dev-mock-token";

      // Store mock session — backend should accept in dev or user configures real OAuth
      await this.saveSession({
        access_token: mockToken,
        token_type: "bearer",
        user: { id: "dev-user", email: "dev@codle.dev", name: "Dev User", plan: "free" },
      });

      vscode.window.showInformationMessage(
        "Codle: Signed in (dev mode). Set codle.googleClientId for Google OAuth."
      );
      return true;
    }

    // Google OAuth via browser redirect
    const redirectUri = `${vscode.env.uriScheme}://codle.codle/auth/callback`;
    const authUrl =
      `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(clientId)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=id_token` +
      `&scope=${encodeURIComponent("openid email profile")}` +
      `&nonce=${Date.now()}`;

    const uri = await vscode.env.asExternalUri(vscode.Uri.parse(authUrl));
    await vscode.env.openExternal(uri);

    vscode.window.showInformationMessage(
      "Codle: Complete sign-in in your browser, then paste your ID token.",
      "Paste Token"
    ).then(async (choice) => {
      if (choice === "Paste Token") {
        const idToken = await vscode.window.showInputBox({
          prompt: "Paste Google ID token",
          password: true,
        });
        if (idToken) {
          await this.exchangeToken(idToken);
        }
      }
    });

    return true;
  }

  private async exchangeToken(idToken: string): Promise<void> {
    const config = vscode.workspace.getConfiguration("codle");
    const backendUrl = config.get<string>("backendUrl", "http://127.0.0.1:8000");

    const resp = await fetch(`${backendUrl}/api/v1/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_token: idToken }),
    });

    if (!resp.ok) {
      vscode.window.showErrorMessage("Codle: Authentication failed.");
      return;
    }

    const data = (await resp.json()) as AuthResponse;
    await this.saveSession(data);
    vscode.window.showInformationMessage(`Codle: Welcome, ${data.user.name}!`);
  }
}
