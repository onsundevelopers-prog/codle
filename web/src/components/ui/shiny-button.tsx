import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./shiny-button.css";

type ShinyButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  size?: "sm" | "md" | "lg";
};

export function ShinyButton({
  children,
  className,
  size = "md",
  type = "button",
  ...props
}: ShinyButtonProps) {
  return (
    <button
      type={type}
      className={cn("shiny-cta", size !== "md" && `shiny-cta--${size}`, className)}
      {...props}
    >
      <span>{children}</span>
    </button>
  );
}
