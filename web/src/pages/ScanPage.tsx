import { BrandMark, GitHubGlyph } from "@/components/Brand";
import { Link } from "react-router-dom";

const GITHUB_CONTINUE =
  "https://github.com/login/oauth/authorize?client_id=PLACEHOLDER";

export function ScanPage() {
  return (
    <div className="relative min-h-screen bg-black text-neutral-100">
      <div className="pointer-events-none fixed inset-0 binary-field" aria-hidden />
      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
          <Link to="/">
            <BrandMark />
          </Link>
          <a
            href={GITHUB_CONTINUE}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-white px-3.5 text-sm font-medium text-black hover:bg-neutral-200"
          >
            <GitHubGlyph />
            Continue with GitHub
          </a>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 py-16">
          <div className="w-full max-w-lg rounded-xl border border-white/[0.12] bg-[#050505] p-8">
            <span className="inline-block rounded border border-amber-500/30 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-500">
              Coming soon
            </span>
            <h1 className="mt-4 text-2xl font-medium tracking-tight text-white">
              Free paste-to-scan
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-neutral-400">
              Drop in a snippet and Codle underlines issues in the browser. Not live yet — sign in
              to get notified.
            </p>
            <textarea
              disabled
              placeholder="// Paste code here when scan launches…"
              aria-label="Code paste area (disabled)"
              className="mt-5 min-h-40 w-full resize-y rounded-md border border-white/[0.1] bg-black p-3 font-mono text-xs text-neutral-500 outline-none"
            />
            <button
              type="button"
              disabled
              className="mt-3 flex h-10 w-full cursor-not-allowed items-center justify-center rounded-md bg-white/40 text-sm font-medium text-black opacity-50"
            >
              Analyze (coming soon)
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
