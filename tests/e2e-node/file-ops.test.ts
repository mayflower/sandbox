import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  createHealthRequest,
  createExecuteRequest,
  createRequest,
  type FileInfo,
  type WriteResult,
  type EditResult,
  type GrepMatch,
} from "@wasm-sandbox/runtime-contract";
import { spawnSidecar, sendRequest, killSafe } from "./helpers.js";

describe("Native file operations E2E", () => {
  let proc: ChildProcess;

  beforeEach(async () => {
    proc = spawnSidecar();
    await sendRequest(proc, createHealthRequest("h-init"));
  });

  afterEach(() => {
    killSafe(proc);
  });

  describe("write", () => {
    it("creates a new file", async () => {
      const res = await sendRequest(
        proc,
        createRequest("w-1", "write", {
          filePath: "/workspace/new-file.txt",
          content: "hello world",
        }),
      );
      const result = res.result as WriteResult;
      expect(result.path).toBe("/workspace/new-file.txt");
      expect(result.error).toBeUndefined();

      // Verify via read
      const readRes = await sendRequest(
        proc,
        createRequest("w-1r", "read", { filePath: "/workspace/new-file.txt" }),
      );
      expect(readRes.result as string).toContain("hello world");
    });

    it("fails if file already exists", async () => {
      // Create first
      await sendRequest(
        proc,
        createRequest("w-2a", "write", {
          filePath: "/workspace/existing.txt",
          content: "first",
        }),
      );
      // Try to create again
      const res = await sendRequest(
        proc,
        createRequest("w-2b", "write", {
          filePath: "/workspace/existing.txt",
          content: "second",
        }),
      );
      const result = res.result as WriteResult;
      expect(result.error).toBeDefined();
      expect(result.error).toContain("already exists");
    });
  });

  describe("read", () => {
    it("returns numbered text lines", async () => {
      await sendRequest(
        proc,
        createRequest("r-setup", "write", {
          filePath: "/workspace/read-test.txt",
          content: "line one\nline two\nline three",
        }),
      );

      const res = await sendRequest(
        proc,
        createRequest("r-1", "read", { filePath: "/workspace/read-test.txt" }),
      );
      const text = res.result as string;
      expect(text).toContain("1:");
      expect(text).toContain("line one");
      expect(text).toContain("2:");
      expect(text).toContain("line two");
      expect(text).toContain("3:");
      expect(text).toContain("line three");
    });

    it("returns error string for missing file", async () => {
      const res = await sendRequest(
        proc,
        createRequest("r-2", "read", { filePath: "/workspace/nonexistent.txt" }),
      );
      const text = res.result as string;
      expect(text).toContain("Error");
      expect(text).toContain("not found");
    });
  });

  describe("edit", () => {
    it("replaces single occurrence", async () => {
      await sendRequest(
        proc,
        createRequest("e-setup", "write", {
          filePath: "/workspace/edit-test.txt",
          content: "hello world",
        }),
      );

      const res = await sendRequest(
        proc,
        createRequest("e-1", "edit", {
          filePath: "/workspace/edit-test.txt",
          oldString: "world",
          newString: "earth",
        }),
      );
      const result = res.result as EditResult;
      expect(result.error).toBeUndefined();
      expect(result.occurrences).toBe(1);

      // Verify
      const readRes = await sendRequest(
        proc,
        createRequest("e-1r", "read", { filePath: "/workspace/edit-test.txt" }),
      );
      expect(readRes.result as string).toContain("hello earth");
    });

    it("fails on multiple occurrences without replaceAll", async () => {
      await sendRequest(
        proc,
        createRequest("e-2s", "write", {
          filePath: "/workspace/edit-multi.txt",
          content: "foo bar foo baz foo",
        }),
      );

      const res = await sendRequest(
        proc,
        createRequest("e-2", "edit", {
          filePath: "/workspace/edit-multi.txt",
          oldString: "foo",
          newString: "qux",
        }),
      );
      const result = res.result as EditResult;
      expect(result.error).toBeDefined();
      expect(result.error).toContain("multiple");
    });

    it("replaces all occurrences with replaceAll=true", async () => {
      await sendRequest(
        proc,
        createRequest("e-3s", "write", {
          filePath: "/workspace/edit-all.txt",
          content: "aaa bbb aaa ccc aaa",
        }),
      );

      const res = await sendRequest(
        proc,
        createRequest("e-3", "edit", {
          filePath: "/workspace/edit-all.txt",
          oldString: "aaa",
          newString: "zzz",
          replaceAll: true,
        }),
      );
      const result = res.result as EditResult;
      expect(result.error).toBeUndefined();
      expect(result.occurrences).toBe(3);

      const readRes = await sendRequest(
        proc,
        createRequest("e-3r", "read", { filePath: "/workspace/edit-all.txt" }),
      );
      expect(readRes.result as string).toContain("zzz bbb zzz ccc zzz");
    });
  });

  describe("lsInfo", () => {
    it("returns deterministic ordering by path", async () => {
      // Create multiple files and dirs
      const execRes = await sendRequest(
        proc,
        createExecuteRequest("ls-setup", "mkdir -p /workspace/ls-test/b && mkdir -p /workspace/ls-test/a"),
      );
      await sendRequest(
        proc,
        createRequest("ls-s1", "write", { filePath: "/workspace/ls-test/c.txt", content: "c" }),
      );
      await sendRequest(
        proc,
        createRequest("ls-s2", "write", { filePath: "/workspace/ls-test/a/x.txt", content: "x" }),
      );

      const res = await sendRequest(
        proc,
        createRequest("ls-1", "lsInfo", { path: "/workspace/ls-test" }),
      );
      const items = res.result as FileInfo[];
      expect(Array.isArray(items)).toBe(true);
      expect(items.length).toBeGreaterThanOrEqual(3);

      // Check sorted by path
      const paths = items.map((i) => i.path);
      const sorted = [...paths].sort();
      expect(paths).toEqual(sorted);
    });
  });

  describe("globInfo", () => {
    it("returns matching files", async () => {
      await sendRequest(
        proc,
        createRequest("g-s1", "write", { filePath: "/workspace/glob-test/a.ts", content: "ts" }),
      );
      await sendRequest(
        proc,
        createRequest("g-s2", "write", { filePath: "/workspace/glob-test/b.js", content: "js" }),
      );
      await sendRequest(
        proc,
        createRequest("g-s3", "write", { filePath: "/workspace/glob-test/c.ts", content: "ts2" }),
      );

      const res = await sendRequest(
        proc,
        createRequest("g-1", "globInfo", { pattern: "**/*.ts", path: "/workspace/glob-test" }),
      );
      const items = res.result as FileInfo[];
      expect(Array.isArray(items)).toBe(true);
      const paths = items.map((i) => i.path);
      expect(paths).toContain("a.ts");
      expect(paths).toContain("c.ts");
      expect(paths).not.toContain("b.js");
    });
  });

  describe("grepRaw", () => {
    it("returns structured matches", async () => {
      await sendRequest(
        proc,
        createRequest("gr-s", "write", {
          filePath: "/workspace/grep-test.txt",
          content: "alpha\nbeta\nalpha-beta\ngamma",
        }),
      );

      const res = await sendRequest(
        proc,
        createRequest("gr-1", "grepRaw", {
          pattern: "alpha",
          path: "/workspace/grep-test.txt",
        }),
      );
      const matches = res.result as GrepMatch[];
      expect(Array.isArray(matches)).toBe(true);
      expect(matches.length).toBe(2);
      expect(matches[0].line).toBe(1);
      expect(matches[0].text).toContain("alpha");
      expect(matches[1].line).toBe(3);
      expect(matches[1].text).toContain("alpha-beta");
    });

    it("uses literal matching, not regex", async () => {
      await sendRequest(
        proc,
        createRequest("gr-s2", "write", {
          filePath: "/workspace/grep-literal.txt",
          content: "price is $100\nno match here",
        }),
      );

      const res = await sendRequest(
        proc,
        createRequest("gr-2", "grepRaw", {
          pattern: "$100",
          path: "/workspace/grep-literal.txt",
        }),
      );
      const matches = res.result as GrepMatch[];
      expect(Array.isArray(matches)).toBe(true);
      expect(matches.length).toBe(1);
      expect(matches[0].text).toContain("$100");
    });
  });
});
