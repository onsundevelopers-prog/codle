import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import "./DownloadMenu.css";

const DOWNLOADS = "/downloads/";

type Build = {
  id: string;
  name: string;
  hint: string;
  size: string;
  file: string;
};

const BUILDS: Build[] = [
  { id: "win", name: "Windows", hint: "10 and 11 · 64-bit · unzip first", size: "110 MB", file: "Codle-0.1.0-win-x64.zip" },
  { id: "mac-arm64", name: "macOS", hint: "Apple silicon · unzip first", size: "94 MB", file: "Codle-0.1.0-mac-arm64.zip" },
  { id: "mac-x64", name: "macOS", hint: "Intel · unzip first", size: "98 MB", file: "Codle-0.1.0-mac-x64.zip" },
  { id: "linux", name: "Linux", hint: "64-bit · AppImage", size: "103 MB", file: "Codle-0.1.0.AppImage" },
  { id: "vscode", name: "VS Code / Cursor extension", hint: ".vsix · inline findings and Quick Fix", size: "25 KB", file: "codle-0.1.0.vsix" },
  { id: "cli", name: "Command line", hint: "Node.js 20+ · npm package (.tgz)", size: "13 KB", file: "codle-cli-0.1.0.tgz" },
];

function osLabel(id: string | null): string | null {
  if (id === "win") return "Windows";
  if (id === "linux") return "Linux";
  if (id === "mac-arm64" || id === "mac-x64") return "macOS";
  return null;
}

function detectBuild(): string | null {
  if (typeof navigator === "undefined") return null;
  const source = [navigator.platform, navigator.userAgent].filter(Boolean).join(" ").toLowerCase();
  if (source.includes("win")) return "win";
  if (source.includes("linux") || source.includes("x11") || source.includes("cros")) return "linux";
  if (source.includes("mac") || source.includes("iphone") || source.includes("ipad")) {
    const nav = navigator as Navigator & { userAgentData?: { architecture?: string } };
    const arch = (nav.userAgentData?.architecture || "").toLowerCase();
    return arch === "x86" ? "mac-x64" : "mac-arm64";
  }
  return null;
}

function Chevron() {
  return (
    <svg className="dl-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 4v12m0 0 5-5m-5 5-5-5M5 20h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DownloadMenu() {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<"down" | "up">("down");
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const forThisDevice = useMemo(detectBuild, []);
  const forThisOs = osLabel(forThisDevice);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const first = panelRef.current?.querySelector<HTMLElement>("a.dl-item");
    first?.focus({ preventScroll: true });
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    setPlacement(spaceBelow < panel.offsetHeight && spaceAbove > spaceBelow ? "up" : "down");
  }, [open]);

  return (
    <div className="dl-wrap" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="cd-btn cd-btn--ghost dl-trigger"
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {forThisOs ? `Download for ${forThisOs}` : "Download now"}
        <Chevron />
      </button>

      {open && (
        <div className={`dl-panel dl-panel--${placement}`} id={panelId} ref={panelRef} role="region" aria-label="Download Codle">
          <div className="dl-panel-head">
            <strong>Download Codle</strong>
            <span>Version 0.1.0 · choose your platform</span>
          </div>

          <ul className="dl-list">
            {BUILDS.map((build) => (
              <li key={build.id}>
                <a
                  className="dl-item"
                  href={`${DOWNLOADS}${build.file}`}
                  download={build.file}
                  onClick={() => setOpen(false)}
                >
                  <span className="dl-item-main">
                    <span className="dl-item-name">
                      {build.name}
                      {forThisDevice === build.id && <em className="dl-tag">For your device</em>}
                    </span>
                    <span className="dl-item-hint">{build.hint}</span>
                  </span>
                  <span className="dl-item-side">
                    <span className="dl-size">{build.size}</span>
                    <Arrow />
                  </span>
                </a>
              </li>
            ))}
          </ul>

          <p className="dl-panel-foot">
            Unsigned test builds. Windows: unzip, then run Codle.exe (More info → Run anyway if
            SmartScreen appears). macOS: unzip, then right-click Codle.app and choose Open. The VS
            Code / Cursor extension uses the local engine in the Codle desktop app today.{" "}
            <a href={`${DOWNLOADS}SHA256SUMS.txt`} target="_blank" rel="noreferrer">
              SHA-256 checksums
            </a>
          </p>
        </div>
      )}
    </div>
  );
}

export default DownloadMenu;
