import { describe, it, expect, afterEach } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  createExecuteRequest,
  createHealthRequest,
  type ExecuteResult,
} from "@wasm-sandbox/runtime-contract";
import { spawnSidecar, sendRequest, killSafe } from "./helpers.js";

describe("Node shell execute E2E", () => {
  let proc: ChildProcess;

  afterEach(() => {
    killSafe(proc);
  });

  it("execute echo hello returns output with exitCode 0", async () => {
    proc = spawnSidecar();

    // Wait for sidecar to be ready
    const health = await sendRequest(proc, createHealthRequest("h-1"));
    expect((health.result as any).ok).toBe(true);

    const res = await sendRequest(
      proc,
      createExecuteRequest("exec-1", "echo hello"),
    );
    const result = res.result as ExecuteResult;

    expect(result.output).toContain("hello");
    expect(result.exitCode).toBe(0);
    expect(result.truncated).toBe(false);
  });

  it("execute pipe: printf piped to grep", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-2"));

    const res = await sendRequest(
      proc,
      createExecuteRequest("exec-2", "printf 'apple\\nbanana\\ncherry\\n' | grep banana"),
    );
    const result = res.result as ExecuteResult;

    expect(result.output.trim()).toBe("banana");
    expect(result.exitCode).toBe(0);
  });

  it("unknown command returns non-zero exit code with error output", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-3"));

    const res = await sendRequest(
      proc,
      createExecuteRequest("exec-3", "nonexistent_command_xyz"),
    );
    const result = res.result as ExecuteResult;

    expect(result.exitCode).not.toBe(0);
    expect(result.output.length).toBeGreaterThan(0);
  });

  it("redirection: echo > file && cat file", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-4"));

    const res = await sendRequest(
      proc,
      createExecuteRequest(
        "exec-4",
        "echo hi > /workspace/x.txt && cat /workspace/x.txt",
      ),
    );
    const result = res.result as ExecuteResult;

    expect(result.output).toContain("hi");
    expect(result.exitCode).toBe(0);
  });

  it("stdout and stderr are both captured", async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-5"));

    const res = await sendRequest(
      proc,
      createExecuteRequest(
        "exec-5",
        "echo out-msg && echo err-msg >&2",
      ),
    );
    const result = res.result as ExecuteResult;

    expect(result.output).toContain("out-msg");
    expect(result.output).toContain("err-msg");
    expect(result.exitCode).toBe(0);
  });
});
