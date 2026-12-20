import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, errorMessage } from "@/lib/api";
import { desktopSession } from "@/lib/desktop";
import {
  applyProposal as applyProposalApi,
  createProposal as createProposalApi,
  deleteWorkspace as deleteWorkspaceApi,
  downloadProposalPatch,
  getProposals,
  getSource,
  getWorkspace,
  rescanWorkspace as rescanWorkspaceApi,
  saveWorkspace,
  type ApplyResult,
  type Board,
  type Card,
  type Column,
  type Connector,
  type Proposal,
  type RemovedItem,
  type RescanResult,
  type SourceFile,
  type Workspace,
  type WorkspaceSnapshot,
  type WorkspaceStats,
} from "@/lib/workspaces";
import {
  PENDING_CARD_STATES,
  cardUpstream,
  clone,
  firstBoardId,
  newId,
  type ProposalIntent,
  type SaveState,
  type Selection,
  type Snapshot,
} from "@/pages/workspace/helpers";

export type SourceModalState = {
  path: string;
  line?: number;
  loading: boolean;
  data?: SourceFile;
  error?: string;
} | null;

export type WorkspaceMeta = {
  name: string;
  source: string;
  owner: string;
  repo: string;
  ref: string | null;
  root_path: string | null;
  stats?: WorkspaceStats;
  frameworks: string[];
  snapshots: WorkspaceSnapshot[];
  created_at?: string;
  updated_at?: string;
  scan_id?: string | null;
};

const EMPTY_META: WorkspaceMeta = {
  name: "Map",
  source: "github",
  owner: "",
  repo: "",
  ref: null,
  root_path: null,
  frameworks: [],
  snapshots: [],
};

export function useWorkspaceEditor(token: string | undefined, workspaceId: string) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [meta, setMeta] = useState<WorkspaceMeta>(EMPTY_META);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [removed, setRemoved] = useState<RemovedItem[]>([]);
  const [version, setVersion] = useState(1);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rescanning, setRescanning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [activeBoardId, setActiveBoardId] = useState("");
  const [selection, setSelection] = useState<Selection>(null);
  const [sourceModal, setSourceModal] = useState<SourceModalState>(null);
  const [proposalBusy, setProposalBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [proposalError, setProposalError] = useState<string | null>(null);

  const latestRef = useRef<Snapshot>({ boards: [], removed: [] });
  const versionRef = useRef(1);
  const dirtyRef = useRef(false);
  const conflictRef = useRef(false);
  const epochRef = useRef(0);
  const changeSeqRef = useRef(0);
  const undoRef = useRef<Snapshot[]>([]);
  const redoRef = useRef<Snapshot[]>([]);
  const saveLockRef = useRef<Promise<Workspace | null>>(Promise.resolve(null));
  const latestErrorRef = useRef<string | null>(null);

  const adoptWorkspace = useCallback((ws: Workspace) => {
    const doc = ws.document ?? { boards: [] };
    const next: Snapshot = {
      boards: clone(doc.boards ?? []),
      removed: clone(doc.removed ?? []),
    };
    epochRef.current += 1;
    latestRef.current = next;
    versionRef.current = ws.version;
    dirtyRef.current = false;
    conflictRef.current = false;
    changeSeqRef.current += 1;
    undoRef.current = [];
    redoRef.current = [];
    setUndoCount(0);
    setRedoCount(0);
    setBoards(next.boards);
    setRemoved(next.removed);
    setVersion(ws.version);
    setProposals(ws.proposals ?? []);
    setMeta({
      name: ws.name,
      source: ws.source,
      owner: ws.owner ?? "",
      repo: ws.repo ?? "",
      ref: ws.ref ?? null,
      root_path: ws.root_path ?? null,
      stats: ws.stats,
      frameworks: ws.frameworks ?? [],
      snapshots: ws.snapshots ?? [],
      created_at: ws.created_at,
      updated_at: ws.updated_at,
      scan_id: ws.scan_id ?? null,
    });
    setSaveState("saved");
    setSaveError(null);
    setConflict(null);
    latestErrorRef.current = null;
    setActiveBoardId((prev) => (next.boards.some((b) => b.id === prev) ? prev : firstBoardId(next.boards)));
    setSelection((prev) => {
      if (!prev) return prev;
      const found = next.boards.some((board) => {
        if (prev.kind === "card") return board.cards.some((c) => c.id === prev.id);
        if (prev.kind === "column") return board.columns.some((c) => c.id === prev.id);
        return board.connectors.some((c) => c.id === prev.id);
      });
      return found ? prev : null;
    });
  }, []);

  const loadWorkspace = useCallback(
    async (spinner: boolean) => {
      if (!token || !workspaceId) return;
      if (spinner) setLoading(true);
      setLoadError(null);
      try {
        const ws = await getWorkspace(token, workspaceId);
        adoptWorkspace(ws);
        setNotice(null);
        setActionError(null);
        setProposalError(null);
      } catch (err) {
        setLoadError(errorMessage(err, "The map could not be loaded."));
      } finally {
        setLoading(false);
      }
    },
    [token, workspaceId, adoptWorkspace]
  );

  useEffect(() => {
    void loadWorkspace(true);
  }, [loadWorkspace]);

  const markDirty = useCallback(() => {
    changeSeqRef.current += 1;
    dirtyRef.current = true;
    setSaveState("dirty");
  }, []);

  const commit = useCallback(
    (next: Snapshot, pushHistory = true) => {
      if (pushHistory) {
        undoRef.current = [...undoRef.current.slice(-49), clone(latestRef.current)];
        redoRef.current = [];
        setUndoCount(undoRef.current.length);
        setRedoCount(0);
      }
      latestRef.current = next;
      setBoards(next.boards);
      setRemoved(next.removed);
      markDirty();
    },
    [markDirty]
  );

  const mutateDoc = (updater: (draft: Snapshot) => void, pushHistory = true) => {
    const draft = clone(latestRef.current);
    updater(draft);
    commit(draft, pushHistory);
  };

  const mutateBoards = (updater: (draftBoards: Board[]) => void, pushHistory = true) => {
    const draft = clone(latestRef.current);
    updater(draft.boards);
    commit(draft, pushHistory);
  };

  function undo() {
    const previous = undoRef.current.pop();
    if (!previous) return;
    redoRef.current.push(clone(latestRef.current));
    latestRef.current = previous;
    setBoards(previous.boards);
    setRemoved(previous.removed);
    setUndoCount(undoRef.current.length);
    setRedoCount(redoRef.current.length);
    markDirty();
  }

  function redo() {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(clone(latestRef.current));
    latestRef.current = next;
    setBoards(next.boards);
    setRemoved(next.removed);
    setUndoCount(undoRef.current.length);
    setRedoCount(redoRef.current.length);
    markDirty();
  }

  const runSave = useCallback(
    (force = false): Promise<Workspace | null> => {
      const task = saveLockRef.current.then(async (): Promise<Workspace | null> => {
        if (!token || !workspaceId || conflictRef.current) return null;
        if (!force && !dirtyRef.current) return null;
        const epoch = epochRef.current;
        const snapshot = latestRef.current;
        const seq = changeSeqRef.current;
        const expected = versionRef.current;
        setSaveState("saving");
        setSaveError(null);
        try {
          const updated = await saveWorkspace(token, workspaceId, {
            expected_version: expected,
            title: null,
            boards: snapshot.boards,
            removed: snapshot.removed,
          });
          if (epochRef.current !== epoch) return updated;
          versionRef.current = updated.version;
          setVersion(updated.version);
          setProposals(updated.proposals ?? []);
          setMeta((prev) => ({
            ...prev,
            snapshots: updated.snapshots ?? prev.snapshots,
            updated_at: updated.updated_at ?? prev.updated_at,
          }));
          if (changeSeqRef.current === seq) {
            dirtyRef.current = false;
            setSaveState("saved");
          } else {
            dirtyRef.current = true;
            setSaveState("dirty");
          }
          return updated;
        } catch (err) {
          if (epochRef.current !== epoch) return null;
          const message = errorMessage(err, "The map could not be saved.");
          latestErrorRef.current = message;
          if (err instanceof ApiError && err.status === 409) {
            conflictRef.current = true;
            setConflict(message);
          }
          setSaveError(message);
          setSaveState("error");
          return null;
        }
      });
      saveLockRef.current = task.catch(() => null);
      return task;
    },
    [token, workspaceId]
  );

  useEffect(() => {
    if (saveState !== "dirty" || conflict) return;
    const timer = window.setTimeout(() => {
      void runSave(false);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [saveState, boards, removed, conflict, runSave]);

  async function flushSave(): Promise<boolean> {
    if (conflictRef.current) {
      latestErrorRef.current = "The map has a version conflict. Reload the latest map first.";
      return false;
    }
    if (!dirtyRef.current) return true;
    const saved = await runSave(true);
    return Boolean(saved);
  }

  async function reloadLatest() {
    setLoading(true);
    await loadWorkspace(false);
  }

  async function rescan() {
    if (!token || rescanning) return;
    setActionError(null);
    setNotice(null);
    if (!(await flushSave())) {
      setActionError(latestErrorRef.current ?? "Save the map before you rescan.");
      return;
    }
    setRescanning(true);
    const seqBefore = changeSeqRef.current;
    try {
      const resp: RescanResult = await rescanWorkspaceApi(token, workspaceId);
      const summary = resp.rescan;
      if (changeSeqRef.current === seqBefore) {
        adoptWorkspace(resp.workspace);
      } else {
        setProposals(resp.workspace.proposals ?? []);
        versionRef.current = Math.max(versionRef.current, resp.workspace.version);
        dirtyRef.current = true;
        setSaveState("dirty");
      }
      setNotice(
        `Rescan complete: ${summary.added_cards} added, ${summary.updated_cards} updated, ${summary.missing_cards} missing, ${summary.conflicts} conflict(s), ${summary.restored_cards} restored. ${summary.user_cards_kept} user card(s) kept.`
      );
    } catch (err) {
      setActionError(errorMessage(err, "The rescan failed."));
    } finally {
      setRescanning(false);
    }
  }

  async function deleteMap() {
    if (!token || deleting) return;
    const confirmed = window.confirm(
      meta.source === "local"
        ? "Delete this map? The files in your folder are not changed. This cannot be undone."
        : "Delete this map for your account? The files in the repository are not changed. This cannot be undone."
    );
    if (!confirmed) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteWorkspaceApi(token, workspaceId);
      const desktop = desktopSession();
      if (desktop?.token) {
        if (desktop.close) {
          await desktop.close();
          return;
        }
        window.location.replace("/");
        return;
      }
      if (meta.source === "local") {
        window.location.replace("/");
        return;
      }
      navigate("/dashboard");
    } catch (err) {
      setActionError(errorMessage(err, "The map could not be deleted."));
      setDeleting(false);
    }
  }

  async function openSource(path: string, line?: number) {
    if (!token) return;
    setSourceModal({ path, line, loading: true });
    try {
      const data = await getSource(token, workspaceId, path, line);
      setSourceModal((current) => (current && current.path === path ? { path, line, loading: false, data } : current));
    } catch (err) {
      setSourceModal((current) =>
        current && current.path === path
          ? { path, line, loading: false, error: errorMessage(err, "The file could not be loaded.") }
          : current
      );
    }
  }

  function closeSource() {
    setSourceModal(null);
  }

  // -------------------------------------------------------------------------
  // Card, column, link and board edits
  // -------------------------------------------------------------------------

  function updateCard(cardId: string, patch: Partial<Card>, markEdited = false) {
    mutateBoards((draft) => {
      const board = draft.find((b) => b.id === activeBoardId) ?? draft.find((b) => b.cards.some((c) => c.id === cardId));
      if (!board) return;
      const card = board.cards.find((c) => c.id === cardId);
      if (!card) return;
      Object.assign(card, patch, { updated_at: new Date().toISOString() });
      if (markEdited) {
        if (card.generated) {
          card.edited = true;
          if (card.missing) card.sync_state = "out_of_sync";
          else if (card.sync_state !== "out_of_sync") card.sync_state = "visual_only";
        } else if (card.sync_state === "implemented") {
          card.sync_state = "visual_only";
        }
      }
    });
  }

  function acceptUpstream(cardId: string) {
    mutateBoards((draft) => {
      const board = draft.find((b) => b.id === activeBoardId) ?? draft.find((b) => b.cards.some((c) => c.id === cardId));
      const card = board?.cards.find((c) => c.id === cardId);
      if (!board || !card) return;
      const upstream = cardUpstream(card);
      if (!upstream) return;
      const meta = card.meta ?? {};
      const nextMeta: Record<string, unknown> = { ...(upstream.meta ?? {}) };
      if (upstream.signature) nextMeta.base_signature = upstream.signature;
      for (const key of ["last_proposal", "applied_proposal", "applied_at"]) {
        if (key in meta) nextMeta[key] = meta[key];
      }
      card.title = upstream.title ?? card.title;
      card.body = upstream.body ?? card.body;
      card.type = upstream.type ?? card.type;
      card.meta = nextMeta;
      card.edited = false;
      card.missing = false;
      card.sync_state = "in_sync";
      card.updated_at = new Date().toISOString();
    });
  }

  function addCard(columnId?: string) {
    const board = boards.find((b) => b.id === activeBoardId);
    if (!board) return;
    const selectedColumnId = selection?.kind === "column" ? selection.id : null;
    const selectedCard = selection?.kind === "card" ? board.cards.find((c) => c.id === selection.id) : undefined;
    const wanted =
      columnId ??
      selectedCard?.column_id ??
      selectedColumnId ??
      [...board.columns].sort((a, b) => a.position - b.position)[0]?.id;
    const targetColumn = board.columns.find((c) => c.id === wanted);
    if (!targetColumn) return;
    const id = newId("card");
    const now = new Date().toISOString();
    mutateBoards((draft) => {
      const target = draft.find((b) => b.id === board.id);
      if (!target) return;
      const maxPos = target.cards
        .filter((c) => c.column_id === targetColumn.id)
        .reduce((max, c) => Math.max(max, c.position), -1);
      target.cards.push({
        id,
        column_id: targetColumn.id,
        type: "note",
        title: "New note",
        body: "",
        meta: {},
        source_key: null,
        generated: false,
        edited: false,
        protected: false,
        missing: false,
        color: null,
        sync_state: "visual_only",
        done: false,
        position: maxPos + 1,
        created_at: now,
        updated_at: now,
      });
    });
    setSelection({ kind: "card", id });
  }

  function duplicateCard(cardId: string) {
    const board = boards.find((b) => b.id === activeBoardId);
    const card = board?.cards.find((c) => c.id === cardId);
    if (!board || !card) return;
    const id = newId("card");
    const now = new Date().toISOString();
    mutateBoards((draft) => {
      const target = draft.find((b) => b.id === board.id);
      if (!target) return;
      const maxPos = target.cards
        .filter((c) => c.column_id === card.column_id)
        .reduce((max, c) => Math.max(max, c.position), -1);
      const meta: Record<string, unknown> = { ...(card.meta ?? {}) };
      for (const key of ["base_signature", "source_changed", "upstream", "last_proposal", "applied_proposal", "applied_at"]) {
        delete meta[key];
      }
      target.cards.push({
        ...card,
        id,
        title: `${card.title} copy`.slice(0, 160),
        meta,
        source_key: null,
        generated: false,
        edited: false,
        protected: false,
        missing: false,
        sync_state: "visual_only",
        done: false,
        position: maxPos + 1,
        created_at: now,
        updated_at: now,
      });
    });
    setSelection({ kind: "card", id });
  }

  function removeCard(cardId: string) {
    mutateDoc((draft) => {
      const board = draft.boards.find((b) => b.id === activeBoardId) ?? draft.boards.find((b) => b.cards.some((c) => c.id === cardId));
      if (!board) return;
      const card = board.cards.find((c) => c.id === cardId);
      if (!card) return;
      board.cards = board.cards.filter((c) => c.id !== cardId);
      board.connectors = board.connectors.filter((c) => c.from !== cardId && c.to !== cardId);
      reindexBoard(board);
      if (card.generated && card.source_key && !draft.removed.some((r) => r.source_key === card.source_key)) {
        draft.removed.push({
          kind: "card",
          source_key: card.source_key,
          board_id: board.id,
          title: card.title,
          removed_at: new Date().toISOString(),
        });
      }
    });
    if (selection?.kind === "card" && selection.id === cardId) setSelection(null);
  }

  function addColumn() {
    const board = boards.find((b) => b.id === activeBoardId);
    if (!board) return;
    const id = newId("col");
    mutateBoards((draft) => {
      const target = draft.find((b) => b.id === board.id);
      if (!target) return;
      const maxPos = target.columns.reduce((max, c) => Math.max(max, c.position), -1);
      target.columns.push({ id, title: "New column", position: maxPos + 1, color: "#00C16A" });
    });
    setSelection({ kind: "column", id });
  }

  function updateColumn(columnId: string, patch: Partial<Column>) {
    mutateBoards((draft) => {
      const board = draft.find((b) => b.id === activeBoardId);
      const column = board?.columns.find((c) => c.id === columnId);
      if (column) Object.assign(column, patch);
    });
  }

  function deleteColumn(columnId: string) {
    const board = boards.find((b) => b.id === activeBoardId);
    if (!board) return;
    if (board.columns.length <= 1) {
      setActionError("A board needs at least one column.");
      return;
    }
    const column = board.columns.find((c) => c.id === columnId);
    if (!column) return;
    const cardCount = board.cards.filter((c) => c.column_id === columnId).length;
    const confirmed = window.confirm(
      `Delete column "${column.title}" and its ${cardCount} card${cardCount === 1 ? "" : "s"}? The code files are not changed.`
    );
    if (!confirmed) return;
    mutateDoc((draft) => {
      const target = draft.boards.find((b) => b.id === board.id);
      if (!target) return;
      const removedCardIds = new Set(target.cards.filter((c) => c.column_id === columnId).map((c) => c.id));
      for (const card of target.cards) {
        if (removedCardIds.has(card.id) && card.generated && card.source_key) {
          if (!draft.removed.some((r) => r.source_key === card.source_key)) {
            draft.removed.push({
              kind: "card",
              source_key: card.source_key,
              board_id: target.id,
              title: card.title,
              removed_at: new Date().toISOString(),
            });
          }
        }
      }
      target.columns = target.columns.filter((c) => c.id !== columnId);
      target.cards = target.cards.filter((c) => !removedCardIds.has(c.id));
      target.connectors = target.connectors.filter((c) => !removedCardIds.has(c.from) && !removedCardIds.has(c.to));
    });
    if (selection?.kind === "column" && selection.id === columnId) setSelection(null);
  }

  function addConnector(fromId: string, toId: string) {
    const board = boards.find((b) => b.id === activeBoardId);
    if (!board || fromId === toId) return;
    if (board.connectors.some((c) => c.from === fromId && c.to === toId)) {
      setActionError("These cards are already linked in that direction.");
      return;
    }
    const id = newId("conn");
    mutateBoards((draft) => {
      const target = draft.find((b) => b.id === board.id);
      if (!target) return;
      target.connectors.push({
        id,
        from: fromId,
        to: toId,
        label: "",
        style: "dashed",
        generated: false,
        source_key: null,
        applied_at: null,
      });
    });
    setSelection({ kind: "connector", id });
    setActionError(null);
  }

  function updateConnector(connectorId: string, patch: Partial<Connector>) {
    mutateBoards((draft) => {
      const board = draft.find((b) => b.id === activeBoardId);
      const connector = board?.connectors.find((c) => c.id === connectorId);
      if (connector && !connector.generated) {
        Object.assign(connector, patch);
        connector.applied_at = null;
      }
    });
  }

  function removeConnector(connectorId: string) {
    mutateBoards((draft) => {
      const board = draft.find((b) => b.id === activeBoardId);
      if (!board) return;
      board.connectors = board.connectors.filter((c) => c.id !== connectorId || Boolean(c.generated));
    });
    if (selection?.kind === "connector" && selection.id === connectorId) setSelection(null);
  }

  function moveCard(cardId: string, targetColumnId: string, targetIndex: number) {
    mutateBoards((draft) => {
      const board = draft.find((b) => b.id === activeBoardId);
      if (!board) return;
      const card = board.cards.find((c) => c.id === cardId);
      if (!card) return;
      if (!board.columns.some((c) => c.id === targetColumnId)) return;
      const sourceColumnId = card.column_id;
      const others = board.cards
        .filter((c) => c.column_id === targetColumnId && c.id !== cardId)
        .sort((a, b) => a.position - b.position);
      const insertAt = Math.min(Math.max(0, targetIndex), others.length);
      card.column_id = targetColumnId;
      card.updated_at = new Date().toISOString();
      others.splice(insertAt, 0, card);
      others.forEach((c, index) => {
        c.position = index;
      });
      if (sourceColumnId !== targetColumnId) {
        board.cards
          .filter((c) => c.column_id === sourceColumnId && c.id !== cardId)
          .sort((a, b) => a.position - b.position)
          .forEach((c, index) => {
            c.position = index;
          });
      }
    });
  }

  function addBoard() {
    const id = newId("board");
    const now = new Date().toISOString();
    const board: Board = {
      id,
      template: "custom",
      title: "New board",
      description: "Your own board. Cards and columns here never touch code.",
      position: latestRef.current.boards.reduce((max, b) => Math.max(max, b.position), -1) + 1,
      columns: [{ id: newId("col"), title: "Notes", position: 0, color: "#00C16A" }],
      cards: [],
      connectors: [],
      created_at: now,
      updated_at: now,
    };
    mutateBoards((draft) => {
      draft.push(board);
    });
    setActiveBoardId(id);
    setSelection(null);
  }

  function updateBoardTitle(boardId: string, title: string) {
    mutateBoards((draft) => {
      const board = draft.find((b) => b.id === boardId);
      if (board) board.title = title;
    });
  }

  // -------------------------------------------------------------------------
  // Proposals
  // -------------------------------------------------------------------------

  async function generateProposal(input: {
    intent: ProposalIntent;
    title: string;
    description: string;
    cardIds: string[];
  }): Promise<Proposal | null> {
    if (!token) return null;
    setProposalError(null);
    if (!(await flushSave())) {
      setProposalError(latestErrorRef.current ?? "The map could not be saved before the proposal.");
      return null;
    }
    setProposalBusy(true);
    const seqBefore = changeSeqRef.current;
    try {
      const resp = await createProposalApi(token, workspaceId, {
        title: input.title.trim(),
        intent: input.intent,
        description: input.description.trim(),
        card_ids: input.cardIds,
      });
      if (changeSeqRef.current === seqBefore) {
        adoptWorkspace(resp.workspace);
      } else {
        setProposals((prev) => [resp.proposal, ...prev.filter((p) => p.id !== resp.proposal.id)]);
        versionRef.current = Math.max(versionRef.current, resp.workspace.version);
        dirtyRef.current = true;
        setSaveState("dirty");
      }
      return resp.proposal;
    } catch (err) {
      setProposalError(errorMessage(err, "The proposal could not be generated."));
      return null;
    } finally {
      setProposalBusy(false);
    }
  }

  async function applyProposalAction(proposalId: string): Promise<ApplyResult | null> {
    if (!token) return null;
    setProposalError(null);
    if (!(await flushSave())) {
      setProposalError(latestErrorRef.current ?? "The map could not be saved before apply.");
      return null;
    }
    setApplying(true);
    const seqBefore = changeSeqRef.current;
    try {
      const resp = await applyProposalApi(token, workspaceId, proposalId, true);
      if (changeSeqRef.current === seqBefore) {
        adoptWorkspace(resp.workspace);
      } else {
        setProposals((prev) => [resp.proposal, ...prev.filter((p) => p.id !== resp.proposal.id)]);
        versionRef.current = Math.max(versionRef.current, resp.workspace.version);
        dirtyRef.current = true;
        setSaveState("dirty");
      }
      setActionError(null);
      const warning = resp.graph_warning ? ` Warning: ${resp.graph_warning}` : "";
      setNotice(
        `Applied ${resp.files.length} file${resp.files.length === 1 ? "" : "s"}: ${resp.files.join(", ")}. Backups: ${resp.backups}.${warning}`
      );
      return resp;
    } catch (err) {
      setProposalError(errorMessage(err, "Apply failed."));
      try {
        const fresh = await getProposals(token, workspaceId);
        setProposals(fresh.proposals);
      } catch {
        // Keep the previous list; the error message is already shown.
      }
      return null;
    } finally {
      setApplying(false);
    }
  }

  async function downloadPatchAction(proposalId: string) {
    if (!token) return;
    setProposalError(null);
    try {
      await downloadProposalPatch(token, workspaceId, proposalId);
    } catch (err) {
      setProposalError(errorMessage(err, "The patch could not be downloaded."));
    }
  }

  // Pending map changes for the proposal form hint.
  let pendingCards = 0;
  let pendingLinks = 0;
  for (const board of boards) {
    pendingCards += board.cards.filter(
      (card) =>
        card.sync_state !== "implemented" &&
        (!card.generated ||
          card.edited ||
          card.missing ||
          PENDING_CARD_STATES.has(card.sync_state ?? ""))
    ).length;
    pendingLinks += board.connectors.filter((conn) => !conn.generated && !conn.applied_at).length;
  }

  return {
    loading,
    loadError,
    meta,
    proposals,
    boards,
    removed,
    version,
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
    setProposals,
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
  };
}

function reindexBoard(board: Board) {
  const sortedColumns = [...board.columns].sort((a, b) => a.position - b.position);
  for (const column of sortedColumns) {
    board.cards
      .filter((card) => card.column_id === column.id)
      .sort((a, b) => a.position - b.position)
      .forEach((card, index) => {
        card.position = index;
      });
  }
}
