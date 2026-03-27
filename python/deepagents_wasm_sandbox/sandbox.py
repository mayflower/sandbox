"""WASM Sandbox adapter implementing Deep Agents Python backend/sandbox protocol."""

from __future__ import annotations

import base64
from typing import Any

from deepagents.backends.protocol import (
    EditResult,
    ExecuteResponse,
    FileDownloadResponse,
    FileInfo,
    FileUploadResponse,
    GrepMatch,
    SandboxBackendProtocol,
    WriteResult,
)

from .rpc import SidecarClient


class WasmSandbox(SandboxBackendProtocol):
    """Deep Agents Python sandbox backed by the WASM runtime via Node sidecar.

    Usage::

        with WasmSandbox() as sandbox:
            result = sandbox.execute("echo hello")
            print(result.output)
    """

    def __init__(self) -> None:
        self._client = SidecarClient()
        self._id: str | None = None

    def __enter__(self) -> "WasmSandbox":
        self.start()
        return self

    def __exit__(self, *args: Any) -> None:
        self.stop()

    def start(self) -> None:
        self._client.start()
        health = self._client.send("health")
        self._id = health.get("runtimeId", "unknown")

    def stop(self) -> None:
        self._client.stop()

    @property
    def id(self) -> str:
        return self._id or "not-started"

    @property
    def is_running(self) -> bool:
        return self._client.is_running

    # ---- SandboxBackendProtocol methods ----

    def execute(self, command: str, *, timeout: int | None = None) -> ExecuteResponse:
        result = self._client.send("execute", {"command": command})
        return ExecuteResponse(
            output=result["output"],
            exit_code=result["exitCode"],
            truncated=result["truncated"],
        )

    async def aexecute(self, command: str, *, timeout: int | None = None) -> ExecuteResponse:
        return self.execute(command, timeout=timeout)

    def ls_info(self, path: str) -> list[FileInfo]:
        result = self._client.send("lsInfo", {"path": path})
        return [
            FileInfo(
                path=item["path"],
                is_dir=item.get("isDir", False),
                size=item.get("size"),
            )
            for item in result
        ]

    async def als_info(self, path: str) -> list[FileInfo]:
        return self.ls_info(path)

    def read(self, file_path: str, offset: int = 0, limit: int = 2000) -> str:
        return self._client.send("read", {"filePath": file_path, "offset": offset, "limit": limit})

    async def aread(self, file_path: str, offset: int = 0, limit: int = 2000) -> str:
        return self.read(file_path, offset, limit)

    def write(self, file_path: str, content: str) -> WriteResult:
        result = self._client.send("write", {"filePath": file_path, "content": content})
        return WriteResult(
            error=result.get("error"),
            path=result.get("path"),
            files_update=None,
        )

    async def awrite(self, file_path: str, content: str) -> WriteResult:
        return self.write(file_path, content)

    def edit(
        self,
        file_path: str,
        old_string: str,
        new_string: str,
        replace_all: bool = False,
    ) -> EditResult:
        result = self._client.send("edit", {
            "filePath": file_path,
            "oldString": old_string,
            "newString": new_string,
            "replaceAll": replace_all,
        })
        return EditResult(
            error=result.get("error"),
            path=result.get("path"),
            files_update=None,
            occurrences=result.get("occurrences"),
        )

    async def aedit(
        self,
        file_path: str,
        old_string: str,
        new_string: str,
        replace_all: bool = False,
    ) -> EditResult:
        return self.edit(file_path, old_string, new_string, replace_all)

    def grep_raw(
        self,
        pattern: str,
        path: str | None = None,
        glob: str | None = None,
    ) -> list[GrepMatch] | str:
        params: dict[str, Any] = {"pattern": pattern}
        if path is not None:
            params["path"] = path
        if glob is not None:
            params["glob"] = glob
        result = self._client.send("grepRaw", params)
        if isinstance(result, str):
            return result
        return [
            GrepMatch(path=m["path"], line=m["line"], text=m["text"])
            for m in result
        ]

    async def agrep_raw(
        self,
        pattern: str,
        path: str | None = None,
        glob: str | None = None,
    ) -> list[GrepMatch] | str:
        return self.grep_raw(pattern, path, glob)

    def glob_info(self, pattern: str, path: str = "/") -> list[FileInfo]:
        result = self._client.send("globInfo", {"pattern": pattern, "path": path})
        return [
            FileInfo(path=item["path"], is_dir=item.get("isDir", False))
            for item in result
        ]

    async def aglob_info(self, pattern: str, path: str = "/") -> list[FileInfo]:
        return self.glob_info(pattern, path)

    def upload_files(self, files: list[tuple[str, bytes]]) -> list[FileUploadResponse]:
        payloads = [
            {"path": p, "dataBase64": base64.b64encode(data).decode("ascii")}
            for p, data in files
        ]
        result = self._client.send("uploadFiles", {"files": payloads})
        return [
            FileUploadResponse(
                path=r["path"],
                error=r.get("error") or None,
            )
            for r in result
        ]

    async def aupload_files(self, files: list[tuple[str, bytes]]) -> list[FileUploadResponse]:
        return self.upload_files(files)

    def download_files(self, paths: list[str]) -> list[FileDownloadResponse]:
        result = self._client.send("downloadFiles", {"paths": paths})
        responses = []
        for r in result:
            content = None
            if r.get("dataBase64"):
                content = base64.b64decode(r["dataBase64"])
            responses.append(
                FileDownloadResponse(
                    path=r["path"],
                    content=content,
                    error=r.get("error") or None,
                )
            )
        return responses

    async def adownload_files(self, paths: list[str]) -> list[FileDownloadResponse]:
        return self.download_files(paths)
