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

test("browser worker responds to health request", async ({ page }) => {
  await page.goto("http://localhost:3456/");

  const response = await sendAndWait(page, "browser-health-1", "health");

  expect(response.id).toBe("browser-health-1");
  expect(response.result).toBeDefined();
  expect(response.result.ok).toBe(true);
  expect(response.result.hostMode).toBe("browser-worker");
});

test("browser worker responds to close request", async ({ page }) => {
  await page.goto("http://localhost:3456/");

  // Wait for worker init first
  await sendAndWait(page, "h-pre", "health");

  const response = await sendAndWait(page, "browser-close-1", "close");

  expect(response.id).toBe("browser-close-1");
  expect(response.result).toBeDefined();
  expect(response.result.closed).toBe(true);
});
