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

describe("pip shim E2E", () => {
  let proc: ChildProcess;

  afterEach(() => {
    killSafe(proc);
  });

  it("pip install snowballstemmer succeeds", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-pip-1"));

    const result = await run(proc, "pip-1", "pip install snowballstemmer");
    expect(result.exitCode).toBe(0);
    expect(result.output.toLowerCase()).toContain("install");
  }, 60000);

  it("python3 -m pip install snowballstemmer succeeds equivalently", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-pip-2"));

    const result = await run(proc, "pip-2", "python3 -m pip install snowballstemmer");
    expect(result.exitCode).toBe(0);
  }, 60000);

  it("import works after pip install in the same session", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-pip-3"));

    // Install first
    await run(proc, "pip-3a", "pip install snowballstemmer");

    // Then import and use
    const result = await run(
      proc,
      "pip-3b",
      'python3 -c "import snowballstemmer; s = snowballstemmer.stemmer(\'english\'); print(s.stemWord(\'running\'))"',
    );
    expect(result.exitCode).toBe(0);
    expect(result.output.trim()).toBe("run");
  }, 60000);

  it("unsupported native package install fails with honest error", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-pip-4"));

    const result = await run(proc, "pip-4", "pip install numpy-not-real-package-xyz");
    expect(result.exitCode).not.toBe(0);
    expect(result.output.length).toBeGreaterThan(0);
  }, 60000);

  it("built-in Pyodide package can be loaded without error", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-pip-5"));

    // micropip itself is built into Pyodide
    const result = await run(proc, "pip-5", "pip install micropip");
    expect(result.exitCode).toBe(0);

    // Verify it's importable
    const importRes = await run(
      proc,
      "pip-5b",
      'python3 -c "import micropip; print(\'micropip ok\')"',
    );
    expect(importRes.output.trim()).toBe("micropip ok");
  }, 60000);
});
