import { test, expect } from "@playwright/test";

/** Helper: send request to worker, wait for response by id */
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

function toBase64(str: string): string {
  return btoa(str);
}

test.describe("Browser worker parity", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:3456/");
    // Wait for worker to be ready by sending health and waiting
    const health = await sendAndWait(page, "p-health", "health");
    expect(health.result.ok).toBe(true);
    expect(health.result.hostMode).toBe("browser-worker");
  });

  test("execute echo hello", async ({ page }) => {
    const res = await sendAndWait(page, "p-exec-1", "execute", {
      command: "echo hello",
    });
    expect(res.result.output).toContain("hello");
    expect(res.result.exitCode).toBe(0);
  });

  test("execute python3 -c print(6*7)", async ({ page }) => {
    const res = await sendAndWait(page, "p-exec-2", "execute", {
      command: 'python3 -c "print(6*7)"',
    });
    expect(res.result.output.trim()).toBe("42");
    expect(res.result.exitCode).toBe(0);
  });

  test("shell write then Python read", async ({ page }) => {
    await sendAndWait(page, "p-sw-1", "execute", {
      command: "echo 'browser-shared' > /workspace/browser-a.txt",
    });

    const res = await sendAndWait(page, "p-sw-2", "execute", {
      command: `python3 -c "print(open('/workspace/browser-a.txt').read().strip())"`,
    });
    expect(res.result.output.trim()).toBe("browser-shared");
  });

  test("Python write then shell read", async ({ page }) => {
    await sendAndWait(page, "p-pw-1", "execute", {
      command:
        "python3 - <<'PY'\nwith open('/workspace/browser-b.txt', 'w') as f:\n    f.write('py-browser-data')\nPY",
    });

    const res = await sendAndWait(page, "p-pw-2", "execute", {
      command: "cat /workspace/browser-b.txt",
    });
    expect(res.result.output.trim()).toBe("py-browser-data");
  });

  test("native write and read", async ({ page }) => {
    const writeRes = await sendAndWait(page, "p-wr-1", "write", {
      filePath: "/workspace/native-test.txt",
      content: "native browser content",
    });
    expect(writeRes.result.error).toBeUndefined();

    const readRes = await sendAndWait(page, "p-wr-2", "read", {
      filePath: "/workspace/native-test.txt",
    });
    expect(readRes.result).toContain("native browser content");
  });

  test("upload text and binary, then download", async ({ page }) => {
    // Upload text
    const textB64 = await page.evaluate(() => btoa("browser upload text"));
    await sendAndWait(page, "p-up-1", "uploadFiles", {
      files: [
        { path: "/workspace/up-text.txt", dataBase64: textB64 },
      ],
    });

    // Verify via read
    const readRes = await sendAndWait(page, "p-up-1r", "read", {
      filePath: "/workspace/up-text.txt",
    });
    expect(readRes.result).toContain("browser upload text");

    // Upload binary (bytes 0-9)
    const binaryB64 = await page.evaluate(() => {
      const arr = new Uint8Array(10);
      for (let i = 0; i < 10; i++) arr[i] = i;
      let binary = "";
      for (let i = 0; i < arr.length; i++) binary += String.fromCharCode(arr[i]);
      return btoa(binary);
    });
    await sendAndWait(page, "p-up-2", "uploadFiles", {
      files: [{ path: "/workspace/up-bin.dat", dataBase64: binaryB64 }],
    });

    // Download and verify
    const dlRes = await sendAndWait(page, "p-dl-2", "downloadFiles", {
      paths: ["/workspace/up-bin.dat"],
    });
    expect(dlRes.result[0].error).toBeUndefined();

    // Decode base64 and verify bytes
    const downloadedBytes = await page.evaluate((b64: string) => {
      const binary = atob(b64);
      return Array.from(binary, (c) => c.charCodeAt(0));
    }, dlRes.result[0].dataBase64);
    expect(downloadedBytes).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});
