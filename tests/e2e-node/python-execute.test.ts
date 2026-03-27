import { describe, it, expect, afterEach } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  createExecuteRequest,
  createHealthRequest,
  type ExecuteResult,
} from "@wasm-sandbox/runtime-contract";
import { spawnSidecar, sendRequest, killSafe } from "./helpers.js";

describe("Node python execute E2E", () => {
  let proc: ChildProcess;

  afterEach(() => {
    killSafe(proc);
  });

  it("python3 -c print(1+1) prints 2", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-py-1"));

    const res = await sendRequest(
      proc,
      createExecuteRequest("py-1", 'python3 -c "print(1+1)"'),
    );
    const result = res.result as ExecuteResult;

    expect(result.output.trim()).toBe("2");
    expect(result.exitCode).toBe(0);
  });

  it("python3 heredoc prints ok", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-py-2"));

    const res = await sendRequest(
      proc,
      createExecuteRequest(
        "py-2",
        "python3 - <<'PY'\nprint('ok')\nPY",
      ),
    );
    const result = res.result as ExecuteResult;

    expect(result.output.trim()).toBe("ok");
    expect(result.exitCode).toBe(0);
  });

  it("python3 executes a .py file written by shell", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-py-3"));

    const res = await sendRequest(
      proc,
      createExecuteRequest(
        "py-3",
        "printf 'print(5)\\n' > /workspace/t.py && python3 /workspace/t.py",
      ),
    );
    const result = res.result as ExecuteResult;

    expect(result.output.trim()).toBe("5");
    expect(result.exitCode).toBe(0);
  });

  it("python3 -c sees CLI args correctly", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-py-4"));

    const res = await sendRequest(
      proc,
      createExecuteRequest(
        "py-4",
        'python3 -c "import sys; print(sys.argv[1:])" a b',
      ),
    );
    const result = res.result as ExecuteResult;

    expect(result.output).toContain("a");
    expect(result.output).toContain("b");
    expect(result.exitCode).toBe(0);
  });

  it("python3 stderr and traceback are captured", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-py-5"));

    const res = await sendRequest(
      proc,
      createExecuteRequest(
        "py-5",
        'python3 -c "raise RuntimeError(\'boom\')"',
      ),
    );
    const result = res.result as ExecuteResult;

    expect(result.output).toContain("RuntimeError");
    expect(result.output).toContain("boom");
    expect(result.exitCode).not.toBe(0);
  });
});
