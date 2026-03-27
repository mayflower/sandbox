# ADR 0004: Python adapter speaks to a Node sidecar running the shared runtime

- Status: Accepted

## Context


Pyodide is documented for browser and Node-style JavaScript runtimes. Re-embedding the same runtime directly inside CPython would split the implementation and undermine the single-core goal.


## Decision


Run the shared runtime inside Node for Python-hosted deployments.

The Python package launches or connects to a local sidecar process and forwards the sandbox contract over stdio first. WebSocket can be added later if needed.


## Consequences


Pros:

- preserves one runtime core
- makes Python adapter thin and testable
- keeps browser and Python-hosted behavior aligned

Cons:

- requires Node in Python-hosted environments
- adds process lifecycle management
- transport errors become part of integration behavior
