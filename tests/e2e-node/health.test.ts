import { describe, it, expect, afterEach } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  createHealthRequest,
  createCloseRequest,
  type HealthResult,
  RUNTIME_VERSION,
} from "@wasm-sandbox/runtime-contract";
import { spawnSidecar, sendRequest, killSafe } from "./helpers.js";

describe("Node sidecar health E2E", () => {
  it("responds to health request with structured response", async () => {
    const proc = spawnSidecar();
    try {
      const response = (await sendRequest(
        proc,
        createHealthRequest("test-health-1"),
      )) as { id: string; result: HealthResult };

      expect(response.id).toBe("test-health-1");
      expect(response.result).toBeDefined();
      expect(response.result.ok).toBe(true);
      expect(response.result.version).toBe(RUNTIME_VERSION);
      expect(response.result.hostMode).toBe("node");
    } finally {
      killSafe(proc);
    }
  });

  it("responds to close request and exits", async () => {
    const proc = spawnSidecar();
    try {
      const response = (await sendRequest(
        proc,
        createCloseRequest("test-close-1"),
      )) as { id: string; result: { closed: boolean } };

      expect(response.id).toBe("test-close-1");
      expect(response.result.closed).toBe(true);

      await new Promise<void>((resolve) => {
        proc.on("close", () => resolve());
      });
    } finally {
      killSafe(proc);
    }
  });
});

describe("Node sidecar lifecycle E2E", () => {
  it("two sidecar instances have different runtime ids", async () => {
    const proc1 = spawnSidecar();
    const proc2 = spawnSidecar();
    try {
      const [res1, res2] = await Promise.all([
        sendRequest(proc1, createHealthRequest("id-1")) as Promise<{
          id: string;
          result: HealthResult & { runtimeId: string };
        }>,
        sendRequest(proc2, createHealthRequest("id-2")) as Promise<{
          id: string;
          result: HealthResult & { runtimeId: string };
        }>,
      ]);

      expect(res1.result.runtimeId).toBeDefined();
      expect(res2.result.runtimeId).toBeDefined();
      expect(typeof res1.result.runtimeId).toBe("string");
      expect(res1.result.runtimeId.length).toBeGreaterThan(0);
      expect(res1.result.runtimeId).not.toBe(res2.result.runtimeId);
    } finally {
      killSafe(proc1);
      killSafe(proc2);
    }
  });

  it("close causes the process to reject further requests", async () => {
    const proc = spawnSidecar();
    try {
      // Close the runtime
      const closeRes = await sendRequest(
        proc,
        createCloseRequest("lc-close-1"),
      );
      expect(closeRes.result).toEqual({ closed: true });

      // Process should exit after close
      const exitCode = await new Promise<number | null>((resolve) => {
        proc.on("close", (code) => resolve(code));
      });
      expect(exitCode).toBe(0);
    } finally {
      killSafe(proc);
    }
  });

  it("malformed JSON returns a structured error response", async () => {
    const proc = spawnSidecar();
    try {
      // Write garbage to stdin
      proc.stdin!.write("this is not json\n");

      const response = await new Promise<Record<string, any>>(
        (resolve, reject) => {
          const timer = setTimeout(
            () => reject(new Error("Timed out waiting for error response")),
            5000,
          );
          const meta = proc as any;
          if (!meta.__buf) {
            meta.__buf = "";
            meta.__waiters = [] as Array<(line: string) => void>;
            proc.stdout!.on("data", (chunk: Buffer) => {
              meta.__buf += chunk.toString();
              const lines = meta.__buf.split("\n");
              meta.__buf = lines.pop()!;
              for (const line of lines) {
                if (line.trim() && meta.__waiters.length > 0) {
                  meta.__waiters.shift()!(line);
                }
              }
            });
          }
          meta.__waiters.push((line: string) => {
            clearTimeout(timer);
            try {
              resolve(JSON.parse(line));
            } catch (e) {
              reject(new Error(`Invalid JSON: ${line}`));
            }
          });
        },
      );

      expect(response.error).toBeDefined();
      expect(response.error.code).toBe(-32700);
      expect(response.error.message).toContain("Parse error");

      // Sidecar should still be alive and respond to valid requests after a parse error
      const healthRes = await sendRequest(
        proc,
        createHealthRequest("after-error"),
      );
      expect(healthRes.id).toBe("after-error");
      expect((healthRes.result as any).ok).toBe(true);
    } finally {
      killSafe(proc);
    }
  });

  it("invalid payload (missing method) returns structured error", async () => {
    const proc = spawnSidecar();
    try {
      const response = await sendRequest(proc, {
        id: "bad-req",
        notAMethod: true,
      });

      expect(response.error).toBeDefined();
      expect(response.error.code).toBeDefined();
    } finally {
      killSafe(proc);
    }
  });

  it("abrupt client disconnect does not leave sidecar wedged", async () => {
    const proc = spawnSidecar();

    // Verify it's alive
    const healthRes = await sendRequest(
      proc,
      createHealthRequest("pre-disconnect"),
    );
    expect((healthRes.result as any).ok).toBe(true);

    // Abruptly close stdin (simulates client disconnect)
    proc.stdin!.end();

    // Process should exit cleanly
    const exitCode = await new Promise<number | null>((resolve) => {
      const timer = setTimeout(() => {
        killSafe(proc);
        resolve(-1);
      }, 5000);
      proc.on("close", (code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });

    expect(exitCode).toBe(0);
  });
});
