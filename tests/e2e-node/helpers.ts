import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";

const SIDECAR_PATH = resolve(
  import.meta.dirname,
  "../../packages/runtime-deno/main.ts",
);

export function spawnSidecar(): ChildProcess {
  return spawn(
    "deno",
    [
      "run",
      "--allow-read",
      "--allow-net",
      "--allow-write",
      "--allow-env",
      "--allow-ffi",
      "--sloppy-imports",
      SIDECAR_PATH,
    ],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
}

export function sendRequest(
  proc: ChildProcess,
  request: object,
  timeoutMs = 30000,
): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("sendRequest timed out")),
      timeoutMs,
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
    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.stdin!.write(JSON.stringify(request) + "\n");
  });
}

export function killSafe(proc: ChildProcess) {
  try {
    proc.kill();
  } catch {
    // already dead
  }
}
