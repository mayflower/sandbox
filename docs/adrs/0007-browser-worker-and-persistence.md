# ADR 0007: Browser mode runs in a Web Worker and persists via IDBFS first

- Status: Accepted

## Context


Long-running Pyodide or shell execution should not block the browser UI thread. Browser persistence is desirable, but native FS mounts are browser-specific and require extra permissions.


## Decision


Run the browser runtime inside a Web Worker.

For the first milestone, use IDBFS-backed persistence for `/workspace`. Treat native browser FS mounts as a later enhancement. Keep persistence tests in real Chromium-based browsers through Playwright.


## Consequences


Pros:

- avoids UI blocking
- gives a portable persistence baseline
- keeps the browser story simple for the first release

Cons:

- IDBFS requires explicit sync semantics
- advanced cancellation may depend on browser isolation capabilities
