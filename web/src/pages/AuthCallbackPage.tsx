import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { isTokenExpired, saveToken } from "@/lib/api";

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    try {
      // GitHub sends back ?error=... when it refuses the authorization.
      const search = new URLSearchParams(window.location.search);
      const githubError = search.get("error_description") ?? search.get("error");
      if (githubError) {
        setError(`GitHub sign-in failed: ${githubError}`);
        return;
      }

      const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const token = params.get("access_token");
      if (!token) {
        setError("The sign-in callback did not include a Codle session.");
        return;
      }
      if (isTokenExpired(token)) {
        setError("The Codle session in this link has expired. Sign in again.");
        return;
      }

      saveToken(token);
      // Do not leave the session token in the address bar or in history.
      window.history.replaceState(null, "", window.location.pathname);
      if (!cancelled) navigate("/dashboard", { replace: true });
    } catch {
      if (!cancelled) {
        setError("This sign-in link could not be read. Sign in again.");
      }
    }

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-black px-6 text-neutral-100">
      <main className="w-full max-w-md rounded-xl border border-white/[0.12] bg-[#050505] p-8">
        <h1 className="text-xl font-medium text-white">
          {error ? "Sign-in did not finish" : "Completing sign-in"}
        </h1>
        {error ? (
          <>
            <p role="alert" className="mt-3 text-sm text-red-300">
              {error}
            </p>
            <Link
              to="/login"
              className="mt-5 inline-flex text-sm text-white underline underline-offset-4"
            >
              Return to sign-in
            </Link>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm text-neutral-400">Opening your workspace…</p>
            <p className="mt-2 text-xs text-neutral-600" role="status">
              This takes a moment. Do not close the page.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
