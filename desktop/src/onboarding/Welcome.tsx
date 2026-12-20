import appIcon from "../assets/app-icon.png";
import type { SavedMap } from "../types";
import { IconFile, IconFolder, IconMap, IconShield, IconSparkle, IconWrench } from "../ui";

type Props = {
  version: string;
  shortcut: string;
  engine: "starting" | "ready" | "down";
  busy: boolean;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  savedMaps: SavedMap[] | null;
  savedMapsError: string | null;
  openingMapId: string | null;
  onOpenSavedMap: (workspaceId: string) => void;
  onRetryMaps: () => void;
};

export function Welcome({
  version,
  shortcut,
  engine,
  busy,
  onOpenFile,
  onOpenFolder,
  savedMaps,
  savedMapsError,
  openingMapId,
  onOpenSavedMap,
  onRetryMaps,
}: Props) {
  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="welcome-inner">
        <img className="welcome-icon" src={appIcon} alt="" width={92} height={92} draggable={false} />

        <p className="eyebrow">
          <i className="pulse" />
          Codle for desktop · v{version}
        </p>

        <h1 id="welcome-title" className="welcome-title">
          Open one of your files.
          <span>See what Codle can do.</span>
        </h1>

        <p className="welcome-lede">
          Pick a source file from any project on this computer. Codle checks it on your device and shows you what it
          can do in a few seconds. Nothing changes unless you apply it.
        </p>

        <div className="welcome-actions">
          <button type="button" className="btn btn-signal btn-lg" onClick={onOpenFile} disabled={busy}>
            <IconFile size={17} />
            Open a file…
            <kbd className="kbd">{shortcut}</kbd>
          </button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={onOpenFolder} disabled={busy}>
            <IconFolder size={16} />
            Scan a folder
          </button>
        </div>

        <ul className="welcome-points" aria-label="How Codle works">
          <li>
            <IconShield size={14} />
            Local-first
          </li>
          <li>
            <IconWrench size={14} />
            Fixes with checks
          </li>
          <li>
            <IconSparkle size={14} />
            AI only if you ask
          </li>
        </ul>

        {savedMapsError ? (
          <div className="saved-maps-note" role="status">
            <span>Saved maps could not be loaded.</span>
            <button type="button" className="link-btn" onClick={onRetryMaps}>
              Retry
            </button>
          </div>
        ) : savedMaps && savedMaps.length > 0 ? (
          <section className="saved-maps" aria-label="Saved maps">
            <div className="saved-maps-head">
              <span>Saved maps</span>
              <span>{savedMaps.length === 1 ? "1 map" : `${savedMaps.length} maps`}</span>
            </div>
            <ul className="saved-map-list">
              {savedMaps.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="saved-map-row"
                    onClick={() => onOpenSavedMap(item.id)}
                    disabled={openingMapId !== null}
                    title={`Open ${item.name}`}
                  >
                    <span className="cap-icon saved-map-icon">
                      <IconMap size={16} />
                    </span>
                    <span className="saved-map-text">
                      <strong>{item.name}</strong>
                      <span title={item.root}>{item.root || "Local folder"}</span>
                    </span>
                    <span className="saved-map-meta">
                      {item.boards} {item.boards === 1 ? "board" : "boards"} · {item.cards}{" "}
                      {item.cards === 1 ? "card" : "cards"}
                    </span>
                    <span className="saved-map-open">{openingMapId === item.id ? "Opening…" : "Open"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="welcome-foot" role="status">
          <span
            className={
              engine === "ready" ? "dot dot-ok" : engine === "down" ? "dot dot-bad" : "dot dot-wait"
            }
          />
          {engine === "ready"
            ? "Local engine ready"
            : engine === "down"
              ? "Local engine unavailable"
              : "Starting local engine…"}
        </p>
      </div>
    </section>
  );
}
