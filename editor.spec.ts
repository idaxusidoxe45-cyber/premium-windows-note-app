import { test, expect } from "@playwright/test";
const url = "http://localhost:4173";
test.beforeEach(async ({ page }) => {
  await page.goto(url);
  await expect(page.locator(".save")).toContainText("Сохранено");
});
test("pen, undo, redo, restore, quick text", async ({ page: p }) => {
  await p.locator(".new").click();
  const objects = p.locator(".paper > g > g:first-child > g");
  await expect(objects).toHaveCount(0);
  await p.mouse.move(501, 308);
  await p.mouse.down();
  await p.mouse.move(780, 400, { steps: 10 });
  await p.mouse.up();
  await expect(objects).toHaveCount(1);
  await p.keyboard.press("Control+z");
  await expect(objects).toHaveCount(0);
  await p.keyboard.press("Control+y");
  await expect(objects).toHaveCount(1);
  await p.keyboard.press("A");
  await p.locator("textarea").fill("Тест заметки");
  await p.keyboard.press("Control+Enter");
  await expect(p.locator(".save")).toContainText("Сохранено");
  await p.reload();
  await expect(p.locator(".paper")).toContainText("Тест заметки");
  await expect(objects).toHaveCount(2);
});
test("page specific notes survive reloading", async ({ page: p, context }) => {
  const d = await context.newPage();
  await d.setContent('<h1 style="break-after:page">First</h1><h1>Second</h1>');
  const buffer = await d.pdf();
  await d.close();
  await p.bringToFront();
  await p.locator(".new").click();
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: "book.pdf", mimeType: "application/pdf", buffer });
  const nav = p.locator(".page");
  await expect(nav).toContainText("1 / 2");
  await p.getByTitle("Перо", { exact: true }).click();
  await p.mouse.move(700, 305);
  await p.mouse.down();
  await p.mouse.move(770, 380, { steps: 10 });
  await p.mouse.up();
  const paths = p.locator(".paper path");
  await expect(paths).toHaveCount(1);
  await nav.locator("button").last().click();
  await expect(nav).toContainText("2 / 2");
  await expect(paths).toHaveCount(0);
  await expect(p.locator(".save")).toContainText("Сохранено");
  await p.reload();
  await expect(nav).toContainText("2 / 2");
  await nav.locator("button").first().click();
  await expect(paths).toHaveCount(1);
});
test("export sample", async ({ page: p }) => {
  p.on("dialog", async (d) => {
    console.log(d.message());
    await d.dismiss();
  });
  for (const format of ["SVG", "PNG", "JPEG"]) {
    await p.locator(".export").click();
    await p.getByRole("button", { name: format, exact: true }).click();
    const dl = p.waitForEvent("download", { timeout: 5000 });
    await p.getByText("Скачать " + format).click();
    expect((await dl).suggestedFilename()).toContain(format.toLowerCase());
  }
});
test("create project, add and move canvas", async ({ page: p }) => {
  await p.getByTitle("Новый проект").click();
  await p.locator(".dialog input").fill("Проверка");
  await p.keyboard.press("Enter");
  await p.locator(".tree > button").last().click();
  await expect(p.locator(".crumb")).toContainText("Проверка");
  await p.getByTitle("Ещё").click();
  await p.getByText("Переместить").click();
  await p.locator(".dialog").getByText("Работа").click();
  await expect(p.locator(".crumb")).toContainText("Работа");
});
test("lasso crosses only the middle of a stroke", async ({ page: p }) => {
  await p.locator(".new").click();
  async function drag(pts: number[][]) {
    await p.mouse.move(pts[0][0], pts[0][1]);
    await p.mouse.down();
    for (let [x, y] of pts.slice(1)) await p.mouse.move(x, y, { steps: 5 });
    await p.mouse.up();
  }
  await drag([
    [540, 300],
    [920, 300],
  ]);
  await p.getByTitle("Лассо").click();
  await drag([
    [625, 260],
    [655, 260],
    [655, 350],
    [625, 350],
    [625, 260],
  ]);
  await expect(p.locator(".selection span")).toHaveText("1");
  await p.keyboard.press("Delete");
  await expect(p.locator(".paper path")).toHaveCount(0);
});
test("synthetic pen pressure saved", async ({ page: p }) => {
  await p.locator(".new").click();
  const session = await p.context().newCDPSession(p);
  for (const [i, force] of [0.1, 0.3, 0.6, 0.8, 0].entries()) {
    await session.send("Input.dispatchMouseEvent", {
      type: i === 0 ? "mousePressed" : i === 4 ? "mouseReleased" : "mouseMoved",
      button: "left",
      buttons: i === 4 ? 0 : 1,
      x: 630 + i * 20,
      y: 330,
      pointerType: "pen",
      force,
    });
  }
  await expect(p.locator(".save")).toContainText("Сохранено");
  const pressures = await p.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const db = indexedDB.open("keyval-store");
        db.onsuccess = () => {
          let r = db.result
            .transaction("keyval")
            .objectStore("keyval")
            .get("luma.workspace.1");
          r.onsuccess = () =>
            resolve(r.result.boards[0].items[0].p.map((v: number[]) => v[2]));
        };
      }),
  );
  expect(Math.max(...pressures)).toBeGreaterThan(0.7);
  expect(pressures[0]).toBeLessThan(0.2);
});
test("draw and hold, undo conversion", async ({ page: p }) => {
  await p.locator(".new").click();
  await p.mouse.move(515, 320);
  await p.mouse.down();
  await p.mouse.move(780, 400, { steps: 12 });
  await p.waitForTimeout(710);
  await p.mouse.up();
  await expect(p.locator(".paper polyline")).toHaveCount(1);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".paper path")).toHaveCount(1);
});
