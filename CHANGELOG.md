# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-03-27

### Added

- Runtime core combining wasmsh (shell) and Pyodide (Python) over a shared `/workspace` filesystem
- Shell execution with pipes, redirection, stderr capture, and 86+ utilities
- Python execution via `python3 -c`, `python3 script.py`, heredoc, and argv support
- Bidirectional filesystem sync between wasmsh VFS and Pyodide FS
- Native file operations: `read`, `write`, `edit`, `lsInfo`, `globInfo`, `grepRaw`
- Binary-safe upload/download with base64 encoding over JSON-line RPC
- `pip install` / `python -m pip install` shim backed by micropip
- Output truncation at configurable limit (default 50KB) with `truncated` flag
- Deno sidecar with permission-based security (`--allow-read`, `--allow-net`, etc.)
- Browser Web Worker with full runtime parity
- Browser persistence via IndexedDB (`persist`/`restore` RPC methods)
- JavaScript Deep Agents adapter (`WasmSandbox` implementing `SandboxBackendProtocol`)
- Python Deep Agents adapter over Deno sidecar subprocess
- 92 JS `sandboxStandardTests` passing
- 18 Python `SandboxIntegrationTests` passing (1 xfail: POSIX permissions)
- Deterministic agent E2E tests for both JS and Python SDKs
- CI workflow with 3-job matrix (JS, Browser, Python)
- 213 total tests across all lanes
