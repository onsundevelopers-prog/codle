import {
  Code2,
  Copy,
  FileCode2,
  Link2,
  Plus,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  CARD_TYPE_LABELS,
  syncStateLabel,
  type Board,
  type Card,
  type Column,
  type Connector,
  type WorkspaceSnapshot,
} from "@/lib/workspaces";
import { Swatches, SyncLegend } from "@/pages/workspace/controls";
import {
  cardExports,
  cardRoutes,
  cardUpstream,
  formatWhen,
  stateHelp,
  syncTone,
  type Selection,
} from "@/pages/workspace/helpers";

type InspectorProps = {
  board: Board | null;
  selectedCard: Card | null;
  selectedColumn: Column | null;
  selectedConnector: Connector | null;
  snapshots: WorkspaceSnapshot[];
  onClose: () => void;
  onSelect: (selection: Selection) => void;
  onUpdateCard: (cardId: string, patch: Partial<Card>, markEdited?: boolean) => void;
  onAcceptUpstream: (cardId: string) => void;
  onDuplicateCard: (cardId: string) => void;
  onRemoveCard: (cardId: string) => void;
  onUpdateColumn: (columnId: string, patch: Partial<Column>) => void;
  onDeleteColumn: (columnId: string) => void;
  onAddCard: (columnId?: string) => void;
  onUpdateConnector: (connectorId: string, patch: Partial<Connector>) => void;
  onRemoveConnector: (connectorId: string) => void;
  onUpdateBoardTitle: (boardId: string, title: string) => void;
  onAddColumn: () => void;
  onViewSource: (path: string, line?: number) => void;
};

export function Inspector({
  board,
  selectedCard,
  selectedColumn,
  selectedConnector,
  snapshots,
  onClose,
  onSelect,
  onUpdateCard,
  onAcceptUpstream,
  onDuplicateCard,
  onRemoveCard,
  onUpdateColumn,
  onDeleteColumn,
  onAddCard,
  onUpdateConnector,
  onRemoveConnector,
  onUpdateBoardTitle,
  onAddColumn,
  onViewSource,
}: InspectorProps) {
  const filePath = selectedCard ? cardSourcePath(selectedCard) : null;
  const upstream = selectedCard ? cardUpstream(selectedCard) : null;
  const routes = selectedCard ? cardRoutes(selectedCard) : "";
  const exportsList = selectedCard ? cardExports(selectedCard) : [];
  const cardLinks = selectedCard
    ? (board?.connectors ?? []).filter(
        (conn) => conn.from === selectedCard.id || conn.to === selectedCard.id
      )
    : [];
  const fromCard =
    selectedConnector && board ? board.cards.find((card) => card.id === selectedConnector.from) : null;
  const toCard =
    selectedConnector && board ? board.cards.find((card) => card.id === selectedConnector.to) : null;
  const columnCardCount = selectedColumn
    ? (board?.cards ?? []).filter((card) => card.column_id === selectedColumn.id).length
    : 0;

  return (
    <aside className="wpc-inspector" aria-label="Inspector">
      <header className="wpc-inspector-head">
        <span className="wpc-eyebrow">Inspector</span>
        <button type="button" className="wpc-icon-btn" onClick={onClose} aria-label="Close inspector">
          <X size={14} />
        </button>
      </header>
      <div className="wpc-inspector-body">
        {selectedCard ? (
          <>
            <div className="wpc-insp-head">
              <span className="wpc-badge">{CARD_TYPE_LABELS[selectedCard.type] ?? selectedCard.type}</span>
              <span className={`wpc-state wpc-state--${syncTone(selectedCard.sync_state, selectedCard.missing)}`}>
                {selectedCard.missing ? "Missing file" : syncStateLabel(selectedCard.sync_state)}
              </span>
            </div>
            <label className="wpc-field">
              <span>Title</span>
              <input
                value={selectedCard.title}
                maxLength={160}
                onChange={(event) => onUpdateCard(selectedCard.id, { title: event.target.value }, true)}
              />
            </label>
            <label className="wpc-field">
              <span>Body</span>
              <textarea
                rows={6}
                value={selectedCard.body}
                onChange={(event) => onUpdateCard(selectedCard.id, { body: event.target.value }, true)}
                placeholder="Notes, questions, decisions."
              />
            </label>
            <p className="wpc-hint">{stateHelp(selectedCard)}</p>

            {upstream && (
              <div className="wpc-callout wpc-callout--warn">
                <p className="wpc-callout-title">
                  <TriangleAlert size={14} /> Code changed upstream
                </p>
                <p className="wpc-hint">
                  The generated card changed after your edit. Your text stays. Accept the new
                  version when you are ready.
                </p>
                <div className="wpc-upstream">
                  <p className="wpc-upstream-title">{upstream.title ?? "Updated card"}</p>
                  <pre className="wpc-upstream-body">{upstream.body ?? ""}</pre>
                </div>
                <button
                  type="button"
                  className="wpc-btn wpc-btn--sm"
                  onClick={() => onAcceptUpstream(selectedCard.id)}
                >
                  Use current code version
                </button>
              </div>
            )}

            {filePath && (
              <div className="wpc-insp-block">
                <p className="wpc-insp-label">Source</p>
                <div className="wpc-source">
                  <FileCode2 size={14} />
                  <code title={filePath}>{filePath}</code>
                </div>
                <button
                  type="button"
                  className="wpc-btn wpc-btn--sm"
                  onClick={() => onViewSource(filePath, cardSourceLine(selectedCard))}
                >
                  <Code2 size={13} /> View code
                </button>
              </div>
            )}

            {(routes || exportsList.length > 0) && (
              <div className="wpc-insp-block">
                {routes && (
                  <>
                    <p className="wpc-insp-label">Routes</p>
                    <p className="wpc-mono">{routes}</p>
                  </>
                )}
                {exportsList.length > 0 && (
                  <>
                    <p className="wpc-insp-label">Exports</p>
                    <div className="wpc-tags">
                      {exportsList.slice(0, 8).map((name) => (
                        <span key={name} className="wpc-tag">
                          {name}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="wpc-insp-block">
              <p className="wpc-insp-label">Appearance</p>
              <Swatches
                value={selectedCard.color}
                onChange={(color) => onUpdateCard(selectedCard.id, { color })}
                label="Card color"
              />
            </div>

            <div className="wpc-insp-block">
              <label className="wpc-check">
                <input
                  type="checkbox"
                  checked={Boolean(selectedCard.protected)}
                  onChange={(event) => onUpdateCard(selectedCard.id, { protected: event.target.checked })}
                />
                <span>Protect from scans. Rescans keep this card&apos;s text, even when the code changes.</span>
              </label>
              <label className="wpc-check">
                <input
                  type="checkbox"
                  checked={Boolean(selectedCard.done)}
                  onChange={(event) => onUpdateCard(selectedCard.id, { done: event.target.checked })}
                />
                <span>Mark done</span>
              </label>
              {selectedCard.generated && (
                <p className="wpc-hint">
                  This card comes from the {selectedCard.missing ? "last scan" : "repository scan"}. Drag it
                  anywhere on the map; your layout stays on the next rescan.
                </p>
              )}
            </div>

            {cardLinks.length > 0 && (
              <div className="wpc-insp-block">
                <p className="wpc-insp-label">Links</p>
                <div className="wpc-link-list">
                  {cardLinks.map((conn) => {
                    const outgoing = conn.from === selectedCard.id;
                    const otherId = outgoing ? conn.to : conn.from;
                    const other = board?.cards.find((card) => card.id === otherId);
                    return (
                      <button
                        key={conn.id}
                        type="button"
                        className="wpc-link-row"
                        onClick={() => onSelect({ kind: "connector", id: conn.id })}
                      >
                        <Link2 size={12} />
                        <span className="wpc-link-text">
                          {outgoing ? "→" : "←"} {conn.label || other?.title || "card"}
                        </span>
                        {conn.generated && <span className="wpc-link-tag">scan</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="wpc-insp-actions">
              <button type="button" className="wpc-btn wpc-btn--sm" onClick={() => onDuplicateCard(selectedCard.id)}>
                <Copy size={13} /> Duplicate
              </button>
              <button
                type="button"
                className="wpc-btn wpc-btn--sm wpc-btn--danger"
                onClick={() => onRemoveCard(selectedCard.id)}
              >
                <Trash2 size={13} /> Remove from map
              </button>
            </div>
          </>
        ) : selectedConnector && board ? (
          <>
            <div className="wpc-insp-head">
              <span className="wpc-badge">Link</span>
              <span className="wpc-badge wpc-badge--ghost">
                {selectedConnector.generated ? "From scan" : "Yours"}
              </span>
            </div>
            <p className="wpc-insp-title">
              {fromCard?.title ?? "Card"} → {toCard?.title ?? "Card"}
            </p>
            {selectedConnector.generated ? (
              <p className="wpc-hint">
                This link comes from a real import or relation in the repository. It updates when you
                rescan. You can select either card to move or edit it.
              </p>
            ) : (
              <>
                <label className="wpc-field">
                  <span>Label</span>
                  <input
                    value={selectedConnector.label ?? ""}
                    maxLength={80}
                    placeholder="What does this link mean?"
                    onChange={(event) =>
                      onUpdateConnector(selectedConnector.id, { label: event.target.value })
                    }
                  />
                </label>
                <label className="wpc-field">
                  <span>Style</span>
                  <select
                    value={selectedConnector.style === "solid" ? "solid" : "dashed"}
                    onChange={(event) =>
                      onUpdateConnector(selectedConnector.id, { style: event.target.value })
                    }
                  >
                    <option value="dashed">Dashed — planned idea</option>
                    <option value="solid">Solid — real link</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="wpc-btn wpc-btn--sm wpc-btn--danger"
                  onClick={() => onRemoveConnector(selectedConnector.id)}
                >
                  <Trash2 size={13} /> Remove link
                </button>
              </>
            )}
            <div className="wpc-insp-actions">
              <button
                type="button"
                className="wpc-btn wpc-btn--sm"
                onClick={() => {
                  const target = selectedConnector.from || selectedConnector.to;
                  if (target) onSelect({ kind: "card", id: target });
                }}
              >
                Open first card
              </button>
            </div>
          </>
        ) : selectedColumn ? (
          <>
            <div className="wpc-insp-head">
              <span className="wpc-badge">Column</span>
            </div>
            <label className="wpc-field">
              <span>Column title</span>
              <input
                value={selectedColumn.title}
                maxLength={120}
                onChange={(event) => onUpdateColumn(selectedColumn.id, { title: event.target.value })}
              />
            </label>
            <div className="wpc-insp-block">
              <p className="wpc-insp-label">Accent</p>
              <Swatches
                value={selectedColumn.color}
                onChange={(color) => onUpdateColumn(selectedColumn.id, { color })}
                label="Column color"
              />
            </div>
            <p className="wpc-hint">
              {columnCardCount} card{columnCardCount === 1 ? "" : "s"} in this column. Drag cards
              between columns to reorganize the map.
            </p>
            <div className="wpc-insp-actions">
              <button type="button" className="wpc-btn wpc-btn--sm" onClick={() => onAddCard(selectedColumn.id)}>
                <Plus size={13} /> Add note here
              </button>
              <button
                type="button"
                className="wpc-btn wpc-btn--sm wpc-btn--danger"
                onClick={() => onDeleteColumn(selectedColumn.id)}
              >
                <Trash2 size={13} /> Delete column
              </button>
            </div>
          </>
        ) : board ? (
          <>
            <div className="wpc-insp-head">
              <span className="wpc-badge">Board</span>
              <span className="wpc-badge wpc-badge--ghost">Rescan-safe layout</span>
            </div>
            <label className="wpc-field">
              <span>Board title</span>
              <input
                value={board.title}
                maxLength={120}
                onChange={(event) => onUpdateBoardTitle(board.id, event.target.value)}
              />
            </label>
            {board.description && <p className="wpc-hint">{board.description}</p>}
            <p className="wpc-mono">
              {board.cards.length} cards · {board.connectors.length} links · {board.columns.length} columns
            </p>
            <div className="wpc-insp-actions">
              <button type="button" className="wpc-btn wpc-btn--sm" onClick={() => onAddCard()}>
                <Plus size={13} /> Add note card
              </button>
              <button type="button" className="wpc-btn wpc-btn--sm" onClick={onAddColumn}>
                <Plus size={13} /> Add column
              </button>
            </div>
            <div className="wpc-insp-block">
              <p className="wpc-insp-label">Snapshots</p>
              {snapshots.length === 0 ? (
                <p className="wpc-hint">No snapshots yet.</p>
              ) : (
                <ul className="wpc-snaps">
                  {snapshots.slice(0, 6).map((snapshot) => (
                    <li key={snapshot.id}>
                      <span>{snapshot.reason}</span>
                      <span className="wpc-when">{formatWhen(snapshot.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : (
          <p className="wpc-hint">Select a card, column or link to inspect it.</p>
        )}

        <div className="wpc-insp-block wpc-insp-legend">
          <p className="wpc-insp-label">Sync states</p>
          <SyncLegend />
          <p className="wpc-hint">
            Select a card to see why it has its state. Moving cards never edits code. Code changes
            start from Propose.
          </p>
        </div>
      </div>
    </aside>
  );
}

function cardSourcePath(card: Card): string | null {
  const meta = card.meta ?? {};
  if (typeof meta.file_path === "string" && meta.file_path) return meta.file_path;
  if (typeof meta.path === "string" && meta.path) return meta.path;
  if (typeof card.source_key === "string" && card.source_key.startsWith("file:")) {
    return card.source_key.slice(5);
  }
  return null;
}

function cardSourceLine(card: Card): number | undefined {
  const value = card.meta?.line;
  return typeof value === "number" && value > 0 ? value : undefined;
}
