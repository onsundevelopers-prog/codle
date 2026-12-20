import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Code2,
  ExternalLink,
  Link2,
  Map as MapIcon,
  Maximize2,
  PanelRight,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TriangleAlert,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { isLocalSession, readToken } from "@/lib/api";
import { desktopSession } from "@/lib/desktop";
import "./workspace/workspace-base.css";
import "./workspace/workspace-canvas.css";
import "./workspace/workspace-panels.css";
import { BoardCanvas } from "@/pages/workspace/BoardCanvas";
import { Inspector } from "@/pages/workspace/Inspector";
import { ProposalDrawer } from "@/pages/workspace/ProposalDrawer";
import { SourceModal } from "@/pages/workspace/SourceModal";
import {
  clamp,
  isTypingTarget,
  type ProposalFormState,
  type Rect,
  type Selection,
  type Viewport,
} from "@/pages/workspace/helpers";
import { useWorkspaceEditor } from "@/pages/workspace/useWorkspaceEditor";

const DEFAULT_FORM: ProposalFormState = {
  intent: "auto",
  title: "",
  description: "",
  scope: "changes",
};

export function WorkspacePage() {
  const { workspaceId = "" } = useParams();
  const navigate = useNavigate();
  const token = readToken();
  const desktop = desktopSession();
  const embedded = Boolean(desktop?.token);
  const localBrowser = !embedded && isLocalSession();
  const editor = useWorkspaceEditor(token, workspaceId);
  const {
    loading,
    loadError,
    meta,
    proposals,
    boards,
    removed,
    undoCount,
    redoCount,
    saveState,
    saveError,
    conflict,
    notice,
    setNotice,
    actionError,
    setActionError,
    rescanning,
    deleting,
    activeBoardId,
    setActiveBoardId,
    selection,
    setSelection,
    sourceModal,
    proposalBusy,
    applying,
    proposalError,
    setProposalError,
    pendingCards,
    pendingLinks,
    loadWorkspace,
    reloadLatest,
    runSave,
    undo,
    redo,
    rescan,
    deleteMap,
    openSource,
    closeSource,
    updateCard,
    acceptUpstream,
    addCard,
    duplicateCard,
    removeCard,
    addColumn,
    updateColumn,
    deleteColumn,
    addConnector,
    updateConnector,
    removeConnector,
    moveCard,
    addBoard,
    updateBoardTitle,
    generateProposal,
    applyProposalAction,
    downloadPatchAction,
  } = editor;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fittedBoardRef = useRef<string | null>(null);
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const [cardRects, setCardRects] = useState<Record<string, Rect>>({});
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [searchIndex, setSearchIndex] = useState(0);
  const [connectMode, setConnectMode] = useState(false);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"new" | "history">("new");
  const [viewProposalId, setViewProposalId] = useState<string | null>(null);
  const [proposalForm, setProposalForm] = useState<ProposalFormState>(DEFAULT_FORM);
  const [confirmApply, setConfirmApply] = useState(false);

  const handleRectsChange = useCallback((next: Record<string, Rect>) => {
    setCardRects(next);
  }, []);

  const activeBoard = useMemo(
    () => boards.find((board) => board.id === activeBoardId) ?? boards[0] ?? null,
    [boards, activeBoardId]
  );
  const selectedCard =
    selection?.kind === "card" && activeBoard
      ? activeBoard.cards.find((card) => card.id === selection.id) ?? null
      : null;
  const selectedColumn =
    selection?.kind === "column" && activeBoard
      ? activeBoard.columns.find((column) => column.id === selection.id) ?? null
      : null;
  const selectedConnector =
    selection?.kind === "connector" && activeBoard
      ? activeBoard.connectors.find((connector) => connector.id === selection.id) ?? null
      : null;
  const viewProposal = useMemo(
    () => (viewProposalId ? proposals.find((proposal) => proposal.id === viewProposalId) ?? null : null),
    [proposals, viewProposalId]
  );

  // Reset per-workspace UI state when the URL points at another map.
  useEffect(() => {
    fittedBoardRef.current = null;
    setViewport({ x: 0, y: 0, zoom: 1 });
    setCardRects({});
    setSearch("");
    setConnectMode(false);
    setConnectFrom(null);
    setDrawerOpen(false);
    setDrawerTab("new");
    setViewProposalId(null);
    setConfirmApply(false);
    setProposalForm(DEFAULT_FORM);
    setInspectorOpen(true);
  }, [workspaceId]);

  useEffect(() => {
    setCardRects({});
  }, [activeBoard?.id]);

  function fitView() {
    const el = viewportRef.current;
    if (!el || !activeBoard) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (vw === 0 || vh === 0) return;
    const columns = [...activeBoard.columns].sort((a, b) => a.position - b.position);
    const contentWidth = 32 + Math.max(1, columns.length) * 304 - 24 + 32;
    const maxBottom = Object.values(cardRects).reduce((max, rect) => Math.max(max, rect.y + rect.h), 0);
    const contentHeight = Math.max(360, maxBottom > 0 ? maxBottom + 56 : 480);
    const zoom = clamp(Math.min((vw - 32) / contentWidth, (vh - 32) / contentHeight), 0.25, 1);
    setViewport({
      zoom,
      x: Math.max(16, (vw - contentWidth * zoom) / 2),
      y: 16,
    });
  }

  // Fit each board once, after cards have been measured.
  useEffect(() => {
    if (loading || loadError || !activeBoard) return;
    if (fittedBoardRef.current === activeBoard.id) return;
    const timer = window.setTimeout(() => {
      fittedBoardRef.current = activeBoard.id;
      fitView();
    }, 80);
    return () => window.clearTimeout(timer);
    // fitView reads the current render's cardRects and activeBoard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, loadError, activeBoard, cardRects]);

  function zoomBy(factor: number) {
    const el = viewportRef.current;
    const width = el?.clientWidth ?? 0;
    const height = el?.clientHeight ?? 0;
    const px = width / 2;
    const py = height / 2;
    setViewport((current) => {
      const zoom = clamp(current.zoom * factor, 0.25, 2);
      const worldX = (px - current.x) / current.zoom;
      const worldY = (py - current.y) / current.zoom;
      return { zoom, x: px - worldX * zoom, y: py - worldY * zoom };
    });
  }

  const searchMatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query || !activeBoard) return [];
    return [...activeBoard.cards]
      .sort((a, b) => a.position - b.position)
      .filter((card) => {
        const path = typeof card.meta?.path === "string" ? card.meta.path : "";
        return `${card.title} ${card.body} ${path}`.toLowerCase().includes(query);
      });
  }, [search, activeBoard]);
  const searchMatchIds = useMemo(
    () => (search.trim() ? new Set(searchMatches.map((card) => card.id)) : null),
    [search, searchMatches]
  );

  useEffect(() => {
    setSearchIndex(0);
  }, [search, activeBoardId]);

  function jumpToMatch() {
    if (searchMatches.length === 0) return;
    const index = searchIndex % searchMatches.length;
    const card = searchMatches[index];
    setSelection({ kind: "card", id: card.id });
    setSearchIndex((index + 1) % searchMatches.length);
    const rect = cardRects[card.id];
    const el = viewportRef.current;
    if (rect && el) {
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      setViewport((current) => ({
        ...current,
        x: vw / 2 - (rect.x + rect.w / 2) * current.zoom,
        y: vh / 2 - (rect.y + rect.h / 2) * current.zoom,
      }));
    }
  }

  function handleSelect(next: Selection) {
    setSelection(next);
    if (next && typeof window !== "undefined" && window.innerWidth < 1024) {
      setInspectorOpen(true);
    }
  }

  function switchBoard(id: string) {
    setActiveBoardId(id);
    setSelection(null);
    setConnectMode(false);
    setConnectFrom(null);
    setSearch("");
    setViewport({ x: 0, y: 0, zoom: 1 });
  }

  function toggleConnect() {
    setConnectMode((value) => !value);
    setConnectFrom(null);
    setSelection(null);
  }

  function handleConnectPick(cardId: string) {
    if (!connectFrom) {
      setConnectFrom(cardId);
      return;
    }
    if (connectFrom === cardId) {
      setConnectFrom(null);
      return;
    }
    addConnector(connectFrom, cardId);
    setConnectFrom(null);
    setConnectMode(false);
  }

  function handleBackgroundClick() {
    setSelection(null);
    setConnectFrom(null);
  }

  function openProposalDrawer() {
    setDrawerOpen(true);
    setDrawerTab("new");
    setViewProposalId(null);
    setConfirmApply(false);
    setProposalError(null);
  }

  async function handleProposalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (proposalForm.scope === "selected" && !selectedCard) {
      setProposalError("Select a card on the canvas first, or use all pending map changes.");
      return;
    }
    const proposal = await generateProposal({
      intent: proposalForm.intent,
      title: proposalForm.title,
      description: proposalForm.description,
      cardIds:
        proposalForm.scope === "selected" && selectedCard ? [selectedCard.id] : [],
    });
    if (proposal) {
      setViewProposalId(proposal.id);
      setDrawerTab("new");
      setConfirmApply(false);
    }
  }

  async function handleApply() {
    if (!viewProposal || !confirmApply) return;
    const result = await applyProposalAction(viewProposal.id);
    if (result) {
      setConfirmApply(false);
    }
  }

  // Keyboard shortcuts. The effect runs after every render so handlers read
  // the current selection.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (sourceModal) {
        if (event.key === "Escape") closeSource();
        return;
      }
      if (drawerOpen) {
        if (event.key === "Escape") setDrawerOpen(false);
        return;
      }
      if (isTypingTarget(event.target)) return;
      const mod = event.ctrlKey || event.metaKey;
      if (event.key === "Escape") {
        if (connectMode) {
          setConnectMode(false);
          setConnectFrom(null);
        } else if (selection) {
          setSelection(null);
        }
        return;
      }
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (mod && event.key.toLowerCase() === "d") {
        if (selectedCard) {
          event.preventDefault();
          duplicateCard(selectedCard.id);
        }
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (selectedCard) {
          event.preventDefault();
          removeCard(selectedCard.id);
        } else if (selectedColumn) {
          event.preventDefault();
          deleteColumn(selectedColumn.id);
        } else if (selectedConnector && !selectedConnector.generated) {
          event.preventDefault();
          removeConnector(selectedConnector.id);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  async function openInBrowser() {
    if (!desktop?.openInBrowser) return;
    try {
      const result = await desktop.openInBrowser(workspaceId);
      if (result.ok === false) {
        setActionError(result.error || "The map could not be opened in your browser.");
      }
    } catch (error) {
      setActionError(
        error instanceof Error && error.message
          ? error.message
          : "The map could not be opened in your browser."
      );
    }
  }

  async function closeDesktopMap() {
    try {
      await desktop?.close?.();
    } catch {
      // The window is already closing.
    }
  }

  const sortedBoards = [...boards].sort((a, b) => a.position - b.position);
  const saveLabel =
    saveState === "saved"
      ? "Saved"
      : saveState === "saving"
        ? "Saving…"
        : saveState === "dirty"
          ? "Unsaved changes"
          : "Save failed";

  if (loading) {
    return (
      <div className="wpc">
        <div className="wpc-center" role="status">
          <span className="wpc-spin" aria-hidden="true" />
          <p>Loading map…</p>
        </div>
      </div>
    );
  }

  // A rejected local token clears the session. Do not send the browser to the
  // hosted sign-in, which cannot open a local map.
  const sessionEnded = !token;
  if (loadError || sessionEnded) {
    return (
      <div className="wpc">
        <div className="wpc-center" role="alert">
          <h1>{sessionEnded ? "The map session ended" : "The map could not be loaded"}</h1>
          <p>
            {sessionEnded
              ? "Local maps open from the Codle desktop app. Open the map again there to start a new session."
              : loadError}
          </p>
          <div className="wpc-center-actions">
            {sessionEnded ? null : (
              <button type="button" className="wpc-btn wpc-btn--primary" onClick={() => void loadWorkspace(true)}>
                Try again
              </button>
            )}
            {embedded ? (
              <button type="button" className="wpc-btn" onClick={() => void closeDesktopMap()}>
                Close window
              </button>
            ) : localBrowser || sessionEnded ? null : (
              <button type="button" className="wpc-btn" onClick={() => navigate("/dashboard")}>
                Back to dashboard
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="wpc">
      <header className="wpc-topbar">
        <div className="wpc-topbar-left">
          {!embedded && meta.source !== "local" ? (
            <>
              <button type="button" className="wpc-btn wpc-btn--ghost" onClick={() => navigate("/dashboard")}>
                <ArrowLeft size={14} /> Dashboard
              </button>
              <span className="wpc-vr" />
            </>
          ) : null}
          <span className="wpc-brand">
            <MapIcon size={15} />
            <span className="wpc-name" title={meta.name}>
              {meta.name}
            </span>
          </span>
          <span className="wpc-chip">{meta.source === "local" ? "Local folder" : "GitHub"}</span>
          <span className="wpc-sub" title={meta.source === "local" ? meta.root_path ?? "" : `${meta.owner}/${meta.repo}`}>
            {meta.source === "local" ? meta.root_path : `${meta.owner}/${meta.repo}`}
            {meta.ref ? ` · ${meta.ref}` : ""}
          </span>
        </div>
        <div className="wpc-topbar-right">
          <span className={`wpc-save wpc-save--${saveState}`} role="status">
            {saveState === "saved" && <Check size={13} aria-hidden="true" />}
            {saveState === "saving" && <span className="wpc-spin" aria-hidden="true" />}
            {saveState === "error" && <TriangleAlert size={13} aria-hidden="true" />}
            {saveLabel}
          </span>
          <button
            type="button"
            className="wpc-btn wpc-btn--sm"
            onClick={() => void rescan()}
            disabled={rescanning || loading}
          >
            {rescanning ? <span className="wpc-spin" aria-hidden="true" /> : <RefreshCw size={13} />}
            Rescan
          </button>
          <button
            type="button"
            className="wpc-btn wpc-btn--sm wpc-btn--danger"
            onClick={() => void deleteMap()}
            disabled={deleting}
          >
            <Trash2 size={13} /> {deleting ? "Deleting…" : "Delete"}
          </button>
          {desktop?.openInBrowser ? (
            <button type="button" className="wpc-btn wpc-btn--sm" onClick={() => void openInBrowser()}>
              <ExternalLink size={13} /> Open in browser
            </button>
          ) : null}
          <button type="button" className="wpc-btn wpc-btn--primary" onClick={openProposalDrawer}>
            <Code2 size={14} /> Propose
          </button>
        </div>
      </header>

      {conflict && (
        <div className="wpc-banner wpc-banner--error" role="alert">
          <TriangleAlert size={14} />
          <span>{conflict}</span>
          <button type="button" className="wpc-btn wpc-btn--sm" onClick={() => void reloadLatest()}>
            Reload latest map
          </button>
        </div>
      )}
      {!conflict && saveState === "error" && saveError && (
        <div className="wpc-banner wpc-banner--error" role="alert">
          <TriangleAlert size={14} />
          <span>{saveError}</span>
          <button type="button" className="wpc-btn wpc-btn--sm" onClick={() => void runSave(true)}>
            Retry save
          </button>
        </div>
      )}
      {actionError && !conflict && (
        <div className="wpc-banner wpc-banner--error" role="alert">
          <TriangleAlert size={14} />
          <span>{actionError}</span>
          <button type="button" className="wpc-btn wpc-btn--ghost wpc-btn--sm" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}
      {notice && (
        <div className="wpc-banner wpc-banner--ok" role="status">
          <Check size={14} />
          <span>{notice}</span>
          <button type="button" className="wpc-btn wpc-btn--ghost wpc-btn--sm" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="wpc-boardbar">
        <div className="wpc-board-tabs" role="tablist" aria-label="Boards">
          {sortedBoards.map((board) => (
            <button
              key={board.id}
              type="button"
              role="tab"
              aria-selected={board.id === activeBoard?.id}
              className={`wpc-board-tab${board.id === activeBoard?.id ? " is-active" : ""}`}
              onClick={() => switchBoard(board.id)}
            >
              <span>{board.title}</span>
              <span className="wpc-tab-count">{board.cards.length}</span>
            </button>
          ))}
          <button type="button" className="wpc-board-add" onClick={addBoard}>
            <Plus size={13} /> New board
          </button>
        </div>
        <div className="wpc-board-meta">
          {meta.frameworks.length > 0 ? meta.frameworks.slice(0, 3).join(" · ") : ""}
          {meta.stats?.file_count ? `${meta.frameworks.length > 0 ? " · " : ""}${meta.stats.file_count} files` : ""}
        </div>
      </div>

      <div className="wpc-toolbar">
        <div className="wpc-tool-group">
          <button type="button" className="wpc-btn wpc-btn--sm" onClick={() => addCard()}>
            <Plus size={13} /> Note
          </button>
          <button type="button" className="wpc-btn wpc-btn--sm" onClick={addColumn}>
            <Plus size={13} /> Column
          </button>
          <button
            type="button"
            className={`wpc-btn wpc-btn--sm${connectMode ? " is-active" : ""}`}
            aria-pressed={connectMode}
            onClick={toggleConnect}
          >
            <Link2 size={13} /> {connectMode ? "Cancel link" : "Connect"}
          </button>
        </div>
        <span className="wpc-vr" />
        <div className="wpc-tool-group">
          <button
            type="button"
            className="wpc-icon-btn"
            onClick={undo}
            disabled={undoCount === 0}
            aria-label="Undo"
            title={`Undo (Ctrl+Z)${undoCount > 0 ? ` · ${undoCount}` : ""}`}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="wpc-icon-btn"
            onClick={redo}
            disabled={redoCount === 0}
            aria-label="Redo"
            title={`Redo (Ctrl+Shift+Z)${redoCount > 0 ? ` · ${redoCount}` : ""}`}
          >
            <Redo2 size={14} />
          </button>
        </div>
        <span className="wpc-vr" />
        <form
          className="wpc-search"
          onSubmit={(event) => {
            event.preventDefault();
            jumpToMatch();
          }}
        >
          <Search size={13} aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Find on this board (Enter)"
            aria-label="Find cards on this board"
          />
          {search && (
            <span className="wpc-search-count">
              {searchMatches.length === 0
                ? "0"
                : `${(searchIndex % searchMatches.length) + 1}/${searchMatches.length}`}
            </span>
          )}
        </form>
        <div className="wpc-tool-spacer" />
        <div className="wpc-tool-group">
          <button type="button" className="wpc-icon-btn" onClick={() => zoomBy(0.85)} aria-label="Zoom out" title="Zoom out">
            <ZoomOut size={14} />
          </button>
          <span className="wpc-zoom">{Math.round(viewport.zoom * 100)}%</span>
          <button type="button" className="wpc-icon-btn" onClick={() => zoomBy(1.18)} aria-label="Zoom in" title="Zoom in">
            <ZoomIn size={14} />
          </button>
          <button type="button" className="wpc-btn wpc-btn--sm" onClick={fitView}>
            <Maximize2 size={13} /> Fit
          </button>
        </div>
        <button
          type="button"
          className={`wpc-icon-btn${inspectorOpen ? " is-active" : ""}`}
          onClick={() => setInspectorOpen((value) => !value)}
          aria-label="Toggle inspector"
          aria-pressed={inspectorOpen}
          title="Inspector"
        >
          <PanelRight size={14} />
        </button>
      </div>

      <div className="wpc-main">
        <div className="wpc-canvas-wrap">
          <BoardCanvas
            board={activeBoard}
            selection={selection}
            onSelect={handleSelect}
            onOpenSource={(path, line) => void openSource(path, line)}
            onMoveCard={moveCard}
            onConnectPick={handleConnectPick}
            onBackgroundClick={handleBackgroundClick}
            connectMode={connectMode}
            connectFrom={connectFrom}
            viewport={viewport}
            setViewport={setViewport}
            viewportRef={viewportRef}
            searchMatchIds={searchMatchIds}
            cardRects={cardRects}
            onRectsChange={handleRectsChange}
          />
        </div>
        {inspectorOpen && (
          <Inspector
            board={activeBoard}
            selectedCard={selectedCard}
            selectedColumn={selectedColumn}
            selectedConnector={selectedConnector}
            snapshots={meta.snapshots}
            onClose={() => setInspectorOpen(false)}
            onSelect={handleSelect}
            onUpdateCard={updateCard}
            onAcceptUpstream={acceptUpstream}
            onDuplicateCard={duplicateCard}
            onRemoveCard={removeCard}
            onUpdateColumn={updateColumn}
            onDeleteColumn={deleteColumn}
            onAddCard={addCard}
            onUpdateConnector={updateConnector}
            onRemoveConnector={removeConnector}
            onUpdateBoardTitle={updateBoardTitle}
            onAddColumn={addColumn}
            onViewSource={(path, line) => void openSource(path, line)}
          />
        )}
      </div>

      <ProposalDrawer
        open={drawerOpen}
        tab={drawerTab}
        onTabChange={(tab) => {
          setDrawerTab(tab);
          setViewProposalId(null);
          setConfirmApply(false);
          setProposalError(null);
        }}
        onClose={() => setDrawerOpen(false)}
        proposals={proposals}
        viewProposal={viewProposal}
        onViewProposal={(id) => {
          setViewProposalId(id);
          setConfirmApply(false);
          setProposalError(null);
        }}
        form={proposalForm}
        onFormChange={(updater) => setProposalForm(updater)}
        selectedCard={selectedCard}
        pendingCards={pendingCards}
        pendingLinks={pendingLinks}
        removedCount={removed.length}
        busy={proposalBusy}
        error={proposalError}
        isLocalWorkspace={meta.source === "local"}
        applying={applying}
        confirmApply={confirmApply}
        onConfirmApply={setConfirmApply}
        onSubmit={(event) => void handleProposalSubmit(event)}
        onApply={() => void handleApply()}
        onDownloadPatch={(id) => void downloadPatchAction(id)}
        onViewSource={(path) => void openSource(path)}
        saveBusy={saveState === "saving"}
      />

      <SourceModal state={sourceModal} onClose={closeSource} />
    </div>
  );
}

export default WorkspacePage;
