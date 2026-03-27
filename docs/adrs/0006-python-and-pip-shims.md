# ADR 0006: Provide honest `python` and `pip` shims over Pyodide

- Status: Accepted

## Context


Deep Agents commonly relies on shell execution patterns like `python3 -c`, `python script.py`, and `python -m ...`. Users will also expect `pip install ...` to exist. Pyodide cannot provide full CPython-on-Linux process behavior, and micropip only supports pure Python wheels or Pyodide-compatible wasm wheels.


## Decision


Expose `python`, `python3`, `pip`, and `python -m pip` as shell commands.

Implement them as in-process shims over Pyodide and micropip.

The shims must be truthful:

- succeed for supported cases
- fail clearly for unsupported packages or unsupported Python features
- never pretend to have installed a package when Pyodide could not


## Consequences


Pros:

- gives the agent familiar commands
- matches common Deep Agents execution patterns
- keeps limitations explicit

Cons:

- users may still assume Linux-like semantics
- package support remains constrained by Pyodide
