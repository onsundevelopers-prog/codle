import * as vscode from "vscode";
import { CodleApi, CodleApiError } from "./api";
import { AuthResponse } from "./types";

const TOKEN_KEY = "codle.accessToken";
const USER_KEY = "codle.user";
const MIN_POLL_MS = 5000;

function delay(ms: number, token: vscode.CancellationToken): Promise<boolean> {
  return new Promise((resolve) => {
    if (token.isCancellationRequested) {
      resolve(false);
      return;
    }
    const timer = setTimeout(() => {
      disposable.dispose();
      resolve(!token.isCancellationRequested);
    }, ms);
    const disposable = token.onCancellationRequested(() => {
      clearTimeout(timer);
      disposable.dispose();
      resolve(false);
    });
  });
}

export class AuthManager {
  constructor(
    private readonly secrets: vscode.SecretStorage,
    private readonly api: CodleApi
  ) {}

  async getToken(): Promise<string | undefined> {
    return this.secrets.get(TOKEN_KEY);
  }

  async getUser(): Promise<AuthResponse["user"] | undefined> {
    const raw = await this.secrets.get(USER_KEY);
    if (!raw) {
      return undefined;
    }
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
   * Check the saved session against the backend. A rejected or expired token
   * is removed, so the extension never keeps calling the API with it.
   */
  async validateSession(): Promise<AuthResponse["user"] | undefined> {
    const token = await this.getToken();
    if (!token) {
      return undefined;
    }
    try {
      const user = await this.api.me();
      await this.secrets.store(USER_KEY, JSON.stringify(user));
      return user;
    } catch (error) {
      if (error instanceof CodleApiError && error.status === 401) {
        await this.clearSession();
      }
      return undefined;
    }
  }

  /**
   * Sign in with GitHub through the device flow.
   *
   * 1. The backend asks GitHub for a short code.
   * 2. The browser opens github.com/login/device and the user enters the code.
   * 3. The extension polls the backend until GitHub approves the code.
   * 4. The backend returns a Codle session; it is stored in SecretStorage.
   *
   * No localhost callback server is needed, so this works from any editor.
   */
  async login(): Promise<boolean> {
    let device;
    try {
      device = await this.api.deviceStart();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "GitHub sign-in could not start.";
      vscode.window.showErrorMessage(`Codle: ${message}`);
      return false;
    }

    if (!device.device_code || !device.user_code || !device.verification_uri) {
      vscode.window.showErrorMessage("Codle: GitHub did not return a sign-in code.");
      return false;
    }

    const verifyUrl = device.verification_uri.startsWith("http")
      ? device.verification_uri
      : `https://${device.verification_uri}`;

    await vscode.env.openExternal(vscode.Uri.parse(verifyUrl));
    void vscode.env.clipboard.writeText(device.user_code);
    void vscode.window
      .showInformationMessage(
        `Codle: enter GitHub code ${device.user_code} in the browser. The code is copied.`,
        "Copy code again"
      )
      .then((choice) => {
        if (choice === "Copy code again") {
          void vscode.env.clipboard.writeText(device.user_code);
        }
      });

    const expiresAt = Date.now() + (device.expires_in ?? 900) * 1000;
    let interval = Math.max(MIN_POLL_MS, (device.interval ?? 5) * 1000);

    const signedIn = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `Codle: waiting for GitHub approval (code ${device.user_code})`,
        cancellable: true,
      },
      async (progress, cancellation) => {
        progress.report({ message: "Approve the code in your browser" });
        while (!cancellation.isCancellationRequested && Date.now() < expiresAt) {
          const waited = await delay(interval, cancellation);
          if (!waited) {
            return false;
          }

          let result;
          try {
            result = await this.api.devicePoll(device.device_code);
          } catch (error) {
            if (error instanceof CodleApiError && error.status === 429) {
              // The backend asks for slower polling. Wait once more.
              interval = Math.min(interval + 5000, 30000);
              continue;
            }
            const message =
              error instanceof Error ? error.message : "GitHub sign-in failed.";
            vscode.window.showErrorMessage(`Codle: ${message}`);
            return false;
          }

          if (result.access_token && result.user) {
            await this.saveSession({
              access_token: result.access_token,
              token_type: result.token_type ?? "bearer",
              user: result.user,
            });
            return true;
          }
          if (result.status && result.status !== "pending") {
            vscode.window.showErrorMessage(
              `Codle: unexpected sign-in response (${result.status}).`
            );
            return false;
          }
        }
        if (!cancellation.isCancellationRequested) {
          vscode.window.showWarningMessage(
            "Codle: the GitHub code expired. Run \"Codle: Connect GitHub\" again."
          );
        }
        return false;
      }
    );

    if (!signedIn) {
      return false;
    }

    const user = await this.getUser();
    const name = user?.name || user?.email || "your GitHub account";
    vscode.window.showInformationMessage(`Codle: connected as ${name}.`);
    return true;
  }
}
