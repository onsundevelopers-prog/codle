import { useState } from "react";
import { Link } from "react-router-dom";
import { BrandMark } from "@/components/Brand";
import { API_URL } from "@/lib/api";

export function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  async function startGithub() {
    setStarting(true);
    setError(null);
    try {
      const response = await fetch(`${API_URL}/github/start`);
      if (!response.ok) {
        throw new Error(`GitHub sign-in could not start (${response.status}).`);
      }
      const body = (await response.json()) as { authorize_url?: string };
      if (!body.authorize_url) {
        throw new Error("The backend did not return a GitHub authorize URL.");
      }
      window.location.assign(body.authorize_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "GitHub sign-in could not start.");
      setStarting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-black px-6 text-neutral-100">
      <div className="pointer-events-none fixed inset-0 binary-field" aria-hidden />
      <main className="relative w-full max-w-md rounded-xl border border-white/[0.12] bg-[#050505] p-8">
        <Link to="/" className="inline-flex" aria-label="Codle home">
          <BrandMark />
        </Link>
        <h1 className="mt-8 text-2xl font-medium tracking-tight text-white">Sign in to Codle</h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-400">
          Use GitHub to authorize Codle. Codle stores the GitHub grant on the backend and gives
          this browser a Codle session. It never puts a GitHub token in the browser.
        </p>
        <button
          type="button"
          onClick={startGithub}
          disabled={starting}
          className="mt-7 inline-flex h-11 w-full items-center justify-center rounded-md bg-white px-5 text-sm font-medium text-black transition-colors hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {starting ? "Opening GitHub…" : "Continue with GitHub"}
        </button>
        {error && (
          <p role="alert" className="mt-4 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </p>
        )}
        <p className="mt-6 border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-neutral-500">
          This flow needs a GitHub OAuth app whose callback URL matches this backend. If the
          callback is not configured, GitHub will reject the authorization.
        </p>
      </main>
    </div>
  );
}
