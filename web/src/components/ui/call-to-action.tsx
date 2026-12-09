import { cn } from "@/lib/utils";
import { ArrowRight } from "lucide-react";

type CallToActionProps = {
  className?: string;
};

export function CallToAction({ className }: CallToActionProps) {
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
            Inspect your code. Keep the evidence.
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-balance text-base leading-relaxed text-neutral-400 sm:text-lg">
            Sign in with GitHub, scan an authorized repository and inspect findings or SQL schema
            facts. Payment, a hosted database and an installer are not active yet.
          </p>
          <div className="mt-10 flex w-full max-w-md flex-col gap-4 sm:flex-row sm:items-center sm:justify-center">
            <a
              href="/login"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-white px-6 text-sm font-medium text-black transition-all hover:bg-neutral-200 active:scale-[0.98] sm:w-auto"
            >
              Sign in
              <ArrowRight className="size-4" />
            </a>
            <a
              href="/#status"
              className="flex h-11 w-full items-center justify-center rounded-md border border-white/[0.12] bg-transparent px-6 text-sm font-medium text-white transition-all hover:bg-white/[0.05] active:scale-[0.98] sm:w-auto"
            >
              See build status
            </a>
          </div>
          <p className="mt-6 text-xs text-neutral-600">
            The CLI is not published to npm. The desktop build does not have a signed installer.
          </p>
        </div>
      </div>
    </section>
  );
}

/** Alias matching the registry export name */
export const Component = CallToAction;
