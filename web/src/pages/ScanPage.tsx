import { Link } from "react-router-dom";
import { AppShell, MacMenuBar, MacWindow } from "@/components/ui/glass";
import { readToken } from "@/lib/api";

export function ScanPage() {
  const signedIn = Boolean(readToken());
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
          <span className="mac-menubar-status">
            <i className={signedIn ? "" : "is-idle"} />
            {signedIn ? "Session active" : "Signed out"}
          </span>
        }
      />

      <main className="mac-lock-stage">
        <MacWindow
          className="mac-doc-window"
          aria-label="Codle scan"
          title={
            <>
              <strong>Codle</strong>
              <span className="mac-title-sep">/</span>
              <span className="mac-title-page">Scan</span>
            </>
          }
          toolbar={<span className="mac-toolbar-chip is-optional">Development build</span>}
        >
          <div className="p-7 sm:p-10">
            <span className="inline-flex items-center rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-emerald-200">
              Live data only
            </span>
            <h1 className="mt-4 text-2xl font-medium tracking-tight text-white sm:text-[28px]">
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
                <span className="text-neutral-200">Still limited:</span> billing and team features.
                Codle will not pretend those exist.
              </p>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              {signedIn ? (
                <Link
                  to="/dashboard"
                  className="glass-button glass-button--signal glass-button--lg"
                >
                  Open dashboard
                </Link>
              ) : (
                <Link to="/login" className="glass-button glass-button--signal glass-button--lg">
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </MacWindow>
      </main>
    </AppShell>
  );
}
