import { Component, type ReactNode } from "react";
import { AppShell, GlassButton, MacMenuBar, MacWindow } from "@/components/ui/glass";

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <AppShell className="mac-desktop min-h-screen text-neutral-100">
          <MacMenuBar homeHref="/" />
          <main className="mac-lock-stage">
            <MacWindow
              className="mac-notfound-window"
              title={
                <>
                  <strong>Codle</strong>
                  <span className="mac-title-sep">/</span>
                  <span className="mac-title-page">Recovery</span>
                </>
              }
            >
              <div className="p-8 sm:p-10">
                <h1 className="text-xl font-medium text-white">Something went wrong</h1>
                <p className="mt-3 text-sm text-neutral-400">
                  Codle hit an unexpected error. Reload the page to try again.
                </p>
                <GlassButton
                  variant="signal"
                  className="mt-5"
                  onClick={() => window.location.reload()}
                >
                  Reload
                </GlassButton>
              </div>
            </MacWindow>
          </main>
        </AppShell>
      );
    }
    return this.props.children;
  }
}
