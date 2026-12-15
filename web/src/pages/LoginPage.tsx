import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandMark } from "@/components/Brand";
import { AppShell, GlassButton, GlassCard, MacMenuBar, MacWindow } from "@/components/ui/glass";
import { ShinyButton } from "@/components/ui/shiny-button";
import { API_URL, readToken, saveToken } from "@/lib/api";

type Device = {
  device_code: string;
  user_code: string;
  verification_uri: string;
  interval?: number;
  expires_in?: number;
};

export function LoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [device, setDevice] = useState<Device | null>(null);
  const stopped = useRef(false);

  // A live session should not see the sign-in screen again.
  useEffect(() => {
    if (readToken()) navigate("/dashboard", { replace: true });
  }, [navigate]);

  // A broken deployment must explain itself. The public status endpoint says
  // what is missing, with booleans only and no secrets.
  const [setup, setSetup] = useState<{ ready: boolean; issues: string[] } | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    (async () => {
      try {
        const response = await fetch(`${API_URL}/status`, { signal: controller.signal });
        if (!alive) return;
        if (!response.ok) {
          setStatusFailed(true);
          return;
        }
        const body = (await response.json()) as {
          sign_in_ready?: boolean;
          issues?: string[];
        };
        if (!alive) return;
        setSetup({ ready: Boolean(body.sign_in_ready), issues: body.issues ?? [] });
      } catch {
        if (alive) setStatusFailed(true);
      } finally {
        window.clearTimeout(timeout);
      }
    })();
    return () => {
      alive = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  async function startRedirect() {
    const origin = encodeURIComponent(window.location.origin);
    const response = await fetch(`${API_URL}/github/start?origin=${origin}`);
    if (!response.ok) {
      throw new Error(`GitHub sign-in could not start (${response.status}).`);
    }
    const body = (await response.json()) as { authorize_url?: string };
    if (!body.authorize_url) {
      throw new Error("The backend did not return a GitHub authorize URL.");
    }
    // GitHub returns the browser to redirect_uri. If that host is this
    // machine but the page is served from somewhere else, the user would
    // land on a dead page. Stop here and show the URL to register instead.
    const redirectUri = new URL(body.authorize_url).searchParams.get("redirect_uri") ?? "";
    const loopback = new Set(["127.0.0.1", "localhost", "[::1]"]);
    const callbackHost = redirectUri ? new URL(redirectUri).hostname : "";
    const pageHost = window.location.hostname;
    if (callbackHost && loopback.has(callbackHost) && !loopback.has(pageHost)) {
      throw new Error(
        `GitHub will return to ${redirectUri}, which this browser cannot open. ` +
          `Add ${window.location.origin}/api/v1/github/callback as the GitHub OAuth app callback URL.`
      );
    }
    window.location.assign(body.authorize_url);
  }

  async function startGithub() {
    setStarting(true);
    setError(null);
    try {
      // The code flow keeps this page open. GitHub never navigates back to
      // the private preview, so the preview gate cannot answer with a 403.
      const response = await fetch(`${API_URL}/github/device/start`);
      if (response.ok) {
        const body = (await response.json()) as Device;
        if (!body.device_code || !body.user_code || !body.verification_uri) {
          throw new Error("GitHub did not return a sign-in code.");
        }
        setDevice(body);
        setStarting(false);
        return;
      }
      // Device flow is off for this GitHub app. Use the redirect flow.
      await startRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : "GitHub sign-in could not start.");
      setStarting(false);
    }
  }

  useEffect(() => {
    if (!device) return;
    stopped.current = false;
    let timer: number | undefined;
    const interval = Math.max(5, device.interval ?? 5) * 1000;
    const deviceCode = device.device_code;
    const expiresAt = Date.now() + (device.expires_in ?? 900) * 1000;

    function stopWith(message: string) {
      setError(message);
      setDevice(null);
    }

    async function poll() {
      if (stopped.current) return;
      if (Date.now() > expiresAt) {
        stopWith("The GitHub code expired. Start again to get a new code.");
        return;
      }
      let response: Response;
      try {
        response = await fetch(
          `${API_URL}/github/device/poll?device_code=${encodeURIComponent(deviceCode)}`
        );
      } catch {
        // A real network error is not a denial. Try again on the next tick.
        if (!stopped.current) timer = window.setTimeout(poll, interval);
        return;
      }
      if (stopped.current) return;
      // A crashed function or a proxy error page is not JSON. Read it safely so
      // the user sees a failure instead of an endless wait.
      let body: { access_token?: string; detail?: string; status?: string } = {};
      try {
        body = (await response.json()) as typeof body;
      } catch {
        body = {};
      }
      if (stopped.current) return;
      if (body.access_token) {
        saveToken(body.access_token);
        navigate("/dashboard", { replace: true });
        return;
      }
      if (!response.ok) {
        stopWith(
          body.detail ??
            `The server could not finish sign-in (HTTP ${response.status}). Check /health on the API.`
        );
        return;
      }
      if (!body.status) {
        stopWith(
          `The server sent an unexpected reply (HTTP ${response.status}). Check /health on the API.`
        );
        return;
      }
      if (!stopped.current) timer = window.setTimeout(poll, interval);
    }

    timer = window.setTimeout(poll, interval);
    return () => {
      stopped.current = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [device, navigate]);

  const verifyUrl =
    device && (device.verification_uri.startsWith("http")
      ? device.verification_uri
      : `https://${device.verification_uri}`);

  return (
    <AppShell className="mac-desktop min-h-screen text-neutral-100">
      <MacMenuBar
        homeHref="/"
        items={[
          { label: "Product", href: "/" },
          { label: "A real finding", href: "/#finding" },
          { label: "Plans", href: "/#plans" },
        ]}
        right={
          <span className="hidden sm:block">
            <span className="mac-menubar-status">
              <i className="is-idle" />
              Not signed in
            </span>
          </span>
        }
      />

      <main className="mac-lock-stage">
        <MacWindow
          className="mac-auth-window"
          aria-label="Sign in to Codle"
          title={
            <>
              <strong>Codle</strong>
              <span className="mac-title-sep">/</span>
              <span className="mac-title-page">Sign in</span>
            </>
          }
          toolbar={<span className="mac-toolbar-chip is-optional">GitHub sign-in</span>}
        >
          <div className="p-7 sm:p-9">
            <div className="flex items-center justify-between gap-3">
              <Link to="/" className="inline-flex" aria-label="Codle home">
                <BrandMark size={24} />
              </Link>
              <span className="mac-toolbar-chip">Development build</span>
            </div>

            <h1 className="mt-7 text-[26px] font-medium tracking-tight text-white">
              Sign in to Codle
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-neutral-400">
              Use GitHub to authorize Codle. Codle stores the GitHub grant on the backend and gives
              this browser a Codle session. It never puts a GitHub token in the browser.
            </p>

            {statusFailed && (
              <p
                role="alert"
                className="glass-alert mt-6 border-amber-400/30 bg-amber-400/[0.08] p-3 text-sm text-amber-100"
              >
                The Codle API did not answer. Open <code>/api/v1/status</code> on the server to see
                what is missing.
              </p>
            )}

            {setup && !setup.ready && (
              <div className="glass-alert mt-6 border-amber-400/30 bg-amber-400/[0.08] p-4 text-sm text-amber-100">
                <p className="font-medium">This deployment is not ready for sign-in.</p>
                {setup.issues.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-200">
                    {setup.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-amber-200/80">
                  Fix these on the server, then reload this page.
                </p>
              </div>
            )}

            {device && verifyUrl ? (
              <GlassCard variant="secondary" className="mt-7 p-4">
                <p className="text-sm text-neutral-300">Open GitHub and enter this code:</p>
                <p className="mt-2 select-all font-mono text-2xl tracking-[0.2em] text-white">
                  {device.user_code}
                </p>
                <a
                  href={verifyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex text-sm text-white underline underline-offset-4"
                >
                  Open GitHub device page
                </a>
                <p className="mt-3 text-xs leading-relaxed text-white/55">
                  This page waits for the approval. It updates by itself, so do not close it.
                  {device.expires_in
                    ? ` The code expires in about ${Math.max(1, Math.round(device.expires_in / 60))} minutes.`
                    : ""}
                </p>
                <GlassButton
                  variant="ghost"
                  size="sm"
                  className="mt-4"
                  onClick={() => setDevice(null)}
                >
                  Cancel
                </GlassButton>
              </GlassCard>
            ) : (
              <ShinyButton
                size="lg"
                className="mt-7 w-full"
                onClick={startGithub}
                disabled={starting || (setup !== null && !setup.ready)}
              >
                {setup && !setup.ready
                  ? "Sign-in unavailable"
                  : starting
                    ? "Opening GitHub…"
                    : "Continue with GitHub"}
              </ShinyButton>
            )}

            {error && (
              <p
                role="alert"
                className="glass-alert glass-alert--error mt-4 p-3 text-sm text-red-200"
              >
                {error}
              </p>
            )}
            <p className="mt-6 border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-white/50">
              Approval happens on GitHub. Codle never sees your GitHub password and never stores the
              GitHub token in this browser.
            </p>
          </div>
        </MacWindow>
      </main>
    </AppShell>
  );
}
