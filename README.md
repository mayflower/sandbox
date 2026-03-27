# Deep Agents WASM Sandbox

A single WASM runtime core combining [wasmsh](https://github.com/mayflower/wasmsh) (shell) and [Pyodide](https://pyodide.org) (Python) over a shared filesystem, with adapters for both JavaScript and Python [Deep Agents](https://github.com/langchain-ai/deepagents) SDKs.

## Features

- **Shell execution** via wasmsh — Bash-compatible shell with 86+ utilities
- **Python execution** via Pyodide — CPython 3.13 compiled to WebAssembly
- **Shared filesystem** — shell and Python see the same `/workspace`
- **Native file operations** — `read`, `write`, `edit`, `ls_info`, `glob_info`, `grep_raw` without shell round-trips
- **Binary-safe upload/download** — base64 over JSON-line RPC
- **pip shim** — `pip install` and `python -m pip` backed by micropip
- **Output truncation** — configurable limit with `truncated` flag
- **Two host modes** — Deno sidecar (for Python/server) and browser Web Worker
- **Browser persistence** — IndexedDB-backed persist/restore of `/workspace`
- **Deep Agents adapters** — JS (`SandboxBackendProtocol`) and Python (`SandboxBackendProtocol`) with full standard test compliance

## Quick Start

### Prerequisites

- [Deno](https://deno.land) >= 2.0
- [Node.js](https://nodejs.org) >= 22 (for build tooling)
- [pnpm](https://pnpm.io) >= 10
- [Python](https://python.org) >= 3.11 + [uv](https://docs.astral.sh/uv/) (for Python adapter)

### Setup

```bash
just setup
# or manually:
pnpm install
pnpm exec playwright install chromium
cd python && uv venv .venv && uv pip install -e ".[dev]" && uv pip install "langchain-tests>=1.1.4"
```

### Build

```bash
pnpm run build
```

### Test

```bash
just ci
# or individually:
pnpm run test              # JS unit + Node E2E + integration
pnpm run test:e2e:browser  # Playwright browser E2E
pnpm run test:python       # Python integration + standard tests
```

## Usage

### JavaScript (Deep Agents)

```typescript
import { createDeepAgent } from "deepagents";
import { WasmSandbox } from "@wasm-sandbox/deepagents-sandbox-js";
import { RuntimeCore } from "@wasm-sandbox/runtime-core";
import { ShellRuntime } from "@wasm-sandbox/runtime-core/shell";
import { WasmShell } from "wasmsh-browser";

const shell = new ShellRuntime(new WasmShell(), () => new WasmShell());
const core = new RuntimeCore({ hostMode: "node", shell });
const sandbox = new WasmSandbox(core);

const agent = createDeepAgent({ model, backend: sandbox });
```

### Python (Deep Agents)

```python
from deepagents import create_deep_agent
from deepagents_wasm_sandbox import WasmSandbox

with WasmSandbox() as sandbox:
    agent = create_deep_agent(model=model, backend=sandbox)
    result = agent.invoke({"messages": [...]})
```

### Standalone (no Deep Agents)

```python
from deepagents_wasm_sandbox import WasmSandbox

with WasmSandbox() as sandbox:
    result = sandbox.execute("echo hello")
    print(result.output)  # "hello\n"

    sandbox.write("/workspace/script.py", "print('hi')")
    result = sandbox.execute("python3 /workspace/script.py")
    print(result.output)  # "hi\n"
```

## Architecture

```
┌─────────────────────────────────────────────────┐
│               Runtime Core (TypeScript)          │
│  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │  wasmsh   │  │ Pyodide  │  │  File Ops    │  │
│  │  (shell)  │  │ (Python) │  │  (native)    │  │
│  └────┬─────┘  └────┬─────┘  └──────┬───────┘  │
│       └──────┬───────┘               │          │
│          Shared /workspace FS        │          │
│       (bidirectional sync)           │          │
├─────────────────────────────────────────────────┤
│  Host Adapters                                   │
│  ┌──────────────┐  ┌───────────────────────┐    │
│  │ Deno sidecar │  │ Browser Web Worker    │    │
│  │ (stdio RPC)  │  │ (postMessage RPC)     │    │
│  └──────┬───────┘  └───────────┬───────────┘    │
├─────────┼──────────────────────┼────────────────┤
│  SDK Adapters                                    │
│  ┌──────┴───────┐  ┌──────────┴──────────┐     │
│  │ Python       │  │ JS WasmSandbox      │     │
│  │ WasmSandbox  │  │ (SandboxBackend     │     │
│  │ (sidecar)    │  │  Protocol)           │     │
│  └──────────────┘  └────────────────────-─┘     │
└─────────────────────────────────────────────────┘
```

## Packages

| Package | Description |
|---------|-------------|
| `@wasm-sandbox/runtime-contract` | Shared RPC types and helpers |
| `@wasm-sandbox/runtime-core` | Runtime engine (wasmsh + Pyodide + file ops) |
| `@wasm-sandbox/runtime-deno` | Deno stdio sidecar with permission-based security |
| `@wasm-sandbox/runtime-browser` | Web Worker bundle for browser deployment |
| `@wasm-sandbox/deepagents-sandbox-js` | JS Deep Agents adapter |
| `deepagents-wasm-sandbox` (Python) | Python Deep Agents adapter via Deno sidecar |

## Known Limitations

- **No `subprocess`/`threading`/`multiprocessing`** — Pyodide constraint
- **pip install** limited to pure Python wheels and Pyodide-compatible packages
- **No infinite-loop timeout** — wasmsh step budget not yet enforced at command level
- **Browser persistence** requires explicit `persist`/`restore` calls

## License

MIT
