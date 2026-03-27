/**
 * Deno sidecar for the WASM sandbox runtime.
 *
 * Reads JSON-line requests from stdin, dispatches to RuntimeCore,
 * writes JSON-line responses to stdout.
 *
 * Run with:
 *   deno run --allow-read --allow-net --allow-write --allow-env --allow-ffi main.ts
 */

import { RuntimeCore } from "@wasm-sandbox/runtime-core";
import { ShellRuntime, type WasmShellLike } from "@wasm-sandbox/runtime-core/shell";
import { PythonRuntime, type PyodideLike } from "@wasm-sandbox/runtime-core/python";
import type { RuntimeRequest } from "@wasm-sandbox/runtime-contract";

// ---- Load wasmsh from web build ----
const WASMSH_DIR = new URL("../../../wasmsh/pkg/web/", import.meta.url);

const wasmshModule = await import(new URL("wasmsh_browser.js", WASMSH_DIR).href);
const wasmBytes = await Deno.readFile(new URL("wasmsh_browser_bg.wasm", WASMSH_DIR));
await wasmshModule.default(wasmBytes);

function createWasmShell(): WasmShellLike {
  return new wasmshModule.WasmShell();
}

// ---- Boot runtime ----
const shell = new ShellRuntime(createWasmShell(), createWasmShell);

const python = new PythonRuntime(async (): Promise<PyodideLike> => {
  const { loadPyodide } = await import("pyodide");
  return loadPyodide() as unknown as Promise<PyodideLike>;
});

const core = new RuntimeCore({ hostMode: "node", shell, python });

// ---- Stdio JSON-line RPC loop ----
const decoder = new TextDecoder();
const encoder = new TextEncoder();

async function readLines(): AsyncIterable<string> {
  const reader = Deno.stdin.readable.getReader();
  let buffer = "";

  return {
    [Symbol.asyncIterator]() {
      return {
        async next(): Promise<IteratorResult<string>> {
          while (true) {
            const nlIdx = buffer.indexOf("\n");
            if (nlIdx !== -1) {
              const line = buffer.slice(0, nlIdx);
              buffer = buffer.slice(nlIdx + 1);
              return { value: line, done: false };
            }
            const { value, done } = await reader.read();
            if (done) {
              if (buffer.length > 0) {
                const last = buffer;
                buffer = "";
                return { value: last, done: false };
              }
              return { value: "", done: true };
            }
            buffer += decoder.decode(value, { stream: true });
          }
        },
      };
    },
  } as AsyncIterable<string>;
}

for await (const line of await readLines()) {
  if (!line.trim()) continue;

  let request: RuntimeRequest;
  try {
    request = JSON.parse(line);
  } catch {
    const errorResponse = {
      id: null,
      error: { code: -32700, message: "Parse error" },
    };
    await Deno.stdout.write(encoder.encode(JSON.stringify(errorResponse) + "\n"));
    continue;
  }

  const response = await core.dispatch(request);
  await Deno.stdout.write(encoder.encode(JSON.stringify(response) + "\n"));

  if (request.method === "close") {
    Deno.exit(0);
  }
}

Deno.exit(0);
