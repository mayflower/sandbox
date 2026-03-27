# ADR 0002: Use one shared Emscripten filesystem as the canonical workspace

- Status: Accepted

## Context


wasmsh and Pyodide each need filesystem access. If they keep separate filesystems and synchronize by copy, the runtime will become fragile and race-prone. Deep Agents semantics depend on the agent seeing one coherent workspace.


## Decision


Mount one shared Emscripten-backed workspace at `/workspace` and make both wasmsh and Pyodide operate on it natively.

Backends should treat this workspace as the source of truth. Backend file methods must interact directly with this filesystem rather than shelling out to read/write files.


## Consequences


Pros:

- shell and Python see the same files immediately
- backend file ops are straightforward
- upload/download maps cleanly onto one workspace boundary

Cons:

- runtime boot code must align both engines with the same FS object model
- browser persistence requires explicit sync when using IDBFS/native FS
