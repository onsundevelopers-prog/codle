import { useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppShell, MacMenuBar, MacWindow } from "@/components/ui/glass";
import { onUnauthorized, readToken } from "@/lib/api";
import { desktopSession } from "@/lib/desktop";
import { LandingPage } from "@/pages/LandingPage";
import { ScanPage } from "@/pages/ScanPage";
import { LoginPage } from "@/pages/LoginPage";
import { AuthCallbackPage } from "@/pages/AuthCallbackPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { WorkspacePage } from "@/pages/WorkspacePage";

function NotFoundPage() {
  return (
    <AppShell className="mac-desktop min-h-screen text-neutral-100">
      <MacMenuBar
        homeHref="/"
        items={[
          { label: "Product", href: "/" },
          { label: "Plans", href: "/#plans" },
        ]}
      />
      <main className="mac-lock-stage">
        <MacWindow
          className="mac-notfound-window"
          title={
            <>
              <strong>Codle</strong>
              <span className="mac-title-sep">/</span>
              <span className="mac-title-page">Not found</span>
            </>
          }
        >
          <div className="p-8 text-center sm:p-10">
            <h1 className="text-2xl font-medium text-white">Page not found</h1>
            <p className="mt-3 text-sm text-neutral-400">
              That address does not exist in Codle.
            </p>
            <a href="/" className="glass-button glass-button--signal glass-button--lg mt-5">
              Go home
            </a>
          </div>
        </MacWindow>
      </main>
    </AppShell>
  );
}

/** A rejected session clears the token and returns to sign-in. */
function SessionWatcher() {
  const navigate = useNavigate();
  useEffect(
    () =>
      onUnauthorized(({ local }) => {
        // The desktop map window has no web sign-in. Keep the page error visible.
        if (desktopSession()?.token) return;
        // A local browser map cannot use the hosted sign-in. It shows a note.
        if (local) return;
        const path = window.location.pathname;
        if (path === "/login" || path === "/auth/callback") return;
        navigate("/login", { replace: true });
      }),
    [navigate]
  );
  return null;
}

/** Routes that need a session never render without a live token. */
function RequireSession({ children }: { children: ReactNode }) {
  const location = useLocation();
  if (!readToken()) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <SessionWatcher />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/scan" element={<ScanPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route
            path="/dashboard"
            element={
              <RequireSession>
                <DashboardPage />
              </RequireSession>
            }
          />
          <Route
            path="/workspaces/:workspaceId"
            element={
              <RequireSession>
                <WorkspacePage />
              </RequireSession>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
