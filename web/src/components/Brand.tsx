import { cn } from "@/lib/utils";
import { CodleMark } from "@/codle/CodleMark";

type BrandProps = {
  className?: string;
  showWordmark?: boolean;
  size?: number;
};

export function BrandMark({ className, showWordmark = true, size = 22 }: BrandProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <CodleMark size={size} />
      {showWordmark ? (
        <span className="text-[15px] font-medium tracking-tight text-white">Codle</span>
      ) : null}
    </span>
  );
}
