import { test, expect } from "@playwright/test";

async function sendAndWait(page: any, id: string, method: string, params?: any) {
  await page.evaluate(
    ({ id, method, params }: any) => {
      (window as any).__sendToWorker({ id, method, params });
    },
    { id, method, params },
  );

  const response = await page.waitForFunction(
    (id: string) => (window as any).__workerResponses?.[id],
    id,
    { timeout: 60_000 },
  );
  return response.jsonValue();
}

test.describe("Browser persistence with IndexedDB", () => {
  test("files persist across worker restarts", async ({ page }) => {
    // --- Phase 1: Write files and persist ---
    await page.goto("http://localhost:3456/");
    const health1 = await sendAndWait(page, "p1-health", "health");
    expect(health1.result.ok).toBe(true);

    // Write a file via native write
    await sendAndWait(page, "p1-write", "write", {
      filePath: "/workspace/persisted.txt",
      content: "persistent-data-check",
    });

    // Write another via execute
    await sendAndWait(page, "p1-exec", "execute", {
      command: "echo 'shell-persisted' > /workspace/shell-file.txt",
    });

    // Trigger explicit persistence sync
    const persistRes = await sendAndWait(page, "p1-persist", "persist");
    expect(persistRes.result?.ok).toBe(true);

    // --- Phase 2: Recreate worker and restore ---
    // Navigate away and back to get a fresh worker
    await page.goto("about:blank");
    await page.goto("http://localhost:3456/");

    // Wait for the new worker to be ready
    const health2 = await sendAndWait(page, "p2-health", "health");
    expect(health2.result.ok).toBe(true);
    // Should be a different runtime (new worker)
    expect(health2.result.runtimeId).not.toBe(health1.result.runtimeId);

    // Restore persisted state
    const restoreRes = await sendAndWait(page, "p2-restore", "restore");
    expect(restoreRes.result?.ok).toBe(true);

    // --- Phase 3: Verify files survived ---
    const readRes = await sendAndWait(page, "p2-read", "read", {
      filePath: "/workspace/persisted.txt",
    });
    expect(readRes.result).toContain("persistent-data-check");

    const catRes = await sendAndWait(page, "p2-cat", "execute", {
      command: "cat /workspace/shell-file.txt",
    });
    expect(catRes.result.output).toContain("shell-persisted");
  });

  test("non-persisted temp data does not survive restart", async ({ page }) => {
    // --- Phase 1: Write a temp file but DON'T persist ---
    await page.goto("http://localhost:3456/");
    await sendAndWait(page, "t1-health", "health");

    await sendAndWait(page, "t1-write", "write", {
      filePath: "/workspace/temp-only.txt",
      content: "should-not-persist",
    });

    // Do NOT call persist

    // --- Phase 2: Recreate worker ---
    await page.goto("about:blank");
    await page.goto("http://localhost:3456/");
    await sendAndWait(page, "t2-health", "health");

    // Don't call restore either — fresh start

    // --- Phase 3: Temp file should not exist ---
    const readRes = await sendAndWait(page, "t2-read", "read", {
      filePath: "/workspace/temp-only.txt",
    });
    expect(readRes.result).toContain("not found");
  });
});
