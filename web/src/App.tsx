import { useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { onUnauthorized, readToken } from "@/lib/api";
import { LandingPage } from "@/pages/LandingPage";
import { ScanPage } from "@/pages/ScanPage";
import { LoginPage } from "@/pages/LoginPage";
import { AuthCallbackPage } from "@/pages/AuthCallbackPage";
import { DashboardPage } from "@/pages/DashboardPage";

function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-black px-6 text-neutral-100">
      <main className="max-w-md rounded-xl border border-white/[0.12] bg-[#050505] p-8 text-center">
        <h1 className="text-2xl font-medium text-white">Page not found</h1>
        <p className="mt-3 text-sm text-neutral-400">
          That address does not exist in Codle.
        </p>
        <a
          href="/"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-white px-4 text-sm font-medium text-black"
        >
          Go home
        </a>
      </main>
    </div>
  );
}

/** A rejected session clears the token and returns to sign-in. */
function SessionWatcher() {
  const navigate = useNavigate();
  useEffect(
    () =>
      onUnauthorized(() => {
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
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
