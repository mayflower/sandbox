# ADR 0005: Use E2E-first TDD with conformance tests as mandatory gates

- Status: Accepted

## Context


This project is easy to over-test at the helper level while leaving the actual runtime integration under-validated. The risky parts are the real boundaries: shell ↔ Python, browser worker ↔ host, sidecar ↔ Python adapter, and adapter ↔ Deep Agents.


## Decision


Every incremental step begins with a failing E2E or integration test.

Use these gates:

- runtime E2E tests for real behavior
- browser worker E2E tests for browser deployment
- cross-language integration tests
- Deep Agents JS `sandboxStandardTests`
- Deep Agents Python `SandboxIntegrationTests`

Use unit tests only for small, pure helpers.


## Consequences


Pros:

- confidence stays attached to shipped behavior
- avoids a mock-heavy false sense of correctness
- catches integration drift early

Cons:

- slower red/green cycle than unit-only testing
- more harness setup is needed
