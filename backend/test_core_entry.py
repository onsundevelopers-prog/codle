"""Start the packaged-core entry point and prove it listens on CODLE_PORT."""

from __future__ import annotations

import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def main() -> None:
    port = free_port()
    data = tempfile.mkdtemp(prefix="codle-core-entry-")
    env = os.environ.copy()
    env.update(
        {
            "CODLE_ENV": "development",
            "CODLE_LOCAL_MODE": "true",
            "CODLE_LOCAL_TOKEN": "a" * 64,
            "CODLE_SECRET_KEY": "b" * 64,
            "CODLE_PORT": str(port),
            "CODLE_DB_PATH": str(Path(data) / "codle.db"),
            "CODLE_CORS_ORIGINS": f"http://127.0.0.1:{port}",
            "CODLE_WEB_URL": f"http://127.0.0.1:{port}",
            "CODLE_ALLOW_DEV_ANALYZE": "false",
            "CODLE_LOCAL_AI_ENABLED": "false",
            "PYTHONUNBUFFERED": "1",
        }
    )
    process = subprocess.Popen(
        [sys.executable, "codle_core.py"],
        cwd=Path(__file__).parent,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        deadline = time.time() + 20
        while time.time() < deadline:
            if process.poll() is not None:
                _, stderr = process.communicate()
                raise SystemExit(
                    "The core entry point exited: "
                    + stderr.decode("utf-8", "replace")[-1000:]
                )
            try:
                with urllib.request.urlopen(
                    f"http://127.0.0.1:{port}/health/live", timeout=1
                ) as response:
                    if response.status == 200:
                        print("PASS packaged core entry listens on CODLE_PORT")
                        return
            except Exception:
                time.sleep(0.2)
        raise SystemExit("The core entry point did not answer within 20 seconds.")
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()


if __name__ == "__main__":
    main()
