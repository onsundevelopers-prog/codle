import { Fragment, useEffect, useState } from "react";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { CodleMark } from "@/codle/CodleMark";
import { cn } from "@/lib/utils";

export type GlassVariant =
  | "primary"
  | "secondary"
  | "deep"
  | "frosted"
  | "elevated"
  | "highlight";

type GlassSurfaceProps = {
  variant?: GlassVariant;
  interactive?: boolean;
};

export function GlassCard({
  className,
  variant = "primary",
  interactive = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & GlassSurfaceProps) {
  return (
    <div
      className={cn(
        "glass-card",
        `glass-card--${variant}`,
        interactive && "glass-card--interactive",
        className
      )}
      {...props}
    />
  );
}

export function GlassPanel({
  className,
  variant = "primary",
  interactive = false,
  ...props
}: HTMLAttributes<HTMLElement> & GlassSurfaceProps) {
  return (
    <section
      className={cn(
        "glass-card",
        `glass-card--${variant}`,
        interactive && "glass-card--interactive",
        className
      )}
      {...props}
    />
  );
}

export function AppShell({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("app-shell", className)} {...props} />;
}

export function GlassNavbar({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <header className={cn("glass-navbar", className)} {...props} />;
}

/** The three window controls: decorative only in the browser build. */
export function TrafficLights({ className }: { className?: string }) {
  return (
    <span className={cn("mac-traffic", className)} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export type MacMenuItem = {
  label: string;
  href?: string;
  onClick?: () => void;
};

type MacMenuBarProps = {
  appName?: string;
  homeHref?: string;
  items?: MacMenuItem[];
  right?: ReactNode;
  className?: string;
};

/** A translucent macOS-style menu bar with a live clock. */
export function MacMenuBar({
  appName = "Codle",
  homeHref = "/",
  items = [],
  right,
  className,
}: MacMenuBarProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const date = now.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const time = now.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <header className={cn("mac-menubar", className)}>
      <div className="mac-menubar-left">
        <a className="mac-menubar-app" href={homeHref} aria-label={`${appName} home`}>
          <CodleMark size={15} />
          <b>{appName}</b>
        </a>
        {items.length > 0 && (
          <nav className="mac-menubar-items" aria-label="App sections">
            {items.map((item) =>
              item.href ? (
                <a key={item.label} className="mac-menubar-item" href={item.href}>
                  {item.label}
                </a>
              ) : (
                <button
                  key={item.label}
                  type="button"
                  className="mac-menubar-item"
                  onClick={item.onClick}
                >
                  {item.label}
                </button>
              )
            )}
          </nav>
        )}
      </div>
      <div className="mac-menubar-right">
        {right}
        <time className="mac-menubar-clock" dateTime={now.toISOString()}>
          {date} {time}
        </time>
      </div>
    </header>
  );
}

type MacWindowProps = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  title?: ReactNode;
  toolbar?: ReactNode;
  sidebar?: ReactNode;
  bodyClassName?: string;
  contentClassName?: string;
};

/** A frosted desktop window with traffic lights, a title and a toolbar. */
export function MacWindow({
  title,
  toolbar,
  sidebar,
  className,
  bodyClassName,
  contentClassName,
  children,
  ...props
}: MacWindowProps) {
  return (
    <section className={cn("mac-window", className)} {...props}>
      <div className="mac-window-titlebar">
        <div className="mac-window-heading">
          <TrafficLights />
          {title ? <div className="mac-window-title">{title}</div> : null}
        </div>
        {toolbar ? <div className="mac-window-tools">{toolbar}</div> : null}
      </div>
      <div className={cn("mac-window-body", sidebar ? "has-sidebar" : null, bodyClassName)}>
        {sidebar ? <aside className="mac-sidebar">{sidebar}</aside> : null}
        <div className={cn("mac-window-content", contentClassName)}>{children}</div>
      </div>
    </section>
  );
}

export type MacDockItem = {
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
  active?: boolean;
  dividerBefore?: boolean;
};

type MacDockProps = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  items: MacDockItem[];
};

/** A floating dock that moves between real Codle sections. */
export function MacDock({ items, className, ...props }: MacDockProps) {
  return (
    <nav className={cn("mac-dock", className)} aria-label="Dock" {...props}>
      {items.map((item, index) => {
        const itemClass = cn("mac-dock-item", item.active && "is-active");
        const inner = (
          <>
            <span className="mac-dock-glyph">{item.icon}</span>
            <span className="mac-dock-tooltip">{item.label}</span>
          </>
        );

        return (
          <Fragment key={`${item.label}-${index}`}>
            {item.dividerBefore ? <span className="mac-dock-separator" aria-hidden="true" /> : null}
            {item.href ? (
              <a className={itemClass} href={item.href} aria-label={item.label}>
                {inner}
              </a>
            ) : (
              <button
                type="button"
                className={itemClass}
                onClick={item.onClick}
                aria-label={item.label}
                aria-current={item.active ? "location" : undefined}
              >
                {inner}
              </button>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}

type GlassButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "glass" | "signal" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
};

export function GlassButton({
  className,
  variant = "glass",
  size = "md",
  type = "button",
  ...props
}: GlassButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "glass-button",
        `glass-button--${variant}`,
        `glass-button--${size}`,
        className
      )}
      {...props}
    />
  );
}
