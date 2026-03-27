import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { RuntimeCore } from "@wasm-sandbox/runtime-core";
import { ShellRuntime } from "@wasm-sandbox/runtime-core/shell";
import { WasmSandbox } from "@wasm-sandbox/deepagents-sandbox-js";
import { WasmShell } from "wasmsh-browser";

let core: RuntimeCore;
let sandbox: WasmSandbox;

beforeAll(() => {
  const shellFactory = () => new WasmShell();
  const shell = new ShellRuntime(shellFactory(), shellFactory);
  core = new RuntimeCore({ hostMode: "node", shell });
  sandbox = new WasmSandbox(core);
});

afterAll(() => {
  // RuntimeCore close handled by test cleanup
});

describe("JS adapter: backend file methods", () => {
  it("write creates file, read returns numbered content", async () => {
    const writeRes = await sandbox.write(
      "/workspace/adapter-test.txt",
      "hello adapter",
    );
    expect(writeRes.error).toBeUndefined();
    expect(writeRes.path).toBe("/workspace/adapter-test.txt");

    const readRes = await sandbox.read("/workspace/adapter-test.txt");
    expect(readRes).toContain("1:");
    expect(readRes).toContain("hello adapter");
  });

  it("lsInfo returns file list", async () => {
    const items = await sandbox.lsInfo("/workspace");
    expect(Array.isArray(items)).toBe(true);
    const paths = items.map((i) => i.path);
    expect(paths).toContain("/workspace/adapter-test.txt");
  });

  it("edit replaces content", async () => {
    const editRes = await sandbox.edit(
      "/workspace/adapter-test.txt",
      "hello",
      "goodbye",
    );
    expect(editRes.error).toBeUndefined();
    expect(editRes.occurrences).toBe(1);

    const readRes = await sandbox.read("/workspace/adapter-test.txt");
    expect(readRes).toContain("goodbye adapter");
  });

  it("grepRaw finds matches", async () => {
    await sandbox.write("/workspace/grep-adapter.txt", "foo\nbar\nfoo-baz");
    const matches = await sandbox.grepRaw("foo", "/workspace/grep-adapter.txt");
    expect(Array.isArray(matches)).toBe(true);
    expect((matches as any[]).length).toBe(2);
  });

  it("globInfo matches patterns", async () => {
    await sandbox.write("/workspace/glob-a.ts", "ts file");
    await sandbox.write("/workspace/glob-b.js", "js file");
    const items = await sandbox.globInfo("**/*.ts", "/workspace");
    const paths = items.map((i) => i.path);
    expect(paths).toContain("glob-a.ts");
    expect(paths).not.toContain("glob-b.js");
  });
});

describe("JS adapter: execute", () => {
  it("returns expected ExecuteResponse shape", async () => {
    const res = await sandbox.execute("echo adapter-exec");
    expect(res.output).toContain("adapter-exec");
    expect(res.exitCode).toBe(0);
    expect(typeof res.truncated).toBe("boolean");
  });
});

describe("JS adapter: upload/download", () => {
  it("uploadFiles and downloadFiles work", async () => {
    const content = new TextEncoder().encode("uploaded via adapter");
    const uploadRes = await sandbox.uploadFiles([
      ["/workspace/upload-adapter.txt", content],
    ]);
    expect(uploadRes).toHaveLength(1);
    expect(uploadRes[0].error).toBeNull();

    const downloadRes = await sandbox.downloadFiles([
      "/workspace/upload-adapter.txt",
    ]);
    expect(downloadRes).toHaveLength(1);
    expect(downloadRes[0].error).toBeNull();
    expect(downloadRes[0].content).not.toBeNull();
    const text = new TextDecoder().decode(downloadRes[0].content!);
    expect(text).toBe("uploaded via adapter");
  });
});

describe("JS adapter: path handling", () => {
  it("file paths remain absolute at the adapter boundary", async () => {
    await sandbox.write("/workspace/abs-path.txt", "absolute");
    const readRes = await sandbox.read("/workspace/abs-path.txt");
    expect(readRes).toContain("absolute");

    const items = await sandbox.lsInfo("/workspace");
    const absItem = items.find((i) => i.path.includes("abs-path"));
    expect(absItem).toBeDefined();
    expect(absItem!.path.startsWith("/")).toBe(true);
  });
});

describe("JS adapter: sandbox identity", () => {
  it("has a unique id from the runtime", () => {
    expect(typeof sandbox.id).toBe("string");
    expect(sandbox.id.length).toBeGreaterThan(0);
  });
});

describe("JS adapter: cross-method shared-FS through adapter", () => {
  it("write visible to execute cat", async () => {
    await sandbox.write("/workspace/adapter-cross.txt", "cross-check");
    const res = await sandbox.execute("cat /workspace/adapter-cross.txt");
    expect(res.output.trim()).toBe("cross-check");
  });

  it("execute creates file visible to read", async () => {
    await sandbox.execute(
      "echo 'exec-created' > /workspace/exec-to-read.txt",
    );
    const readRes = await sandbox.read("/workspace/exec-to-read.txt");
    expect(readRes).toContain("exec-created");
  });
});

describe("JS adapter: batch upload/download binary fidelity", () => {
  it("preserves binary content across batch upload and download", async () => {
    // Create 3 files with different binary patterns
    const files: Array<[string, Uint8Array]> = [
      ["/workspace/batch-a.bin", new Uint8Array([0, 127, 255])],
      ["/workspace/batch-b.bin", new Uint8Array([1, 2, 3, 4, 5])],
      ["/workspace/batch-c.bin", new Uint8Array(256).map((_, i) => i)],
    ];

    const uploadRes = await sandbox.uploadFiles(files);
    expect(uploadRes).toHaveLength(3);
    expect(uploadRes.every((r) => r.error === null)).toBe(true);

    const downloadRes = await sandbox.downloadFiles([
      "/workspace/batch-c.bin",
      "/workspace/batch-a.bin",
      "/workspace/batch-b.bin",
    ]);
    expect(downloadRes).toHaveLength(3);

    // Order matches request order
    expect(downloadRes[0].path).toBe("/workspace/batch-c.bin");
    expect(downloadRes[1].path).toBe("/workspace/batch-a.bin");
    expect(downloadRes[2].path).toBe("/workspace/batch-b.bin");

    // Binary fidelity
    expect(Array.from(downloadRes[1].content!)).toEqual([0, 127, 255]);
    expect(Array.from(downloadRes[2].content!)).toEqual([1, 2, 3, 4, 5]);
    expect(downloadRes[0].content!.length).toBe(256);
    for (let i = 0; i < 256; i++) {
      expect(downloadRes[0].content![i]).toBe(i);
    }
  });
});
