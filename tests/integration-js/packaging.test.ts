import { describe, it, expect } from "vitest";

describe("JS packaging smoke tests", () => {
  it("@wasm-sandbox/runtime-contract exports key types and helpers", async () => {
    const mod = await import("@wasm-sandbox/runtime-contract");
    expect(typeof mod.createHealthRequest).toBe("function");
    expect(typeof mod.createCloseRequest).toBe("function");
    expect(typeof mod.createExecuteRequest).toBe("function");
    expect(typeof mod.createRequest).toBe("function");
    expect(typeof mod.RUNTIME_VERSION).toBe("string");
  });

  it("@wasm-sandbox/runtime-core exports RuntimeCore class", async () => {
    const mod = await import("@wasm-sandbox/runtime-core");
    expect(typeof mod.RuntimeCore).toBe("function");
  });

  it("@wasm-sandbox/runtime-core/shell exports ShellRuntime class", async () => {
    const mod = await import("@wasm-sandbox/runtime-core/shell");
    expect(typeof mod.ShellRuntime).toBe("function");
  });

  it("@wasm-sandbox/runtime-core/python exports PythonRuntime class", async () => {
    const mod = await import("@wasm-sandbox/runtime-core/python");
    expect(typeof mod.PythonRuntime).toBe("function");
  });

  it("@wasm-sandbox/deepagents-sandbox-js exports WasmSandbox class", async () => {
    const mod = await import("@wasm-sandbox/deepagents-sandbox-js");
    expect(typeof mod.WasmSandbox).toBe("function");
  });

  it("WasmSandbox can be instantiated with a RuntimeCore", async () => {
    const { RuntimeCore } = await import("@wasm-sandbox/runtime-core");
    const { WasmSandbox } = await import("@wasm-sandbox/deepagents-sandbox-js");
    const core = new RuntimeCore({ hostMode: "node" });
    const sandbox = new WasmSandbox(core);
    expect(typeof sandbox.id).toBe("string");
    expect(sandbox.isRunning).toBe(true);
  });
});
