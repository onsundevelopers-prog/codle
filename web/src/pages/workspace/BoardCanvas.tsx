import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Dispatch, MouseEvent, PointerEvent as ReactPointerEvent, RefObject, SetStateAction } from "react";
import { Check, Lock } from "lucide-react";
import {
  CARD_TYPE_LABELS,
  cardFilePath,
  cardLine,
  syncStateLabel,
  type Board,
  type Card,
  type Connector,
} from "@/lib/workspaces";
import {
  clamp,
  edgeGeometry,
  syncTone,
  type Rect,
  type Selection,
  type Viewport,
} from "@/pages/workspace/helpers";

type DragHint = { cardId: string; columnId: string; index: number };

type DragState = {
  cardId: string;
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
};

type BoardCanvasProps = {
  board: Board | null;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onOpenSource: (path: string, line?: number) => void;
  onMoveCard: (cardId: string, columnId: string, index: number) => void;
  onConnectPick: (cardId: string) => void;
  onBackgroundClick: () => void;
  connectMode: boolean;
  connectFrom: string | null;
  viewport: Viewport;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  viewportRef: RefObject<HTMLDivElement | null>;
  searchMatchIds: Set<string> | null;
  cardRects: Record<string, Rect>;
  onRectsChange: (rects: Record<string, Rect>) => void;
};

function sameRects(a: Record<string, Rect>, b: Record<string, Rect>): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    const left = a[key];
    const right = b[key];
    if (!right) return false;
    if (
      Math.abs(left.x - right.x) > 0.6 ||
      Math.abs(left.y - right.y) > 0.6 ||
      Math.abs(left.w - right.w) > 0.6 ||
      Math.abs(left.h - right.h) > 0.6
    ) {
      return false;
    }
  }
  return true;
}

export function BoardCanvas({
  board,
  selection,
  onSelect,
  onOpenSource,
  onMoveCard,
  onConnectPick,
  onBackgroundClick,
  connectMode,
  connectFrom,
  viewport,
  setViewport,
  viewportRef,
  searchMatchIds,
  cardRects,
  onRectsChange,
}: BoardCanvasProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const rectsRef = useRef<Record<string, Rect>>({});
  const [panning, setPanning] = useState(false);
  const panRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const hintRef = useRef<DragHint | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragHint, setDragHint] = useState<DragHint | null>(null);

  const measure = useCallback(() => {
    const content = contentRef.current;
    if (!content) return;
    const contentRect = content.getBoundingClientRect();
    const next: Record<string, Rect> = {};
    cardRefs.current.forEach((el, id) => {
      if (!el.isConnected) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      next[id] = {
        x: (rect.left - contentRect.left) / viewport.zoom,
        y: (rect.top - contentRect.top) / viewport.zoom,
        w: rect.width / viewport.zoom,
        h: rect.height / viewport.zoom,
      };
    });
    if (!sameRects(rectsRef.current, next)) {
      rectsRef.current = next;
      onRectsChange(next);
    }
  }, [viewport.zoom, onRectsChange]);

  useLayoutEffect(() => {
    measure();
  });

  useEffect(() => {
    const content = contentRef.current;
    if (!content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(content);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, board?.id]);

  // Ctrl/Cmd + wheel zooms at the pointer. A plain wheel pans the board.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".wpc-inspector, .wpc-drawer, .wpc-modal")) return;
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const rect = el.getBoundingClientRect();
        const px = event.clientX - rect.left;
        const py = event.clientY - rect.top;
        const factor = Math.exp(-event.deltaY * 0.0015);
        setViewport((current) => {
          const zoom = clamp(current.zoom * factor, 0.25, 2);
          const worldX = (px - current.x) / current.zoom;
          const worldY = (py - current.y) / current.zoom;
          return { zoom, x: px - worldX * zoom, y: py - worldY * zoom };
        });
      } else {
        setViewport((current) => ({
          ...current,
          x: current.x - event.deltaX,
          y: current.y - event.deltaY,
        }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [viewportRef, setViewport]);

  useEffect(() => {
    if (!draggingId) return;
    const handleMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 4) {
        drag.moved = true;
      }
      if (!drag.moved) return;
      if (!board || !contentRef.current || board.columns.length === 0) return;
      const columns = [...board.columns].sort((a, b) => a.position - b.position);
      const rect = contentRef.current.getBoundingClientRect();
      const cx = (event.clientX - rect.left) / viewport.zoom;
      const cy = (event.clientY - rect.top) / viewport.zoom;
      let colIndex = 0;
      let best = Number.POSITIVE_INFINITY;
      columns.forEach((_, index) => {
        const distance = Math.abs(cx - (32 + index * 304 + 140));
        if (distance < best) {
          best = distance;
          colIndex = index;
        }
      });
      const targetCol = columns[colIndex];
      const otherCards = board.cards
        .filter((card) => card.column_id === targetCol.id && card.id !== drag.cardId)
        .sort((a, b) => a.position - b.position);
      let index = otherCards.length;
      for (let i = 0; i < otherCards.length; i += 1) {
        const r = rectsRef.current[otherCards[i].id];
        if (r && cy < r.y + r.h / 2) {
          index = i;
          break;
        }
      }
      const hint: DragHint = { cardId: drag.cardId, columnId: targetCol.id, index };
      const previous = hintRef.current;
      if (
        !previous ||
        previous.columnId !== hint.columnId ||
        previous.index !== hint.index ||
        previous.cardId !== hint.cardId
      ) {
        hintRef.current = hint;
        setDragHint(hint);
      }
    };
    const finish = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const hint = hintRef.current;
      dragRef.current = null;
      hintRef.current = null;
      setDragHint(null);
      setDraggingId(null);
      if (drag.moved && hint) onMoveCard(hint.cardId, hint.columnId, hint.index);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, [draggingId, board, viewport.zoom, onMoveCard]);

  function onViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    const isBackground = target === event.currentTarget || target.dataset.canvasBg === "true";
    if (event.button === 1 || (event.button === 0 && isBackground)) {
      event.preventDefault();
      panRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: viewport.x,
        originY: viewport.y,
      };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Capture is a nice-to-have; window pan still works without it.
      }
      setPanning(true);
      if (event.button === 0) onBackgroundClick();
    }
  }

  function onViewportPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    setViewport((current) => ({
      ...current,
      x: pan.originX + (event.clientX - pan.startX),
      y: pan.originY + (event.clientY - pan.startY),
    }));
  }

  function onViewportPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    panRef.current = null;
    setPanning(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Already released.
    }
  }

  function onCardPointerDown(event: ReactPointerEvent<HTMLDivElement>, card: Card) {
    if (event.button !== 0 || connectMode) return;
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, textarea, select")) return;
    dragRef.current = {
      cardId: card.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    hintRef.current = null;
    setDragHint(null);
    setDraggingId(card.id);
  }

  function onCardClick(event: MouseEvent<HTMLDivElement>, card: Card) {
    event.stopPropagation();
    if (connectMode) {
      onConnectPick(card.id);
      return;
    }
    onSelect({ kind: "card", id: card.id });
  }

  function onCardDoubleClick(event: MouseEvent<HTMLDivElement>, card: Card) {
    if (connectMode) return;
    event.stopPropagation();
    const path = cardFilePath(card);
    if (path) onOpenSource(path, cardLine(card));
  }

  const columns = board ? [...board.columns].sort((a, b) => a.position - b.position) : [];
  const contentWidth = Math.max(1100, 32 + Math.max(1, columns.length) * 304 + 8);
  const maxBottom = Object.values(cardRects).reduce((max, rect) => Math.max(max, rect.y + rect.h), 0);
  const contentHeight = Math.max(760, maxBottom + 80);

  const edges: { conn: Connector; geometry: { d: string; lx: number; ly: number } }[] = [];
  for (const conn of board?.connectors ?? []) {
    const from = cardRects[conn.from];
    const to = cardRects[conn.to];
    if (!from || !to) continue;
    edges.push({ conn, geometry: edgeGeometry(from, to) });
  }

  return (
    <div
      ref={viewportRef}
      className={`wpc-viewport${panning ? " is-panning" : ""}${draggingId ? " is-dragging" : ""}${
        connectMode ? " is-connecting" : ""
      }`}
      onPointerDown={onViewportPointerDown}
      onPointerMove={onViewportPointerMove}
      onPointerUp={onViewportPointerUp}
      onPointerCancel={onViewportPointerUp}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target === event.currentTarget || target.dataset.canvasBg === "true") onBackgroundClick();
      }}
    >
      <div className="wpc-canvas-bg" data-canvas-bg="true" aria-hidden="true" />
      {board && columns.length === 0 && (
        <div className="wpc-canvas-empty">
          <p>This board has no columns yet. Use the Column button in the toolbar to add one.</p>
        </div>
      )}
      {board && (
        <div
          ref={contentRef}
          className="wpc-content"
          style={{
            width: contentWidth,
            height: contentHeight,
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
          }}
        >
          <svg className="wpc-edges" width={contentWidth} height={contentHeight} aria-hidden="true">
            <defs>
              <marker
                id="wpc-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" className="wpc-arrow-head" />
              </marker>
              <marker
                id="wpc-arrow-sel"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" className="wpc-arrow-head is-sel" />
              </marker>
            </defs>
            {edges.map(({ conn, geometry }) => {
              const isSelected = selection?.kind === "connector" && selection.id === conn.id;
              const isIncident =
                selection?.kind === "card" && (selection.id === conn.from || selection.id === conn.to);
              const classes = `wpc-edge${isSelected ? " is-selected" : ""}${isIncident ? " is-incident" : ""}${
                conn.generated ? " is-generated" : " is-user"
              }`;
              return (
                <g key={conn.id} className={classes}>
                  <path
                    className="wpc-edge-line"
                    d={geometry.d}
                    markerEnd={`url(#${isSelected ? "wpc-arrow-sel" : "wpc-arrow"})`}
                    strokeDasharray={conn.style === "dashed" ? "6 5" : undefined}
                  />
                  <path
                    className="wpc-edge-hit"
                    d={geometry.d}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect({ kind: "connector", id: conn.id });
                    }}
                  />
                  {(conn.label || isSelected) && (
                    <text
                      className="wpc-edge-label"
                      x={geometry.lx}
                      y={geometry.ly}
                      textAnchor="middle"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect({ kind: "connector", id: conn.id });
                      }}
                    >
                      {conn.label || "link"}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {columns.map((column, columnIndex) => {
            const colCards = board.cards
              .filter((card) => card.column_id === column.id)
              .sort((a, b) => a.position - b.position);
            let dropBeforeId: string | "__end__" | null = null;
            if (dragHint && dragHint.columnId === column.id) {
              const others = colCards.filter((card) => card.id !== dragHint.cardId);
              dropBeforeId = dragHint.index >= others.length ? "__end__" : others[dragHint.index]?.id ?? "__end__";
            }
            const isSelected = selection?.kind === "column" && selection.id === column.id;
            return (
              <div
                key={column.id}
                className={`wpc-column${isSelected ? " is-selected" : ""}`}
                style={{ left: 32 + columnIndex * 304, top: 24 }}
                data-column-id={column.id}
              >
                <button
                  type="button"
                  className="wpc-column-head"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelect({ kind: "column", id: column.id });
                  }}
                  aria-label={`Column ${column.title}, ${colCards.length} cards`}
                >
                  <span
                    className="wpc-col-dot"
                    style={{ background: column.color || "#00C16A" }}
                    aria-hidden="true"
                  />
                  <span className="wpc-col-title">{column.title}</span>
                  <span className="wpc-col-count">{colCards.length}</span>
                </button>
                <div className="wpc-column-cards">
                  {dropBeforeId === "__end__" && colCards.length === 0 && <div className="wpc-drop-line" />}
                  {colCards.map((card) => {
                    const isMatch = searchMatchIds ? searchMatchIds.has(card.id) : false;
                    const isDim = searchMatchIds ? !isMatch : false;
                    const isPicked = selection?.kind === "card" && selection.id === card.id;
                    const classes = [
                      "wpc-card",
                      `wpc-card--${card.type}`,
                      isPicked ? "is-selected" : "",
                      card.missing ? "is-missing" : "",
                      card.done ? "is-done" : "",
                      draggingId === card.id ? "is-dragging" : "",
                      connectFrom === card.id ? "is-connect-from" : "",
                      connectMode ? "is-connectable" : "",
                      isMatch ? "is-match" : "",
                      isDim ? "is-dim" : "",
                    ]
                      .filter(Boolean)
                      .join(" ");
                    return (
                      <Fragment key={card.id}>
                        {dropBeforeId === card.id && <div className="wpc-drop-line" />}
                        <div
                          ref={(el) => {
                            if (el) cardRefs.current.set(card.id, el);
                            else cardRefs.current.delete(card.id);
                          }}
                          className={classes}
                          style={card.color ? { borderLeftColor: card.color } : undefined}
                          role="button"
                          tabIndex={0}
                          aria-label={`${CARD_TYPE_LABELS[card.type] ?? card.type}: ${card.title}`}
                          aria-pressed={isPicked}
                          data-state={card.missing ? "out_of_sync" : card.sync_state ?? "in_sync"}
                          onPointerDown={(event) => onCardPointerDown(event, card)}
                          onClick={(event) => onCardClick(event, card)}
                          onDoubleClick={(event) => onCardDoubleClick(event, card)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              event.stopPropagation();
                              if (connectMode) onConnectPick(card.id);
                              else onSelect({ kind: "card", id: card.id });
                              return;
                            }
                            if (event.key === "Delete" || event.key === "Backspace") {
                              event.stopPropagation();
                            }
                          }}
                        >
                          <div className="wpc-card-top">
                            <span className="wpc-type">{CARD_TYPE_LABELS[card.type] ?? card.type}</span>
                            <span className="wpc-card-icons">
                              {card.protected && <Lock size={11} aria-label="Protected" />}
                              {card.done && <Check size={11} aria-label="Done" />}
                            </span>
                          </div>
                          <p className="wpc-card-title">{card.title || "Untitled"}</p>
                          {card.body && <p className="wpc-card-body">{card.body}</p>}
                          <div className="wpc-card-foot">
                            <span
                              className={`wpc-dot wpc-dot--${syncTone(card.sync_state, card.missing)}`}
                              aria-hidden="true"
                            />
                            <span className="wpc-card-state">
                              {card.missing ? "Missing file" : syncStateLabel(card.sync_state)}
                            </span>
                          </div>
                        </div>
                      </Fragment>
                    );
                  })}
                  {dropBeforeId === "__end__" && colCards.length > 0 && <div className="wpc-drop-line" />}
                  {colCards.length === 0 && !dropBeforeId && <div className="wpc-col-empty">No cards</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {connectMode && (
        <div className="wpc-canvas-hint" role="status">
          {connectFrom ? "Now pick the second card." : "Pick the first card to link."} Press Esc to cancel.
        </div>
      )}
    </div>
  );
}
