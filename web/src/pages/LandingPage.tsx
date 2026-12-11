import { BrandMark } from "@/components/Brand";
import { CallToAction } from "@/components/ui/call-to-action";
import { ArrowRight } from "lucide-react";
import { readToken } from "@/lib/api";

const capabilities = [
  {
    title: "Local project scans",
    body: "Choose a folder in the desktop build. Codle reads supported source files and sends them to the backend you configure for deterministic rule analysis.",
  },
  {
    title: "Precise repair previews",
    body: "See the exact line-level diff before anything changes. A patch is applied only after syntax verification, with a backup kept for recovery.",
  },
  {
    title: "Safe refusal",
    body: "Fragment fixes, missing imports and note-only suggestions are refused rather than written. Codle never reports a repair as successful before verification.",
  },
  {
    title: "VS Code extension inspection",
    body: "Reads manifests from the standard VS Code, Insiders, Server, Cursor, Windsurf and VSCodium extension folders. It does not uninstall or change extensions.",
  },
  {
    title: "AI with your own key",
    body: "AI explanations are optional and use a key you supply (Gemini or OpenAI) or a local model. Deterministic analysis works without AI, and there is no shared Codle AI key.",
  },
  {
    title: "Real CLI package",
    body: "The codle-cli source package builds and installs from a local tarball. It is not published to npm in this build.",
  },
];

const statusRows = [
  {
    area: "Shared analysis and repair core",
    state: "Built and tested",
    tone: "works",
    detail: "Regression test: five unsafe sample patches refused; one safe patch applied and verified.",
  },
  {
    area: "CLI",
    state: "Source package",
    tone: "partial",
    detail: "Builds to a single bundle and installs cleanly from npm pack. Not published to npm.",
  },
  {
    area: "Desktop application",
    state: "Development build",
    tone: "partial",
    detail: "Electron main process, preload and React renderer build. No signed installer is available yet.",
  },
  {
    area: "GitHub OAuth and repository inspection",
    state: "Partial",
    tone: "partial",
    detail: "OAuth start, callback redirect, encrypted connections, repository listing and real public scans exist. The dashboard has a repository picker. A full user callback and private repositories are not verified.",
  },
  {
    area: "Accounts and database",
    state: "Local partial",
    tone: "partial",
    detail: "SQLite stores real users, scans, findings and SQL schemas with owner isolation. Sign-in and dashboard routes exist. No correct hosted Supabase project is available.",
  },
  {
    area: "VS Code extension",
    state: "Compiled",
    tone: "partial",
    detail: "Problems-panel diagnostics, Quick Fix actions, hover repairs and workspace scan compile. No VS Code extension-host run was possible here.",
  },
];

function toneClass(tone: string): string {
  if (tone === "works") return "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-300";
  if (tone === "partial") return "border-amber-500/30 bg-amber-500/[0.06] text-amber-300";
  return "border-red-500/30 bg-red-500/[0.06] text-red-300";
}

export function LandingPage() {
  const signedIn = Boolean(readToken());
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-black text-neutral-100">
      <div className="pointer-events-none fixed inset-0 binary-field" aria-hidden />
      <div className="relative z-10">
        <header className="sticky top-0 z-20 border-b border-white/[0.04] bg-black/70 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-6">
            <a href="/" aria-label="Codle home">
              <BrandMark />
            </a>
            <nav className="hidden items-center gap-8 text-sm text-neutral-400 md:flex">
              <a href="#product" className="transition-colors hover:text-white">
                Product
              </a>
              <a href="#status" className="transition-colors hover:text-white">
                Build status
              </a>
              <a href="#limits" className="transition-colors hover:text-white">
                Limits
              </a>
            </nav>
            <span className="rounded-full border border-white/[0.12] px-3 py-1 text-xs text-neutral-400">
              Development build
            </span>
          </div>
        </header>

        <section className="mx-auto max-w-4xl px-6 pb-8 pt-20 text-center sm:pt-28">
          <p className="mb-5 text-sm font-medium tracking-wide text-neutral-500">
            Local-first code review
          </p>
          <h1 className="text-balance text-4xl font-medium tracking-tighter text-white sm:text-5xl md:text-6xl md:leading-[1.05]">
            Review the code
            <br className="hidden sm:block" /> AI wrote.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-balance text-base leading-relaxed text-neutral-400 sm:text-lg">
            Codle scans a project you choose, shows evidence-backed findings and prepares precise
            repairs for your review. Nothing is changed without your confirmation.
          </p>
          <div className="mx-auto mt-10 flex max-w-md flex-col gap-3 sm:flex-row sm:justify-center">
            <a
              href={signedIn ? "/dashboard" : "/login"}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-white px-6 text-sm font-medium text-black transition-all hover:bg-neutral-200 active:scale-[0.98]"
            >
              {signedIn ? "Open dashboard" : "Sign in with GitHub"}
              <ArrowRight className="size-4" />
            </a>
            <a
              href="#status"
              className="inline-flex h-11 items-center justify-center rounded-md border border-white/[0.12] px-6 text-sm font-medium text-white transition-all hover:bg-white/[0.05] active:scale-[0.98]"
            >
              See what works
            </a>
          </div>
          <p className="mt-4 text-xs text-neutral-600">
            Sign-in and the dashboard exist. Payment and installer download are not active.
          </p>
        </section>

        <section id="product" className="mx-auto max-w-5xl px-6 pb-20 pt-8">
          <div className="overflow-hidden rounded-xl border border-white/[0.12] bg-[#0a0a0c] shadow-2xl shadow-black/50">
            <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#141416] px-4 py-2.5">
              <span className="text-xs font-medium text-neutral-300">Codle desktop</span>
              <span className="text-[11px] text-neutral-500">UI preview · sample findings</span>
            </div>
            <img
              src="/codle-desktop.png"
              alt="Codle desktop findings view with sample data"
              className="block h-auto w-full"
            />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-neutral-500">
            This is a real screenshot of the desktop development renderer, populated with a sample
            project. It is not a live account or a hosted scan.
          </p>
        </section>

        <section className="mx-auto max-w-5xl px-6 py-20">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-neutral-500">
            What is real
          </p>
          <h2 className="max-w-2xl text-balance text-3xl font-medium tracking-tight text-white sm:text-4xl">
            A small product with clear edges.
          </h2>
          <p className="mt-4 max-w-2xl text-neutral-400">
            Codle is in development. These are the capabilities that exist in the repository now,
            stated without a marketing filter.
          </p>
          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {capabilities.map((capability) => (
              <article key={capability.title} className="border-t border-white/[0.08] pt-5">
                <h3 className="mb-2 text-base font-medium text-white">{capability.title}</h3>
                <p className="text-sm leading-relaxed text-neutral-400">{capability.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="status" className="mx-auto max-w-5xl px-6 py-20">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-neutral-500">
            Build status
          </p>
          <h2 className="max-w-2xl text-balance text-3xl font-medium tracking-tight text-white sm:text-4xl">
            What works, what is partial, what is blocked.
          </h2>
          <div className="mt-10 overflow-hidden rounded-xl border border-white/[0.1]">
            {statusRows.map((row) => (
              <div
                key={row.area}
                className="grid gap-3 border-b border-white/[0.07] bg-[#050505] p-5 last:border-b-0 sm:grid-cols-[1fr_auto]"
              >
                <div>
                  <h3 className="text-sm font-medium text-white">{row.area}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-neutral-400">{row.detail}</p>
                </div>
                <span
                  className={`h-fit rounded-full border px-2.5 py-1 text-[11px] font-medium ${toneClass(row.tone)}`}
                >
                  {row.state}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-6 py-20">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-neutral-500">
            How it works
          </p>
          <h2 className="max-w-2xl text-balance text-3xl font-medium tracking-tight text-white sm:text-4xl">
            Choose. Scan. Review.
          </h2>
          <div className="mt-12 grid gap-10 sm:grid-cols-3">
            {[
              {
                n: "01",
                title: "Choose a local folder",
                body: "The desktop build reads only the folder you select. It does not scan your home directory or install anything at startup.",
              },
              {
                n: "02",
                title: "Run deterministic rules",
                body: "Supported files go to the analysis backend you configure. Results include the file, line and rule behind every finding.",
              },
              {
                n: "03",
                title: "Review the exact patch",
                body: "A repair is previewed as a diff. Unsafe patches are refused. Applying one creates a backup and verifies the result.",
              },
            ].map((step) => (
              <article key={step.n}>
                <p className="mb-3 font-mono text-sm text-neutral-600">{step.n}</p>
                <h3 className="mb-2 text-base font-medium text-white">{step.title}</h3>
                <p className="text-sm leading-relaxed text-neutral-400">{step.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-6 py-20">
          <div className="grid gap-10 sm:grid-cols-2">
            <div>
              <p className="mb-3 text-xs font-medium uppercase tracking-wider text-neutral-500">
                Bring your own key
              </p>
              <h2 className="text-balance text-3xl font-medium tracking-tight text-white">
                AI is optional.
              </h2>
              <p className="mt-4 text-neutral-400">
                AI explanations use a key you supply (Gemini or OpenAI) or a local model you run.
                The key is encrypted on the backend with the server secret; no Codle-funded AI
                key is used for customers. Deterministic analysis works without any AI key.
              </p>
            </div>
            <div id="limits">
              <p className="mb-3 text-xs font-medium uppercase tracking-wider text-neutral-500">
                Limits
              </p>
              <h2 className="text-balance text-3xl font-medium tracking-tight text-white">
                Not production-ready.
              </h2>
              <p className="mt-4 text-neutral-400">
                Hosted Supabase persistence, a completed GitHub consent callback, live database
                inspection and a signed installer are not active. The local SQLite, GitHub scan
                API, dashboard and SQL schema scanner are real. The audit verdict remains not
                ready until the hosted and editor flows are verified.
              </p>
            </div>
          </div>
          <div className="mt-10 rounded-lg border border-white/[0.1] border-l-2 border-l-amber-500/60 bg-white/[0.02] p-5 text-sm leading-relaxed text-neutral-400">
            Codle does not claim to scan every file, every extension or every repository. The
            desktop scans the folder you choose, and extension inspection reads local manifests.
            GitHub repository results require an authorized account. The dashboard has a
            repository picker, but a complete consent callback and private-repository access were
            not verified in this build.
          </div>
        </section>

        <CallToAction />

        <footer className="border-t border-white/[0.06] py-8">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 text-sm text-neutral-500">
            <BrandMark />
            <nav className="flex gap-5">
              <a href="#status" className="hover:text-neutral-300">
                Build status
              </a>
              <a href="#limits" className="hover:text-neutral-300">
                Limits
              </a>
              <a href="/scan" className="hover:text-neutral-300">
                Web scan
              </a>
            </nav>
            <span>© {new Date().getFullYear()} Codle · Development build</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
