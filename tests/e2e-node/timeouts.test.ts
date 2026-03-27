import { describe, it, expect, afterEach } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  createExecuteRequest,
  createHealthRequest,
  type ExecuteResult,
} from "@wasm-sandbox/runtime-contract";
import { spawnSidecar, sendRequest, killSafe } from "./helpers.js";

async function run(
  proc: ChildProcess,
  id: string,
  command: string,
): Promise<ExecuteResult> {
  const res = await sendRequest(proc, createExecuteRequest(id, command));
  return res.result as ExecuteResult;
}

describe("Output truncation E2E", () => {
  let proc: ChildProcess;

  afterEach(() => {
    killSafe(proc);
  });

  it("large output sets truncated=true and caps output size", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-trunc-1"));

    // Generate output that exceeds the 100KB limit using Python for speed
    const result = await run(
      proc,
      "trunc-1",
      "python3 - <<'PY'\nfor i in range(2000):\n    print(f'line-{i:04d}-' + 'x' * 80)\nPY",
    );

    expect(result.truncated).toBe(true);
    // Output should be capped at ~50KB + truncation message
    expect(result.output.length).toBeLessThan(60000);
    expect(result.output.length).toBeGreaterThan(1000);
    // Should contain early lines
    expect(result.output).toContain("line-0000");
  });

  it("small output keeps truncated=false", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-trunc-2"));

    const result = await run(proc, "trunc-2", "echo short-output");
    expect(result.truncated).toBe(false);
    expect(result.output.trim()).toBe("short-output");
  });

  it("Python output truncation works the same way", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-trunc-3"));

    const result = await run(
      proc,
      "trunc-3",
      "python3 - <<'PY'\nfor i in range(3000):\n    print(f'py-line-{i:04d}-' + 'x' * 80)\nPY",
    );

    expect(result.truncated).toBe(true);
    expect(result.output).toContain("py-line-0000");
  });

  it("sidecar remains usable after truncated output", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-trunc-4"));

    // Generate large output using Python for speed
    await run(
      proc,
      "trunc-4a",
      "python3 - <<'PY'\nfor i in range(2000):\n    print(f'line-{i:04d}-padding')\nPY",
    );

    // Next command should work fine
    const result = await run(proc, "trunc-4b", "echo still-works");
    expect(result.output.trim()).toBe("still-works");
    expect(result.exitCode).toBe(0);
    expect(result.truncated).toBe(false);
  });
});
