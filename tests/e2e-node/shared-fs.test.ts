import { describe, it, expect, afterEach } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  createExecuteRequest,
  createHealthRequest,
  type ExecuteResult,
} from "@wasm-sandbox/runtime-contract";
import { spawnSidecar, sendRequest, killSafe } from "./helpers.js";

// Helper: send an execute request and return the result
async function run(
  proc: ChildProcess,
  id: string,
  command: string,
): Promise<ExecuteResult> {
  const res = await sendRequest(proc, createExecuteRequest(id, command));
  return res.result as ExecuteResult;
}

describe("Shared filesystem visibility E2E", () => {
  let proc: ChildProcess;

  afterEach(() => {
    killSafe(proc);
  });

  it("shell writes /workspace/a.txt, Python reads the same file", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-fs-1"));

    // Shell writes
    const writeRes = await run(
      proc,
      "fs-1a",
      "echo 'shared-content-alpha' > /workspace/a.txt",
    );
    expect(writeRes.exitCode).toBe(0);

    // Python reads
    const readRes = await run(
      proc,
      "fs-1b",
      `python3 -c "print(open('/workspace/a.txt').read().strip())"`,
    );
    expect(readRes.output.trim()).toBe("shared-content-alpha");
    expect(readRes.exitCode).toBe(0);
  });

  it("Python writes /workspace/b.txt, shell reads the same file", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-fs-2"));

    // Python writes using a heredoc to avoid escaping issues
    const writeRes = await run(
      proc,
      "fs-2a",
      "python3 - <<'PY'\nwith open('/workspace/b.txt', 'w') as f:\n    f.write('shared-content-beta')\nPY",
    );
    expect(writeRes.exitCode).toBe(0);

    // Shell reads
    const readRes = await run(proc, "fs-2b", "cat /workspace/b.txt");
    expect(readRes.output.trim()).toBe("shared-content-beta");
    expect(readRes.exitCode).toBe(0);
  });

  it("shell creates nested dirs, Python lists and reads them", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-fs-3"));

    // Shell creates nested structure
    await run(
      proc,
      "fs-3a",
      "mkdir -p /workspace/deep/nested/dir && echo 'nested-data' > /workspace/deep/nested/dir/file.txt",
    );

    // Python reads the nested file
    const readRes = await run(
      proc,
      "fs-3b",
      `python3 -c "print(open('/workspace/deep/nested/dir/file.txt').read().strip())"`,
    );
    expect(readRes.output.trim()).toBe("nested-data");
    expect(readRes.exitCode).toBe(0);

    // Python lists the directory
    const listRes = await run(
      proc,
      "fs-3c",
      `python3 -c "import os; print(sorted(os.listdir('/workspace/deep/nested/dir')))"`,
    );
    expect(listRes.output).toContain("file.txt");
    expect(listRes.exitCode).toBe(0);
  });

  it("Python overwrites a file, shell sees new state immediately", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-fs-4"));

    // Shell creates initial file
    await run(
      proc,
      "fs-4a",
      "echo 'version-1' > /workspace/state.txt",
    );

    // Python overwrites it
    await run(
      proc,
      "fs-4b",
      "python3 - <<'PY'\nwith open('/workspace/state.txt', 'w') as f:\n    f.write('version-2')\nPY",
    );

    // Shell reads — must see version-2, not version-1
    const readRes = await run(proc, "fs-4c", "cat /workspace/state.txt");
    expect(readRes.output.trim()).toBe("version-2");
    expect(readRes.exitCode).toBe(0);
  });

  it("binary data written by Python is read byte-for-byte by shell", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-fs-5"));

    // Python writes known binary bytes
    await run(
      proc,
      "fs-5a",
      "python3 - <<'PY'\nwith open('/workspace/bin.dat', 'wb') as f:\n    f.write(bytes([0, 1, 2, 255, 254, 253]))\nPY",
    );

    // Shell reads and Python verifies the round-trip
    const readRes = await run(
      proc,
      "fs-5b",
      `python3 -c "data = open('/workspace/bin.dat', 'rb').read(); print(list(data))"`,
    );
    expect(readRes.output.trim()).toBe("[0, 1, 2, 255, 254, 253]");
    expect(readRes.exitCode).toBe(0);
  });
});
