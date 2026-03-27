"""JSON-line RPC client for the Deno sidecar."""

from __future__ import annotations

import json
import subprocess
import uuid
from pathlib import Path
from typing import Any


SIDECAR_PATH = str(
    Path(__file__).resolve().parent.parent.parent
    / "packages"
    / "runtime-deno"
    / "main.ts"
)


class SidecarClient:
    """Manages a Deno sidecar subprocess and sends JSON-line RPC requests."""

    def __init__(self) -> None:
        self._proc: subprocess.Popen[bytes] | None = None

    def start(self) -> None:
        self._proc = subprocess.Popen(
            [
                "deno", "run",
                "--allow-read",
                "--allow-net",
                "--allow-write",
                "--allow-env",
                "--allow-ffi",
                "--sloppy-imports",
                SIDECAR_PATH,
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

    def stop(self) -> None:
        if self._proc is None:
            return
        try:
            self.send("close", {})
        except Exception:
            pass
        try:
            self._proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self._proc.kill()
            self._proc.wait()
        self._proc = None

    @property
    def is_running(self) -> bool:
        return self._proc is not None and self._proc.poll() is None

    def send(self, method: str, params: dict[str, Any] | None = None) -> Any:
        if self._proc is None or self._proc.stdin is None or self._proc.stdout is None:
            raise RuntimeError("Sidecar not started")

        request = {
            "id": str(uuid.uuid4()),
            "method": method,
        }
        if params:
            request["params"] = params

        payload = json.dumps(request) + "\n"
        self._proc.stdin.write(payload.encode())
        self._proc.stdin.flush()

        line = self._proc.stdout.readline()
        if not line:
            raise RuntimeError("Sidecar closed unexpectedly")

        response = json.loads(line)
        if "error" in response and response["error"]:
            raise RuntimeError(
                f"RPC error {response['error']['code']}: {response['error']['message']}"
            )
        return response.get("result")
