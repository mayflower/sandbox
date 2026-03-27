# Step tracker

Mark each prompt with one of:

- Pending
- In progress
- Green
- Deferred

| Prompt | Status | Notes |
|---|---|---|
| 01 bootstrap runtime contract | Green | Health E2E passing in Node and browser. Schema round-trip passing. |
| 02 node runtime lifecycle | Green | runtimeId per instance, close exits, malformed JSON error, disconnect cleanup |
| 03 node shell execute | Green | Real wasmsh execution, pipes, redirection, stderr capture |
| 04 node python execute | Green | Pyodide-backed python3 shim: -c, file, heredoc, argv, traceback |
| 05 shared fs visibility | Green | Bidirectional sync: shell↔python, nested dirs, binary, overwrite |
| 06 native file ops | Green | write, read, edit, lsInfo, globInfo, grepRaw — all native on wasmsh VFS |
| 07 upload/download | Green | Binary-safe base64 upload/download, batch, cross-runtime visibility |
| 08 browser worker parity | Green | Full parity: execute, python, shared FS, file ops, upload/download in real browser |
| 09 typescript deepagents adapter | Green | WasmSandbox implements SandboxBackendProtocol directly, 9 integration tests |
| 10 js standard tests | Green | 92 sandboxStandardTests pass, plus cross-method and binary fidelity tests |
| 11 python sidecar adapter | Green | WasmSandbox Python adapter over Node sidecar, 12 pytest tests |
| 12 python standard tests | Green | 18 SandboxIntegrationTests pass (1 xfail: permissions), plus shared-FS + binary fidelity |
| 13 agent e2e typescript | Green | Deterministic FakeListChatModel + createDeepAgent, write_file + execute proven |
| 14 agent e2e python | Green | Deterministic GenericFakeChatModel + create_deep_agent, write_file + execute proven |
| 15 pip and micropip shim | Green | pip install via micropip, python -m pip, import after install, honest failures |
| 16 timeouts truncation interrupts | Green | Output truncation at 50KB with truncated flag, shell + Python, sidecar recovery |
| 17 browser persistence idbfs | Green | IndexedDB persist/restore of /workspace, survives worker restart, temp data isolated |
| 18 ci hardening and release | Green | CI workflow, justfile, packaging smoke tests, one-command gates |
