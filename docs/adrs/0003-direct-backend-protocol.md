# ADR 0003: Final adapters implement backend protocols directly, not through BaseSandbox

- Status: Accepted

## Context


Deep Agents documents `BaseSandbox` as a convenience layer that derives filesystem operations from `execute()`. That is useful for remote VM providers, but this project owns a shared filesystem and can implement file operations natively.


## Decision


Use `BaseSandbox` only as a temporary reference if it accelerates the earliest spike.

For the production adapter surface, implement the backend protocol methods directly:

- `ls_info`
- `read`
- `write`
- `edit`
- `glob_info`
- `grep_raw`

Add `execute`, `uploadFiles/upload_files`, and `downloadFiles/download_files` on top for sandbox behavior.


## Consequences


Pros:

- avoids shell round-trips for file tools
- avoids forcing Python helper scripts into the final design
- easier to keep semantics aligned between JS and Python adapters

Cons:

- slightly more code up front
- must own deterministic ordering and error formatting ourselves
