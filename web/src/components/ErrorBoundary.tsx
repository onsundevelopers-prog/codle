import { Component, type ReactNode } from "react";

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
        <div className="flex min-h-screen items-center justify-center bg-black px-6 text-neutral-100">
          <main className="max-w-md rounded-xl border border-white/[0.12] bg-[#050505] p-8">
            <h1 className="text-xl font-medium text-white">Something went wrong</h1>
            <p className="mt-3 text-sm text-neutral-400">
              Codle hit an unexpected error. Reload the page to try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-white px-4 text-sm font-medium text-black"
            >
              Reload
            </button>
          </main>
        </div>
      );
    }
    return this.props.children;
  }
}
