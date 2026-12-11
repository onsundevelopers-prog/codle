import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { saveToken } from "@/lib/api";

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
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
    saveToken(token);
    navigate("/dashboard", { replace: true });
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-black px-6 text-neutral-100">
      <main className="w-full max-w-md rounded-xl border border-white/[0.12] bg-[#050505] p-8">
        <h1 className="text-xl font-medium text-white">Completing sign-in</h1>
        {error ? (
          <>
            <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>
            <Link to="/login" className="mt-5 inline-flex text-sm text-white underline">
              Return to sign-in
            </Link>
          </>
        ) : (
          <p className="mt-3 text-sm text-neutral-400">Opening your workspace…</p>
        )}
      </main>
    </div>
  );
}
