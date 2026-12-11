import { BrandMark } from "@/components/Brand";
import { Link } from "react-router-dom";
import { readToken } from "@/lib/api";

export function ScanPage() {
  const signedIn = Boolean(readToken());
  return (
    <div className="relative min-h-screen bg-black text-neutral-100">
      <div className="pointer-events-none fixed inset-0 binary-field" aria-hidden />
      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
          <Link to="/" aria-label="Codle home">
            <BrandMark />
          </Link>
          <span className="rounded-full border border-white/[0.12] px-3 py-1 text-xs text-neutral-400">
            Development build
          </span>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 py-16">
          <div className="w-full max-w-xl rounded-xl border border-white/[0.12] bg-[#050505] p-8">
            <span className="inline-block rounded border border-emerald-500/30 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-emerald-400">
              Live data only
            </span>
            <h1 className="mt-4 text-2xl font-medium tracking-tight text-white">
              Sign in to scan real repositories.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-neutral-400">
              The backend stores users, repository scans, findings and SQL schema scans. The
              dashboard uses live API data only. Sign in with GitHub, select an authorized
              repository and run a scan.
            </p>
            <div className="mt-6 space-y-3 border-t border-white/[0.08] pt-5 text-sm leading-relaxed text-neutral-400">
              <p>
                <span className="text-neutral-200">The dashboard shows:</span> authorized
                repositories, scan coverage, file and line findings, table search and SQL schema
                history.
              </p>
              <p>
                <span className="text-neutral-200">Still limited:</span> billing and team
                features. Codle will not pretend those exist.
              </p>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              {signedIn ? (
                <Link
                  to="/dashboard"
                  className="inline-flex h-10 items-center justify-center rounded-md bg-white px-5 text-sm font-medium text-black transition-colors hover:bg-neutral-200"
                >
                  Open dashboard
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="inline-flex h-10 items-center justify-center rounded-md bg-white px-5 text-sm font-medium text-black transition-colors hover:bg-neutral-200"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
