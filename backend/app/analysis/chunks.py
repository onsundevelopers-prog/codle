"""Hotspot chunking — large files are split into high-signal regions for AI review.

Codle used to send only the first 8k characters, so bugs past that window were invisible.
This module picks security/UI/auth hotspots (plus editor focus lines) and returns
overlapping windows the AI can review in parallel.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

# Lines of context around each hotspot center
WINDOW_BEFORE = 40
WINDOW_AFTER = 80
MAX_CHUNKS = 4
# Skip AI chunking for tiny files — send whole file once
SMALL_FILE_CHARS = 12_000

_HOTSPOT = re.compile(
    r"""(?ix)
    (
      password|passwd|secret|api[_-]?key|token|jwt|auth|oauth|session|
      localStorage|sessionStorage|cookie|csrf|cors|permission|role|admin|
      execute\s*\(|\.query\s*\(|raw\s*\(|innerHTML|dangerouslySetInnerHTML|
      eval\s*\(|pickle|subprocess|shell=True|verify\s*=\s*False|
      md5|sha1|Math\.random|crypto\.random|
      linear-gradient|bg-gradient|rounded-full|StatCard|KpiCard|
      fetch\s*\(|axios|http\.|https\.|XMLHttpRequest|
      upload|multipart|FormData|redirect|href\s*=|
      SQL|SELECT\s+|INSERT\s+|UPDATE\s+|DELETE\s+
    )
    """
)


@dataclass(frozen=True)
class Chunk:
    start_line: int  # 1-based inclusive
    end_line: int  # 1-based inclusive
    text: str
    reason: str


def _centers_from_focus(focus_lines: list[int], line_count: int) -> list[tuple[int, str]]:
    centers: list[tuple[int, str]] = []
    for line in focus_lines:
        if 1 <= line <= line_count:
            centers.append((line, "editor-focus"))
    return centers


def _centers_from_hotspots(lines: list[str]) -> list[tuple[int, str]]:
    centers: list[tuple[int, str]] = []
    for i, line in enumerate(lines, start=1):
        if _HOTSPOT.search(line):
            centers.append((i, "hotspot"))
    return centers


def _merge_centers(centers: list[tuple[int, str]], line_count: int) -> list[tuple[int, str]]:
    """Collapse centers that would produce heavily overlapping windows."""
    if not centers:
        # Even "clean" files: sample start, middle, end so AI still sees the file
        mid = max(1, line_count // 2)
        end = max(1, line_count - WINDOW_AFTER // 2)
        return [(1, "file-start"), (mid, "file-mid"), (end, "file-end")]

    centers = sorted(centers, key=lambda c: c[0])
    merged: list[tuple[int, str]] = []
    min_gap = (WINDOW_BEFORE + WINDOW_AFTER) // 2
    for line, reason in centers:
        if not merged or line - merged[-1][0] >= min_gap:
            merged.append((line, reason))
        elif reason == "editor-focus":
            # Prefer focus over a nearby generic hotspot
            merged[-1] = (line, reason)
    return merged[:MAX_CHUNKS]


def build_chunks(
    content: str,
    focus_lines: list[int] | None = None,
) -> list[Chunk]:
    lines = content.split("\n")
    line_count = len(lines)
    if line_count == 0:
        return []

    if len(content) <= SMALL_FILE_CHARS:
        return [
            Chunk(start_line=1, end_line=line_count, text=content, reason="full-file")
        ]

    centers = _centers_from_focus(focus_lines or [], line_count)
    centers.extend(_centers_from_hotspots(lines))
    centers = _merge_centers(centers, line_count)

    chunks: list[Chunk] = []
    seen_spans: set[tuple[int, int]] = set()
    for center, reason in centers:
        start = max(1, center - WINDOW_BEFORE)
        end = min(line_count, center + WINDOW_AFTER)
        span = (start, end)
        if span in seen_spans:
            continue
        seen_spans.add(span)
        text = "\n".join(lines[start - 1 : end])
        chunks.append(Chunk(start_line=start, end_line=end, text=text, reason=reason))

    return chunks
