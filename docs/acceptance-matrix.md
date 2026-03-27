# Acceptance matrix

Update this table as prompts go green.

| Capability | Node E2E | Browser E2E | JS adapter | Python adapter | Agent E2E JS | Agent E2E Py | Status |
|---|---|---|---|---|---|---|---|
| Runtime health / close | Green | Green | n/a | n/a | n/a | n/a | Green |
| Shell `execute` basic success/failure | Green | Green | Planned | Planned | Planned | Planned | Partial |
| `python3 -c` execution | Green | Green | Planned | Planned | Planned | Planned | Partial |
| Shell writes visible to Python | Green | Green | Planned | Planned | Planned | Planned | Partial |
| Python writes visible to shell | Green | Green | Planned | Planned | Planned | Planned | Partial |
| Native `read` | Green | Green | Planned | Planned | Planned | Planned | Partial |
| Native `write` create-only | Green | Green | Planned | Planned | Planned | Planned | Partial |
| Native `edit` uniqueness semantics | Green | Planned | Planned | Planned | Planned | Planned | Partial |
| `ls_info` deterministic ordering | Green | Planned | Planned | Planned | n/a | n/a | Partial |
| `glob_info` | Green | Planned | Planned | Planned | n/a | n/a | Partial |
| `grep_raw` invalid-regex behavior | Green | Planned | Planned | Planned | n/a | n/a | Partial |
| Upload text files | Green | Green | Planned | Planned | n/a | n/a | Partial |
| Download binary files | Green | Green | Planned | Planned | n/a | n/a | Partial |
| JS standard tests | n/a | n/a | Green | n/a | n/a | n/a | Green |
| Python standard tests | n/a | n/a | n/a | Green | n/a | n/a | Green |
| Deterministic JS deep agent run | n/a | n/a | n/a | n/a | Green | n/a | Green |
| Deterministic Python deep agent run | n/a | n/a | n/a | n/a | n/a | Green | Green |
| `pip` / `python -m pip` shim | Green | Planned | Planned | Planned | Planned | Planned | Partial |
| Honest install failure for unsupported wheels | Green | Planned | Planned | Planned | Planned | Planned | Partial |
| Output truncation contract | Green | Planned | Planned | Planned | Planned | Planned | Partial |
| Browser persistence with IDBFS | n/a | Green | n/a | n/a | n/a | n/a | Green |
| Worker/sidecar shutdown cleanup | Green | Green | Green | Green | n/a | n/a | Green |

## Exit rule

Do not mark the project complete until every row is green or explicitly documented as deferred from the first milestone.
