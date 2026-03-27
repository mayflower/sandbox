import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sandboxStandardTests } from "@langchain/sandbox-standard-tests";
import { WasmSandbox } from "@wasm-sandbox/deepagents-sandbox-js";
import { ShellRuntime } from "@wasm-sandbox/runtime-core/shell";
import { PythonRuntime } from "@wasm-sandbox/runtime-core/python";
import { WasmShell } from "wasmsh-browser";

// Use describe.sequential for all suites so tests don't run concurrently
// on the shared sandbox
const sequentialDescribe = (describe as any).sequential ?? describe;

sandboxStandardTests({
  name: "WasmSandbox",
  timeout: 30_000,
  sequential: true,
  runner: {
    describe: sequentialDescribe,
    it,
    expect,
    beforeAll,
    afterAll,
  },
  createSandbox: async (options) => {
    const shellFactory = () => new WasmShell();
    const shell = new ShellRuntime(shellFactory(), shellFactory);
    const python = new PythonRuntime();
    return WasmSandbox.create(
      { hostMode: "node", shell, python },
      { initialFiles: options?.initialFiles },
    );
  },
  closeSandbox: async (sandbox) => {
    await sandbox.close();
  },
  resolvePath: (name) => `/workspace/${name}`,
});
