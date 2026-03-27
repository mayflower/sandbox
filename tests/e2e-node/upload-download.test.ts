import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  createHealthRequest,
  createExecuteRequest,
  createRequest,
  type FileUploadResponse,
  type FileDownloadResponse,
} from "@wasm-sandbox/runtime-contract";
import { spawnSidecar, sendRequest, killSafe } from "./helpers.js";

function toBase64(data: Uint8Array | string): string {
  if (typeof data === "string") {
    return Buffer.from(data, "utf-8").toString("base64");
  }
  return Buffer.from(data).toString("base64");
}

function fromBase64(b64: string): Uint8Array {
  return new Uint8Array(Buffer.from(b64, "base64"));
}

describe("Upload and download E2E", () => {
  let proc: ChildProcess;

  beforeEach(async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-init"));
  });

  afterEach(() => {
    killSafe(proc);
  });

  it("upload text file, then read via runtime read", async () => {
    const content = "seeded content from upload";
    const res = await sendRequest(
      proc,
      createRequest("up-1", "uploadFiles", {
        files: [{ path: "/workspace/seed.txt", dataBase64: toBase64(content) }],
      }),
    );
    const results = res.result as FileUploadResponse[];
    expect(results).toHaveLength(1);
    expect(results[0].path).toBe("/workspace/seed.txt");
    expect(results[0].error).toBeUndefined();

    // Verify via runtime read
    const readRes = await sendRequest(
      proc,
      createRequest("up-1r", "read", { filePath: "/workspace/seed.txt" }),
    );
    expect(readRes.result as string).toContain("seeded content from upload");
  });

  it("upload binary, download, verify byte-for-byte equality", async () => {
    // Create a binary blob with all byte values 0-255
    const binary = new Uint8Array(256);
    for (let i = 0; i < 256; i++) binary[i] = i;

    await sendRequest(
      proc,
      createRequest("up-2", "uploadFiles", {
        files: [{ path: "/workspace/binary.dat", dataBase64: toBase64(binary) }],
      }),
    );

    const dlRes = await sendRequest(
      proc,
      createRequest("dl-2", "downloadFiles", {
        paths: ["/workspace/binary.dat"],
      }),
    );
    const results = dlRes.result as FileDownloadResponse[];
    expect(results).toHaveLength(1);
    expect(results[0].path).toBe("/workspace/binary.dat");
    expect(results[0].error).toBeUndefined();
    expect(results[0].dataBase64).toBeDefined();

    const downloaded = fromBase64(results[0].dataBase64!);
    expect(downloaded.length).toBe(256);
    for (let i = 0; i < 256; i++) {
      expect(downloaded[i]).toBe(i);
    }
  });

  it("download missing path returns structured error", async () => {
    const res = await sendRequest(
      proc,
      createRequest("dl-3", "downloadFiles", {
        paths: ["/workspace/nope.txt"],
      }),
    );
    const results = res.result as FileDownloadResponse[];
    expect(results).toHaveLength(1);
    expect(results[0].path).toBe("/workspace/nope.txt");
    expect(results[0].error).toBeDefined();
    expect(results[0].dataBase64).toBeUndefined();
  });

  it("batch upload/download preserves order", async () => {
    // Upload 3 files
    await sendRequest(
      proc,
      createRequest("up-4", "uploadFiles", {
        files: [
          { path: "/workspace/batch/a.txt", dataBase64: toBase64("aaa") },
          { path: "/workspace/batch/b.txt", dataBase64: toBase64("bbb") },
          { path: "/workspace/batch/c.txt", dataBase64: toBase64("ccc") },
        ],
      }),
    );

    // Download in reverse order
    const dlRes = await sendRequest(
      proc,
      createRequest("dl-4", "downloadFiles", {
        paths: [
          "/workspace/batch/c.txt",
          "/workspace/batch/a.txt",
          "/workspace/batch/b.txt",
        ],
      }),
    );
    const results = dlRes.result as FileDownloadResponse[];
    expect(results).toHaveLength(3);
    expect(results[0].path).toBe("/workspace/batch/c.txt");
    expect(results[1].path).toBe("/workspace/batch/a.txt");
    expect(results[2].path).toBe("/workspace/batch/b.txt");
  });

  it("uploaded files are visible to shell and Python", async () => {
    await sendRequest(
      proc,
      createRequest("up-5", "uploadFiles", {
        files: [{ path: "/workspace/visible.txt", dataBase64: toBase64("upload-check") }],
      }),
    );

    // Shell can read it
    const shellRes = await sendRequest(
      proc,
      createExecuteRequest("up-5s", "cat /workspace/visible.txt"),
    );
    expect((shellRes.result as any).output).toContain("upload-check");

    // Python can read it
    const pyRes = await sendRequest(
      proc,
      createExecuteRequest(
        "up-5p",
        `python3 -c "print(open('/workspace/visible.txt').read().strip())"`,
      ),
    );
    expect((pyRes.result as any).output.trim()).toBe("upload-check");
  });
});
