import { BrandMark, GitHubGlyph } from "@/components/Brand";
import { CallToAction } from "@/components/ui/call-to-action";
import { cn } from "@/lib/utils";
import { ArrowRight } from "lucide-react";

const GITHUB_CONTINUE =
  "https://github.com/login/oauth/authorize?client_id=PLACEHOLDER";

function ProductMock() {
  return (
    <div className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6" aria-hidden>
      <div className="pointer-events-none absolute inset-x-8 bottom-10 top-16 rounded-sm bg-[#1d4ed8]/75 blur-[1px] sm:inset-x-16" />
      <div className="relative overflow-hidden rounded-xl border border-white/[0.12] bg-[#0a0a0c] shadow-2xl shadow-black/50">
        <div className="flex items-center gap-2 border-b border-white/[0.06] bg-[#141416] px-3 py-2.5">
          <span className="size-2.5 rounded-full bg-[#ff5f57]" />
          <span className="size-2.5 rounded-full bg-[#febc2e]" />
          <span className="size-2.5 rounded-full bg-[#28c840]" />
          <div className="ml-3 hidden gap-1 sm:flex">
            <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[11px] text-neutral-300">
              auth.js
            </span>
            <span className="px-2 py-0.5 text-[11px] text-neutral-600">Dashboard.tsx</span>
          </div>
          <span className="ml-auto text-[10px] uppercase tracking-wider text-neutral-600">
            Codle
          </span>
        </div>

        <div className="grid min-h-[340px] grid-cols-1 lg:grid-cols-[200px_minmax(0,1.2fr)_200px]">
          <aside className="hidden border-r border-white/[0.05] bg-[#0c0c0e] p-3 text-xs lg:block">
            <p className="mb-2 text-[10px] uppercase tracking-wider text-neutral-600">
              In progress
            </p>
            <div className="mb-1 flex gap-2 rounded-md bg-white/[0.04] p-2 text-neutral-300">
              <span className="mt-0.5 size-3 shrink-0 animate-spin-slow rounded-full border border-neutral-600 border-t-sky-300" />
              <div>
                <p className="font-medium text-neutral-200">Scan auth.js</p>
                <p className="text-[11px] text-neutral-500">3 findings</p>
              </div>
            </div>
            <p className="mb-2 mt-4 text-[10px] uppercase tracking-wider text-neutral-600">
              Ready for review
            </p>
            <div className="flex gap-2 p-2 text-neutral-500">
              <span className="mt-0.5 size-3 shrink-0 rounded-full border border-[#52c41a]" />
              <div>
                <p className="font-medium text-neutral-300">SQL injection pass</p>
                <p className="text-[11px]">
                  <span className="text-emerald-400">+12</span>{" "}
                  <span className="text-red-400">−4</span>
                </p>
              </div>
            </div>
          </aside>

          <div className="min-w-0 border-r border-white/[0.05] text-left">
            <div className="flex justify-between border-b border-white/[0.04] bg-[#101012] px-3 py-1.5 text-[11px] text-neutral-500">
              <span>auth.js</span>
              <span>JavaScript</span>
            </div>
            <div className="space-y-0 overflow-hidden px-3 py-3 font-mono text-[11px] leading-relaxed text-neutral-300 sm:text-xs">
              <div>
                <span className="mr-3 inline-block w-4 text-right text-neutral-600">4</span>
                <span className="text-violet-300">function</span>{" "}
                <span className="text-cyan-300">checkAuth</span>(user) {"{"}
              </div>
              <div>
                <span className="mr-3 inline-block w-4 text-right text-neutral-600">5</span>
                {"  "}
                <span className="border-b-2 border-[#ff4d4f]">
                  <span className="text-violet-300">if</span> (!user.isAuthenticated) {"{"}
                </span>
              </div>

              <div className="my-2 ml-6 max-w-sm rounded-md border border-white/[0.08] border-l-2 border-l-[#ff4d4f] bg-[#18181b] p-3 font-sans">
                <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-white">
                  <span className="rounded border border-red-500/30 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[#ff4d4f]">
                    Critical
                  </span>
                  Inverted authentication
                </div>
                <p className="mb-2 text-[11px] leading-relaxed text-neutral-400">
                  Unauthenticated users get access. Flip the condition so only signed-in users
                  pass.
                </p>
                <div className="mb-2 overflow-hidden rounded font-mono text-[10px]">
                  <div className="bg-red-500/10 px-2 py-0.5 text-red-300">
                    − if (!user.isAuthenticated)
                  </div>
                  <div className="bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                    + if (user.isAuthenticated)
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-white px-2.5 py-1 text-[11px] font-medium text-black">
                    Accept
                  </span>
                  <span className="rounded-md border border-white/[0.12] px-2.5 py-1 text-[11px] text-neutral-300">
                    Decline
                  </span>
                </div>
              </div>

              <div>
                <span className="mr-3 inline-block w-4 text-right text-neutral-600">11</span>
                <span className="border-b-2 border-[#fa8c16]">localStorage.setItem(</span>
                <span className="text-emerald-300">&quot;token&quot;</span>, apiKey);
              </div>
              <div>
                <span className="mr-3 inline-block w-4 text-right text-neutral-600">12</span>
                hero.style.background ={" "}
                <span className="ul-vibe text-emerald-300">
                  &quot;linear-gradient(#8b5cf6…)&quot;
                </span>
                ;
              </div>
            </div>
          </div>

          <aside className="hidden bg-[#0b0b0d] p-3 text-xs lg:block">
            <div className="mb-3 flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-500">
              <span>Findings</span>
              <span className="rounded border border-white/[0.1] px-1.5 py-0.5 text-[10px] normal-case tracking-normal text-neutral-300">
                New scan
              </span>
            </div>
            {[
              { title: "Auth gate", meta: "Inverted · critical", active: true },
              { title: "Client secret", meta: "localStorage · +2 −1", active: false },
              { title: "Vibe gradient", meta: "Purple hero · 4m ago", active: false },
            ].map((item) => (
              <div
                key={item.title}
                className={cn(
                  "mb-1 rounded-md p-2",
                  item.active ? "bg-white/[0.04]" : "text-neutral-500"
                )}
              >
                <p className="font-medium text-neutral-200">{item.title}</p>
                <p className="text-[11px] text-neutral-500">{item.meta}</p>
              </div>
            ))}
          </aside>
        </div>
      </div>

      <div className="absolute bottom-4 right-6 z-10 hidden w-64 overflow-hidden rounded-lg border border-white/[0.12] bg-[#0e0e10] shadow-xl sm:block">
        <div className="flex justify-between border-b border-white/[0.06] bg-[#161618] px-3 py-1.5 text-[11px] text-neutral-400">
          <span>Codle CLI</span>
          <span className="text-neutral-600">scan</span>
        </div>
        <pre className="m-0 px-3 py-2 font-mono text-[10px] leading-relaxed text-neutral-400">
          {`auth.js
  ✖ L5  critical  inverted auth
  ✖ L11 warning   token storage
`}
          <span className="text-emerald-400">+3 fixes ready</span>
        </pre>
      </div>
    </div>
  );
}

export function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-black text-neutral-100">
      <div className="pointer-events-none fixed inset-0 binary-field" aria-hidden />
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_70%_45%_at_50%_0%,rgba(29,78,216,0.12),transparent_60%)]" aria-hidden />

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
              <a href="#how" className="transition-colors hover:text-white">
                How it works
              </a>
              <a href="#pricing" className="transition-colors hover:text-white">
                Pricing
              </a>
            </nav>
            <div className="flex items-center gap-3">
              <a
                href={GITHUB_CONTINUE}
                className="hidden text-sm text-neutral-400 transition-colors hover:text-white sm:inline"
              >
                Sign in
              </a>
              <a
                href={GITHUB_CONTINUE}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-white px-3.5 text-sm font-medium text-black transition-colors hover:bg-neutral-200"
              >
                <GitHubGlyph />
                Continue with GitHub
              </a>
            </div>
          </div>
        </header>

        <section className="mx-auto max-w-4xl px-6 pb-4 pt-20 text-center sm:pt-28">
          <p className="mb-5 text-sm font-medium tracking-wide text-neutral-500">Codle</p>
          <h1 className="text-balance text-4xl font-medium tracking-tighter text-white sm:text-5xl md:text-6xl md:leading-[1.05]">
            The Grammarly for
            <br className="hidden sm:block" /> software engineering.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-balance text-base leading-relaxed text-neutral-400 sm:text-lg">
            Catch vibe-coded bugs before they ship — security, logic, and UI quality in plain
            English.
          </p>

          <div className="mx-auto mt-10 flex max-w-md flex-col gap-3 sm:flex-row sm:justify-center">
            <a
              href={GITHUB_CONTINUE}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-white px-6 text-sm font-medium text-black transition-all hover:bg-neutral-200 active:scale-[0.98]"
            >
              <GitHubGlyph />
              Continue with GitHub
              <ArrowRight className="size-4" />
            </a>
            <a
              href="/scan"
              className="inline-flex h-11 items-center justify-center rounded-md border border-white/[0.12] px-6 text-sm font-medium text-white transition-all hover:bg-white/[0.05] active:scale-[0.98]"
            >
              Try a free scan
            </a>
          </div>
          <p className="mt-4 text-xs text-neutral-600">
            GitHub App &amp; VS Code extension coming soon · Sign in for early access
          </p>
        </section>

        <ProductMock />

        <section id="product" className="mx-auto max-w-5xl px-6 py-24">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-neutral-500">
            The problem
          </p>
          <h2 className="max-w-xl text-balance text-3xl font-medium tracking-tight text-white sm:text-4xl">
            AI wrote it. Nobody reviewed it.
          </h2>
          <p className="mt-4 max-w-lg text-neutral-400">
            Fast tools ship fast mistakes. Codle underlines the ones that hurt.
          </p>
          <div className="mt-12 grid gap-10 sm:grid-cols-3">
            {[
              {
                tag: "Critical",
                tagClass: "text-[#ff4d4f]",
                title: "Auth flipped backwards",
                body: "Generated checks sometimes let unauthenticated users in.",
              },
              {
                tag: "Warning",
                tagClass: "text-[#fa8c16]",
                title: "Secrets in localStorage",
                body: "Tokens in the browser are readable by any script on the page.",
              },
              {
                tag: "Vibe",
                tagClass: "text-neutral-300",
                title: "Purple gradient UI",
                body: "The look of unedited AI design. Rainbow underline means vibe-coded.",
              },
            ].map((item) => (
              <article key={item.title}>
                <p className={cn("mb-2 text-xs font-medium uppercase tracking-wide", item.tagClass)}>
                  {item.tag}
                </p>
                <h3 className="mb-2 text-base font-medium text-white">{item.title}</h3>
                <p className="text-sm leading-relaxed text-neutral-400">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how" className="mx-auto max-w-5xl px-6 py-24">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-neutral-500">
            How it works
          </p>
          <h2 className="max-w-xl text-balance text-3xl font-medium tracking-tight text-white sm:text-4xl">
            Three steps. Then it watches for you.
          </h2>
          <div className="mt-12 grid gap-10 sm:grid-cols-3">
            {[
              {
                n: "01",
                title: "Continue with GitHub",
                body: "Sign in once. We connect your account when the GitHub App ships.",
              },
              {
                n: "02",
                title: "Open a PR or edit code",
                body: "Rules run instantly. Pro unlocks deep AI analysis.",
              },
              {
                n: "03",
                title: "Accept the fix",
                body: "One click replaces the bad line. Explanations stay readable.",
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

        <section id="pricing" className="mx-auto max-w-5xl px-6 py-24">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-neutral-500">
            Pricing
          </p>
          <h2 className="max-w-xl text-balance text-3xl font-medium tracking-tight text-white sm:text-4xl">
            Start free. Go deep when you need AI.
          </h2>
          <div className="mt-10 grid max-w-xl overflow-hidden rounded-xl border border-white/[0.12] sm:grid-cols-2">
            <div className="border-b border-white/[0.08] p-6 sm:border-b-0 sm:border-r">
              <h3 className="text-sm font-medium text-white">Free</h3>
              <p className="mt-2 text-3xl font-medium tracking-tight text-white">$0</p>
              <ul className="mt-4 flex flex-col gap-2 text-sm text-neutral-400">
                <li>Instant rules engine</li>
                <li>Security &amp; vibe underlines</li>
                <li>Plain-English explanations</li>
              </ul>
            </div>
            <div className="bg-white/[0.02] p-6">
              <h3 className="text-sm font-medium text-white">Pro</h3>
              <p className="mt-2 text-3xl font-medium tracking-tight text-white">Soon</p>
              <ul className="mt-4 flex flex-col gap-2 text-sm text-neutral-400">
                <li>Gemini deep analysis</li>
                <li>Subtle logic &amp; race bugs</li>
                <li>Best-path fix plans</li>
              </ul>
            </div>
          </div>
          <p className="mt-10 max-w-xl border-y border-white/[0.08] py-5 text-sm text-neutral-400">
            <span className="text-neutral-200">We practice what we detect.</span> No purple
            gradients, no emoji icon rows — the exact vibe-coded smells Codle underlines.
          </p>
        </section>

        <CallToAction />

        <footer className="border-t border-white/[0.06] py-8">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 text-sm text-neutral-500">
            <BrandMark />
            <nav className="flex gap-5">
              <a href="#pricing" className="hover:text-neutral-300">
                Pricing
              </a>
              <a href="/scan" className="hover:text-neutral-300">
                Scan
              </a>
              <a href={GITHUB_CONTINUE} className="hover:text-neutral-300">
                GitHub
              </a>
            </nav>
            <span>© {new Date().getFullYear()} Codle</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
