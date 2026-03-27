# ADR 0001: Build a single runtime core and adapt it into both SDKs

- Status: Accepted

## Context


We need the same sandbox behavior in two host environments:

- a TypeScript Deep Agents integration that can run in a browser
- a Python Deep Agents integration that runs in an existing Python backend

Implementing shell, Python, filesystem semantics, upload/download, and limits twice would guarantee drift and duplicate bugs.


## Decision


Implement one runtime core in TypeScript that embeds wasmsh and Pyodide over a shared Emscripten filesystem.

Wrap that core in two host modes:

- Node sidecar
- browser Web Worker

Then build two thin adapters:

- JS Deep Agents adapter
- Python Deep Agents adapter over the sidecar RPC


## Consequences


Pros:

- one semantics surface
- one filesystem model
- one place to fix shell/Python consistency bugs
- browser and Python-hosted deployments converge

Cons:

- Python integration depends on a local sidecar process
- RPC contract must be designed carefully
- debugging crosses language boundaries
