import { test, expect } from "@playwright/test";

test("hidden tab flushes pending settings without a debounce timer", async ({ page }) => {
  await page.goto(process.env.EDITOR_URL || "http://localhost:4173");
  const status = page.locator(".save");
  await expect(status).toContainText("Сохранено");
  await page.getByTitle("Тема оформления").click();
  await page.evaluate(() => {
    const original = window.setTimeout.bind(window);
    window.setTimeout = ((callback: TimerHandler, ms?: number, ...args: unknown[]) =>
      original(callback, ms === 180 ? 60000 : ms, ...args)) as typeof window.setTimeout;
  });
  const diagnostic = page.getByLabel("Диагностика Draw & Hold");
  await diagnostic.check();
  await expect(status).toContainText("Сохранение…");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(status).toContainText("Сохранено");
  await page.reload();
  await expect(status).toContainText("Сохранено");
  await page.getByTitle("Тема оформления").click();
  await expect(diagnostic).toBeChecked();
});
