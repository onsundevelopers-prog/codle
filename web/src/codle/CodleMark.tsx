type MarkProps = {
  size?: number;
  className?: string;
};

/** Codle's mark: a code bracket pair around a signal dot. */
export function CodleMark({ size = 22, className = "" }: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#0B0F0D" />
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="8.5"
        stroke="#FFFFFF"
        strokeOpacity=".14"
      />
      <path
        d="M13 10.5 8.6 16l4.4 5.5M19 10.5 23.4 16 19 21.5"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="1.7" fill="#5BE3B0" />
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
