import { cn } from "@/lib/utils";
import { ArrowRight, Check, Copy } from "lucide-react";
import { useState } from "react";

const GITHUB_CONTINUE =
  "https://github.com/login/oauth/authorize?client_id=PLACEHOLDER";

type CallToActionProps = {
  className?: string;
};

export function CallToAction({ className }: CallToActionProps) {
  const [hasCopied, setHasCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText("npx codle@latest");
    } catch {
      // Clipboard may be blocked; still show feedback
    }
    setHasCopied(true);
    setTimeout(() => setHasCopied(false), 2000);
  };

  return (
    <section
      className={cn(
        "w-full bg-black py-24 font-sans selection:bg-white selection:text-black sm:py-32",
        className
      )}
    >
      <div className="mx-auto max-w-5xl px-6 md:px-8">
        <div className="relative flex flex-col items-center overflow-hidden rounded-xl border border-white/[0.12] bg-[#050505] px-6 py-20 text-center sm:px-16 sm:py-24">
          <div className="absolute left-0 top-0 h-px w-full bg-white/[0.15]" />

          <h2 className="max-w-2xl text-balance text-4xl font-medium tracking-tighter text-white sm:text-5xl md:text-6xl">
            Guardrails for vibe-coded apps.
          </h2>

          <p className="mx-auto mt-6 max-w-xl text-balance text-base leading-relaxed text-neutral-400 sm:text-lg">
            Sign in with GitHub for early access. Plain-English reviews, one-click
            fixes — no purple gradient required.
          </p>

          <div className="mt-10 flex w-full max-w-md flex-col gap-4 sm:flex-row sm:items-center sm:justify-center">
            <a
              href={GITHUB_CONTINUE}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-white px-6 text-sm font-medium text-black transition-all hover:bg-neutral-200 active:scale-[0.98] sm:w-auto"
            >
              Continue with GitHub
              <ArrowRight className="size-4" />
            </a>

            <a
              href="/scan"
              className="flex h-11 w-full items-center justify-center rounded-md border border-white/[0.12] bg-transparent px-6 text-sm font-medium text-white transition-all hover:bg-white/[0.05] active:scale-[0.98] sm:w-auto"
            >
              Try free scan (soon)
            </a>
          </div>

          <div className="mt-12 flex items-center justify-between rounded-md border border-white/[0.08] bg-black p-1.5 pl-4 transition-colors hover:border-white/[0.15]">
            <code className="mr-6 font-mono text-[13px] text-white">
              <span className="text-neutral-500">$</span> npx codle@latest
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="flex size-8 items-center justify-center rounded bg-white/[0.04] text-neutral-400 transition-colors hover:bg-white/[0.1] hover:text-white"
              aria-label="Copy install command"
            >
              {hasCopied ? (
                <Check className="size-3.5 text-white" />
              ) : (
                <Copy className="size-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Alias matching the registry export name */
export const Component = CallToAction;
