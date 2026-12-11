import { cn } from "@/lib/utils";

type BrandProps = {
  className?: string;
  showWordmark?: boolean;
  size?: number;
};

export function BrandMark({ className, showWordmark = true, size = 22 }: BrandProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden
        className="shrink-0"
      >
        <path
          d="M16 2L28 8v8c0 8-5.5 14.5-12 16C9.5 30.5 4 24 4 16V8l12-6z"
          stroke="currentColor"
          strokeWidth="1.5"
          fill="#050505"
        />
        <path
          d="M12 12l-3 4 3 4M20 12l3 4-3 4"
          stroke="#fafafa"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark ? (
        <span className="text-[15px] font-medium tracking-tight text-white">Codle</span>
      ) : null}
    </span>
  );
}
