# Contributing

Thank you for your interest in contributing to Deep Agents WASM Sandbox!

## Development Setup

```bash
# Clone the repository
git clone https://github.com/mayflower/deepagents-wasm-sandbox.git
cd deepagents-wasm-sandbox

# Install all dependencies
just setup

# Build
pnpm run build

# Run the full test suite
just ci
```

### Prerequisites

- [Deno](https://deno.land) >= 2.0
- [Node.js](https://nodejs.org) >= 22
- [pnpm](https://pnpm.io) >= 10
- [Python](https://python.org) >= 3.11
- [uv](https://docs.astral.sh/uv/)
- [just](https://just.systems) (optional, for convenience commands)

### wasmsh

This project depends on [wasmsh](https://github.com/mayflower/wasmsh) built as a WASM package. The web build (`pkg/web/`) must be available at `../wasmsh/pkg/web/` relative to this repository. See the wasmsh README for build instructions.

## Test Lanes

| Lane | Command | What it covers |
|------|---------|----------------|
| Unit | `pnpm test:unit` | Contract schema round-trips |
| Node E2E | `pnpm test:e2e:node` | Shell, Python, shared FS, file ops, upload/download, pip, truncation |
| Browser E2E | `pnpm test:e2e:browser` | Parity with Node, persistence |
| JS Integration | `pnpm test:integration:js` | Standard tests (92), adapter, agent E2E |
| Python Integration | `pnpm test:python` | Standard tests (18), adapter, agent E2E, packaging |
| Full CI | `just ci` | All of the above + build + typecheck |

## TDD Workflow

Every change follows red-green-refactor:

1. Write a failing test first
2. Confirm it fails for the expected reason
3. Implement the smallest change that makes it pass
4. Run the full lane
5. Refactor while green

## Architecture

The codebase separates concerns into layers:

- **runtime-contract** — RPC types shared by all packages
- **runtime-core** — wasmsh + Pyodide integration, file ops, command routing (no host-specific code)
- **runtime-deno** — Deno stdio sidecar (host adapter)
- **runtime-browser** — Web Worker bundle (host adapter)
- **deepagents-sandbox-js** — JS Deep Agents `SandboxBackendProtocol` adapter
- **python adapter** — Python Deep Agents `SandboxBackendProtocol` via Deno sidecar

Bug fixes go in the correct layer. Adapter bugs go in adapters. Runtime bugs go in runtime-core. Host-specific bugs go in the host adapter.

## Code Style

- TypeScript: strict mode, ES2022 target, Node16 module resolution
- Python: type hints, 3.11+ syntax
- No `any` types unless interfacing with external untyped APIs
- No mocks for wasmsh, Pyodide, shared filesystem, sidecar transport, or browser workers

## Pull Requests

- Keep PRs focused and reasonably sized
- Include tests for new functionality
- Ensure `just ci` passes locally before submitting
- Use conventional commit messages: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`
