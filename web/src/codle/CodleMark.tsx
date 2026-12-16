type MarkProps = {
  size?: number;
  className?: string;
};

/** Codle's mark: four curved blades around a light diamond. */
export function CodleMark({ size = 22, className = "" }: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="512" height="512" rx="112" fill="#F2F2F2" />
      <path
        fill="#111111"
        fillRule="evenodd"
        d="M256 56a200 200 0 1 0 0 400 200 200 0 1 0 0-400Z M256 48q0 208 208 208-208 0-208 208 0-208-208-208 208 0 208-208Z"
      />
    </svg>
  );
}

export function CodleWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <CodleMark size={22} />
      <b className="text-[15px] font-semibold tracking-[-0.02em]">Codle</b>
    </span>
  );
}
