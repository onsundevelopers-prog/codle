"""Entry point for the packaged Codle local core (PyInstaller)."""

from __future__ import annotations

import os
import sys

import uvicorn

if __name__ == "__main__":
    # A windowed PyInstaller build has no console streams. Uvicorn's logging
    # expects them, so give it a harmless sink instead of crashing.
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w")
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w")
    port = int(os.environ.get("CODLE_PORT", "8765"))
    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=port,
        log_level="warning",
        access_log=False,
    )
