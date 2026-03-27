# Suggested repository layout

```text
deepagents-wasm-sandbox/
├─ CLAUDE.md
├─ README.md
├─ docs/
│  ├─ architecture-overview.md
│  ├─ repo-layout.md
│  ├─ test-strategy.md
│  ├─ acceptance-matrix.md
│  ├─ sources.md
│  └─ adrs/
│     ├─ 0001-single-runtime-core.md
│     ├─ 0002-shared-emscripten-fs.md
│     ├─ 0003-direct-backend-protocol.md
│     ├─ 0004-python-sidecar-adapter.md
│     ├─ 0005-e2e-first-testing.md
│     ├─ 0006-python-and-pip-shims.md
│     └─ 0007-browser-worker-and-persistence.md
├─ prompts/
│  ├─ 00-session-rules.md
│  ├─ 01-bootstrap-runtime-contract.md
│  ├─ 02-node-runtime-health.md
│  ├─ 03-node-shell-execute.md
│  ├─ 04-node-python-execute.md
│  ├─ 05-shared-fs-visibility.md
│  ├─ 06-native-file-ops.md
│  ├─ 07-upload-download.md
│  ├─ 08-browser-worker-parity.md
│  ├─ 09-typescript-deepagents-adapter.md
│  ├─ 10-js-standard-tests.md
│  ├─ 11-python-sidecar-adapter.md
│  ├─ 12-python-standard-tests.md
│  ├─ 13-agent-e2e-typescript.md
│  ├─ 14-agent-e2e-python.md
│  ├─ 15-pip-and-micropip-shim.md
│  ├─ 16-timeouts-truncation-interrupts.md
│  ├─ 17-browser-persistence-idbfs.md
│  └─ 18-ci-hardening-and-release.md
├─ packages/
│  ├─ runtime-contract/
│  ├─ runtime-core/
│  ├─ runtime-deno/
│  ├─ runtime-browser/
│  ├─ deepagents-sandbox-js/
│  └─ test-support/
├─ python/
│  └─ deepagents_wasm_sandbox/
├─ tests/
│  ├─ e2e-node/
│  ├─ e2e-browser/
│  ├─ integration-js/
│  ├─ integration-python/
│  ├─ integration-cross-language/
│  └─ fixtures/
├─ package.json
├─ pnpm-workspace.yaml
├─ pyproject.toml
├─ justfile
└─ .github/workflows/
```

## Package responsibilities

### `packages/runtime-contract`
Shared schema and RPC types. No wasmsh or Pyodide imports.

### `packages/runtime-core`
The real product. Hosts wasmsh, Pyodide, shared FS access, file ops, and command dispatch.

### `packages/runtime-deno`
Deno stdio sidecar wrapper around `runtime-core`. Uses Deno's permission model for sandbox security.

### `packages/runtime-browser`
Web Worker wrapper around `runtime-core`.

### `packages/deepagents-sandbox-js`
Deep Agents JS backend/sandbox adapter.

### `packages/test-support`
Only deterministic helpers for agent-entrypoint tests. No fake filesystem or fake runtime.

### `python/deepagents_wasm_sandbox`
Python adapter package that speaks to the Node sidecar and implements Deep Agents Python sandbox/backend surface.

## Suggested toolchain

- JS/TS: `pnpm`, `vitest`, `playwright`
- Python: `uv`, `pytest`
- Cross-language orchestration: stdio subprocesses
- Optional task runner: `just`

## Suggested root commands

- `pnpm test:e2e:node`
- `pnpm test:e2e:browser`
- `pnpm test:integration:js`
- `uv run pytest tests/integration-python`
- `pnpm test:cross`
- `pnpm lint`
- `uv run ruff check .`
- `uv run ruff format --check .`
