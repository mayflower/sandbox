# Test strategy

## Principle

Test the shipped behavior, not the seams around it.

The core promise of this project is that a Deep Agents backend can drive a real shared sandbox that runs shell commands and Python code in a browser-safe WASM environment. The tests must therefore exercise:

- real wasmsh execution
- real Pyodide execution
- real shared filesystem behavior
- real browser workers
- real sidecar processes
- real Deep Agents adapter contracts

## Test lanes

### Lane A — Node runtime E2E

Fastest feedback. Runs the actual runtime core under Node.

Covers:

- startup and teardown
- `execute()`
- `python3` shim
- shared FS behavior
- native file ops
- upload/download
- truncation
- package install shims where practical

### Lane B — Browser worker E2E

Runs in a real browser through Playwright.

Covers:

- worker startup and teardown
- command execution
- shell/Python shared FS parity
- browser-specific persistence
- browser-safe output and cancellation behavior

### Lane C — JS Deep Agents integration

Uses the actual JS adapter against the real runtime.

Covers:

- backend contract
- sandbox contract
- standard tests from LangChain
- one deterministic agent-entrypoint test

### Lane D — Python Deep Agents integration

Uses the Python adapter against the real Node sidecar.

Covers:

- backend contract
- sandbox contract
- standard tests from LangChain
- one deterministic agent-entrypoint test

### Lane E — Cross-language parity

Spawns the Node sidecar once and verifies that:

- a TS client and a Python client see the same behavior
- semantics stay aligned for file ops and execute responses
- no transport-specific assumptions leak into one adapter only

## Allowed unit tests

Only add a unit test when all of the following are true:

- the logic is pure and isolated
- the E2E path would be materially slower or harder to debug
- the unit test protects a parsing or formatting helper whose behavior is hard to observe otherwise

Even then, keep it thin and never use it as a substitute for runtime tests.

## No-mock policy

Disallowed:

- fake wasmsh
- fake Pyodide
- fake filesystem backends
- fake sidecar RPC
- fake browser workers

Allowed:

- deterministic model stubs for agent-entrypoint tests
- temp dirs
- tiny local servers for offline fixture delivery if needed

## TDD rhythm

For every step:

1. add failing E2E/integration tests
2. observe the expected failure
3. implement minimal production code
4. rerun the whole lane
5. refactor while green

## Required conformance gates

- JS: `sandboxStandardTests`
- Python: `SandboxIntegrationTests`

These are not the whole test strategy, but they are mandatory gates before claiming Deep Agents compatibility.

## Flake resistance rules

- No tests that rely on external LLM APIs
- No live network dependencies for baseline CI
- No shared mutable global workspace across tests
- Prefer per-test runtime instances unless a prompt explicitly validates persistence
- Make browser tests wait on explicit worker health, not time-based sleeps
