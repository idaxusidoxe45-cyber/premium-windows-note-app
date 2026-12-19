import { test, expect } from "@playwright/test";
const url = process.env.EDITOR_URL || "http://localhost:4173";
test.beforeEach(async ({ page: p }) => {
  await p.goto(url);
  await expect(p.locator(".save")).toContainText("Сохранено");
});
test("system and override persist", async ({ page: p }) => {
  await p.emulateMedia({ colorScheme: "dark" });
  await p.getByTitle("Тема оформления").click();
  await p.getByText("Системная").click();
  await p.getByTitle("Закрыть").click();
  await expect(p.locator(".paper")).toHaveCSS(
    "background-color",
    "rgb(34, 36, 43)",
  );
  await p.getByTitle("Фон холста").click();
  await p.getByText("Белый", { exact: true }).click();
  await p.getByTitle("Закрыть").click();
  await expect(p.locator(".save")).toContainText("Сохранено");
  await p.reload();
  await expect(p.locator(".paper")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(p.locator(".app")).toHaveClass(/system/);
});
test("import native recording as new board", async ({ page: p }) => {
  await p.getByTitle("Тема оформления").click();
  await p.getByText("Проба пера · Windows x64").click();
  await p
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles({
      name: "ink.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          strokes: [
            [0, 1, 2].map((i) => ({
              x: 50 * i,
              y: 10 * i,
              time: i,
              pressure: 350 * i,
              flags: 0,
            })),
          ],
        }),
      ),
    });
  await expect(p.locator(".paper path")).toHaveCount(1);
  await expect(p.locator(".title")).toContainText("Проба пера");
  await expect(p.getByText("Поездка в Италию")).toBeVisible();
});
const radial = (n: number, r: number, h = r, star = false) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = (2 * Math.PI * i) / n,
      f = star && i % 2 ? 0.43 : 1;
    return [r * f * Math.cos(t), h * f * Math.sin(t)];
  });
const cases: [string, number[][]][] = [
  [
    "Линия",
    [
      [-140, 0],
      [140, 0],
    ],
  ],
  [
    "Стрелка",
    [
      [-130, 0],
      [110, 0],
      [67, -25],
      [110, 0],
      [67, 25],
    ],
  ],
  ["Круг", radial(32, 105)],
  ["Эллипс", radial(32, 140, 80)],
  [
    "Прямоугольник",
    [
      [-120, -60],
      [120, -60],
      [120, 60],
      [-120, 60],
      [-120, -60],
    ],
  ],
  [
    "Квадрат",
    [
      [-90, -90],
      [90, -90],
      [90, 90],
      [-90, 90],
      [-90, -90],
    ],
  ],
  ["Треугольник", radial(3, 110)],
  ["Звезда", radial(10, 115, 115, true)],
  ["Многоугольник", radial(6, 120)],
  [
    "Ломаная",
    [
      [-130, 0],
      [0, -90],
      [120, 10],
    ],
  ],
  [
    "почерк",
    [
      [-15, 0],
      [-8, -20],
      [0, 0],
      [8, -20],
      [14, 0],
    ],
  ],
];
for (const [name, ps] of cases)
  test("hold: " + name, async ({ page: p }) => {
    await p.locator(".new").click();
    const [x, y] = ps[0];
    await p.mouse.move(700 + x, 340 + y);
    await p.mouse.down();
    for (const [i, j] of ps.slice(1))
      await p.mouse.move(700 + i, 340 + j, { steps: ps.length > 10 ? 1 : 5 });
    await p.waitForTimeout(350);
    const [u, v] = ps.at(-1)!;
    await p.mouse.move(701 + u, 341 + v);
    await p.waitForTimeout(330);
    await p.mouse.up();
    if (name === "почерк")
      await expect(p.locator(".paper path")).toHaveCount(1);
    else
      await expect(p.locator(".paper [data-shape]")).toHaveAttribute(
        "data-shape",
        name,
        { timeout: 1000 },
      );
  });
for (const width of [1, 16, 128])
  test("ring coverage " + width, async ({ page: p }) => {
    await p.locator(".new").click();
    await p.getByTitle("Перо", { exact: true }).click();
    await p.locator(".options input[type=range]").fill(String(width));
    const pts = radial(100, 124).map(([x, y]) => [
      Math.round(x),
      Math.round(y),
    ]);
    await p.mouse.move(824, 320);
    await p.mouse.down();
    for (const [x, y] of pts.slice(1)) await p.mouse.move(700 + x, 320 + y);
    await p.mouse.up();
    const ok = await p.locator(".paper path").evaluate((el, points) => {
      const path = el as SVGPathElement,
        inv = path.getScreenCTM()!.inverse();
      const covered = (x: number, y: number) =>
        path.isPointInFill(new DOMPoint(x + 700, y + 320).matrixTransform(inv));
      return (
        !covered(0, 0) &&
        points.every(([x, y]) =>
          covered(Math.floor(x + 700) - 700, Math.floor(y + 320) - 320),
        )
      );
    }, pts);
    expect(ok).toBeTruthy();
  });
test("profile download and unchanged native recording", async ({ page: p }) => {
  await p.getByTitle("Тема оформления").click();
  await p.getByText("Проба пера · Windows x64").click();
  await p.getByLabel("Кривая давления").fill("2");
  const waiting = p.waitForEvent("download");
  await p.getByText("Скачать pen-profile.json").click();
  const d = await waiting;
  expect(d.suggestedFilename()).toBe("pen-profile.json");
  expect(
    JSON.parse(
      await (
        await import("node:fs/promises")
      ).readFile(await d.path(), "utf-8"),
    ),
  ).toEqual({ gamma: 2 });
  const raw = { strokes: [[{ x: 3, y: 3, time: 0, pressure: 512, flags: 0 }]] };
  await p
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles({
      name: "ink.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(raw)),
    });
  await expect(p.locator(".save")).toContainText("Сохранено");
  const result = await p.evaluate(
    () =>
      new Promise((resolve) => {
        const r = indexedDB.open("keyval-store");
        r.onsuccess = () => {
          const req = r.result
            .transaction("keyval")
            .objectStore("keyval")
            .get("luma.workspace.1");
          req.onsuccess = () => {
            const item = req.result.boards[0].items[0];
            resolve([item.p[0][2], item.gamma]);
          };
        };
      }),
  );
  expect(result).toEqual([0.5, 2]);
});
test("hold can be disabled", async ({ page: p }) => {
  await p.locator(".new").click();
  await p.getByTitle("Тема оформления").click();
  await p.getByLabel("Фигуры при удержании пера").uncheck();
  await p.getByTitle("Закрыть").click();
  await p.mouse.move(540, 310);
  await p.mouse.down();
  await p.mouse.move(830, 350, { steps: 9 });
  await p.waitForTimeout(740);
  await p.mouse.up();
  await expect(p.locator(".paper path")).toHaveCount(1);
});
