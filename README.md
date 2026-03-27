# Deep Agents WASM Sandbox

[![CI](https://github.com/mayflower/deepagents-wasm-sandbox/actions/workflows/ci.yml/badge.svg)](https://github.com/mayflower/deepagents-wasm-sandbox/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A WebAssembly sandbox runtime for [Deep Agents](https://github.com/langchain-ai/deepagents) that combines [wasmsh](https://github.com/mayflower/wasmsh) (a Bash-compatible shell) and [Pyodide](https://pyodide.org) (CPython 3.13) over a shared filesystem. Runs in the browser, on the server via Deno, and integrates with both the JavaScript and Python Deep Agents SDKs.

## Why

Deep Agents need sandboxed code execution. Existing solutions require cloud VMs or containers. This project provides the same sandbox contract using WebAssembly — no infrastructure, no containers, runs anywhere JavaScript runs.

## Features

- **Shell execution** — Bash-compatible shell with 86+ utilities (grep, sed, find, jq, ...)
- **Python execution** — CPython 3.13 via Pyodide with `pip install` for pure Python wheels
- **Shared filesystem** — shell and Python see the same `/workspace` immediately
- **Native file operations** — `read`, `write`, `edit`, `ls`, `glob`, `grep` without shell round-trips
- **Binary-safe transfer** — upload and download files with full byte fidelity
- **Two host modes** — Deno sidecar (server/CLI) and browser Web Worker
- **Browser persistence** — IndexedDB-backed save/restore of `/workspace`
- **Deno security** — permission-based sandboxing via `--allow-read`, `--deny-net`, etc.
- **Deep Agents compatible** — passes both JS and Python standard test suites

## Quick Start

### Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| [Deno](https://deno.land) | >= 2.0 | Sidecar runtime |
| [Node.js](https://nodejs.org) | >= 22 | Build tooling |
| [pnpm](https://pnpm.io) | >= 10 | Package management |
| [Python](https://python.org) | >= 3.11 | Python adapter |
| [uv](https://docs.astral.sh/uv/) | latest | Python dependency management |
| [wasmsh](https://github.com/mayflower/wasmsh) | latest | Shell runtime (web build at `../wasmsh/pkg/web/`) |

### Install

```bash
just setup
# or manually:
pnpm install
pnpm exec playwright install chromium
cd python && uv venv .venv && uv pip install -e ".[dev]" && uv pip install "langchain-tests>=1.1.4"
```

### Build & Test

```bash
pnpm run build    # build all TypeScript packages
just ci           # run full test matrix (213 tests)
```

## Usage

### Python with Deep Agents

```python
from deepagents import create_deep_agent
from deepagents_wasm_sandbox import WasmSandbox

with WasmSandbox() as sandbox:
    agent = create_deep_agent(model=model, backend=sandbox)
    result = agent.invoke({"messages": [HumanMessage(content="Write a script")]})
```

### Python Standalone

```python
from deepagents_wasm_sandbox import WasmSandbox

with WasmSandbox() as sandbox:
    # Shell
    result = sandbox.execute("echo hello && ls /workspace")
    print(result.output)

    # Python
    result = sandbox.execute('python3 -c "print(6 * 7)"')
    print(result.output)  # "42"

    # File operations
    sandbox.write("/workspace/data.csv", "name,value\nalice,42\nbob,17")
    result = sandbox.execute("cat /workspace/data.csv | grep alice")

    # Install packages
    result = sandbox.execute("pip install snowballstemmer")
    result = sandbox.execute('python3 -c "import snowballstemmer; print(snowballstemmer.stemmer(\'english\').stemWord(\'running\'))"')
    print(result.output)  # "run"
```

### JavaScript with Deep Agents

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

### Browser

```html
<script type="module">
  const worker = new Worker("/dist/worker.js", { type: "module" });

  worker.postMessage({ id: "1", method: "execute", params: { command: "echo hello" } });

  worker.onmessage = (e) => {
    console.log(e.data.result.output); // "hello\n"
  };
</script>
```

## Architecture

```
┌──────────────────────────────────────────────┐
│            Runtime Core (TypeScript)          │
│                                              │
│   wasmsh ←──── shared /workspace ────→ Pyodide│
│   (shell)       (bidirectional)      (Python) │
│                                              │
│   File Ops: read, write, edit, ls, glob, grep │
│   Transfer: upload, download (base64)         │
│   Pip shim: micropip-backed install           │
├──────────────────────────────────────────────┤
│  Host Adapters                                │
│                                              │
│   Deno sidecar          Browser Web Worker   │
│   (stdio JSON-line)      (postMessage)        │
│   Permission sandboxing  IndexedDB persist    │
├──────────────────────────────────────────────┤
│  SDK Adapters                                 │
│                                              │
│   Python WasmSandbox     JS WasmSandbox      │
│   (spawns Deno)          (in-process)         │
│                                              │
│   SandboxBackendProtocol for Deep Agents     │
└──────────────────────────────────────────────┘
```

## Packages

| Package | Description |
|---------|-------------|
| `@wasm-sandbox/runtime-contract` | Shared RPC types and factory helpers |
| `@wasm-sandbox/runtime-core` | wasmsh + Pyodide engine, file ops, command routing |
| `@wasm-sandbox/runtime-deno` | Deno stdio sidecar with permission-based security |
| `@wasm-sandbox/runtime-browser` | Web Worker bundle for browser deployment |
| `@wasm-sandbox/deepagents-sandbox-js` | JS Deep Agents `SandboxBackendProtocol` adapter |
| `deepagents-wasm-sandbox` (Python) | Python Deep Agents adapter via Deno sidecar |

## Test Suite

| Lane | Tests | Command |
|------|------:|---------|
| Unit (schema) | 4 | `pnpm test:unit` |
| Node E2E (runtime) | 47 | `pnpm test:e2e:node` |
| Browser E2E (Playwright) | 10 | `pnpm test:e2e:browser` |
| JS Integration + Standard | 106 | `pnpm test:integration:js` |
| Python Integration + Standard | 40 | `pnpm test:python` |
| **Total** | **207** | `just ci` |

The JS adapter passes all 92 [`sandboxStandardTests`](https://www.npmjs.com/package/@langchain/sandbox-standard-tests).
The Python adapter passes all 18 [`SandboxIntegrationTests`](https://pypi.org/project/langchain-tests/) (1 xfail: POSIX permissions not applicable in WASM).

## Supported Commands

wasmsh provides 86+ shell utilities. Highlights:

`echo` `printf` `cat` `head` `tail` `grep` `sed` `awk` `sort` `uniq` `wc` `tr` `cut` `paste` `find` `ls` `mkdir` `rm` `cp` `mv` `touch` `chmod` `test` `expr` `seq` `date` `basename` `dirname` `realpath` `md5sum` `sha256sum` `base64` `tar` `gzip` `gunzip` `jq` `rg` `fd` `diff` `patch` `bc` `tee` `xargs`

Python packages installable via `pip install`:
- Any pure Python wheel on PyPI
- Packages built for Pyodide (numpy, pandas, scipy, etc. — [full list](https://pyodide.org/en/stable/usage/packages-in-pyodide.html))

## Known Limitations

- **No `subprocess`/`threading`/`multiprocessing`** — Pyodide constraint
- **pip** limited to pure Python wheels and Pyodide-built packages
- **No infinite-loop timeout** — wasmsh step budget not yet enforced at command level; output truncation protects against noisy commands
- **Browser persistence** requires explicit `persist`/`restore` calls (not automatic)
- **Shared filesystem** uses bidirectional sync at shell/Python boundaries (not a single unified FS)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, test lanes, and PR guidelines.

## License

[MIT](LICENSE) — Copyright (c) 2026 Mayflower GmbH
