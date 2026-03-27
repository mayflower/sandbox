# Architecture overview

## North star

Build one WASM sandbox runtime and reuse it everywhere.

- **Shell runtime:** wasmsh
- **Python runtime:** Pyodide
- **Canonical workspace:** shared Emscripten FS mounted at `/workspace`
- **Host modes:** Node sidecar and browser Web Worker
- **Adapters:** one TypeScript Deep Agents adapter, one Python Deep Agents adapter

## Why this shape

The runtime problem and the SDK adapter problem should stay separate.

- The runtime core owns shell execution, Python execution, file I/O, upload/download, lifecycle, limits, and persistence.
- The SDK adapters only translate Deep Agents contracts to the runtime RPC.

This avoids implementing filesystem semantics twice and keeps browser and Python-hosted agents aligned.

## Major components

### 1. Runtime contract package

Language-neutral request/response schema for:

- `health`
- `execute`
- `lsInfo`
- `read`
- `write`
- `edit`
- `globInfo`
- `grepRaw`
- `uploadFiles`
- `downloadFiles`
- `close`

### 2. Runtime core package

Pure TS package that owns:

- wasmsh integration
- Pyodide integration
- shared FS bootstrapping
- command dispatch for shell and Python shims
- output capture
- limits and truncation
- binary-safe upload/download

### 3. Node sidecar package

A small executable that hosts the runtime core and exposes the RPC over stdio first, with WebSocket optional later.

This is the bridge used by the Python adapter.

### 4. Browser worker package

A Web Worker bundle that hosts the same runtime core and exposes the same RPC through `postMessage`.

### 5. TypeScript Deep Agents adapter

A Deep Agents backend/sandbox implemented directly against the runtime RPC.

Final form should implement the backend protocol directly instead of leaning on `BaseSandbox`.

### 6. Python Deep Agents adapter

A `SandboxBackendProtocol` implementation that launches or connects to the Node sidecar and forwards the same RPC.

## Filesystem model

The workspace must be shared natively between wasmsh and Pyodide.

Rules:

- `/workspace` is the only user-visible working tree for the first milestone.
- shell and Python must observe the same files without copy-based sync steps.
- backend file operations (`read`, `write`, `edit`, `ls_info`, `glob_info`, `grep_raw`) should operate directly on the shared FS, not through shell indirection.
- upload/download is host ↔ sandbox transfer and must stay binary-safe.

## Command surface

### Shell path

`execute()` routes command strings to wasmsh.

### Python path

wasmsh command resolution must expose:

- `python`
- `python3`
- `pip`
- `python -m pip`

The Python shim forwards to Pyodide in-process.

### Honest limitations

For the first milestone, the runtime must fail clearly rather than pretending support for:

- `subprocess`
- `threading`
- `multiprocessing`
- raw sockets
- arbitrary native-wheel package installs

## Testing shape

Three major lanes:

- runtime E2E
- adapter conformance
- agent-entrypoint E2E

The runtime is considered the product. The adapters are thin enough that most confidence should come from real runtime and conformance tests, not mocks.

## Suggested milestone order

1. Runtime health and lifecycle
2. Node runtime `execute`
3. Pyodide `python3` shim
4. Shared FS visibility across shell and Python
5. Native file ops
6. Upload/download
7. Browser worker parity
8. JS Deep Agents adapter
9. Python Deep Agents adapter
10. Standard tests in both SDKs
11. Agent-level E2E in both SDKs
12. Package installation shim, timeouts, interrupts, persistence
