import { test, expect, type Page } from "@playwright/test";
const url = process.env.EDITOR_URL || "http://localhost:4173";
type Point = [number, number];
test.beforeEach(async ({ page: p }) => {
  await p.goto(url);
  await expect(p.locator(".save")).toContainText("Сохранено");
  await p.locator(".new").click();
});
const radial = (count: number, rx: number, ry = rx, step = 1, star = false) =>
  Array.from({ length: count + 1 }, (_, i): Point => {
    const a = ((2 * Math.PI * i) / count) * step - 1.35,
      f = star && i % 2 ? 0.44 : 1;
    return [rx * Math.cos(a) * f, ry * Math.sin(a) * f];
  });
const cases: [string, Point[], string?][] = [
  [
    "Линия",
    [
      [-105, -34],
      [0, -8],
      [115, 31],
    ],
  ],
  [
    "Стрелка",
    [
      [-118, -22],
      [92, 5],
      [48, -24],
      [93, 7],
      [53, 25],
    ],
  ],
  ["Круг", radial(37, 63, 66)],
  ["Эллипс", radial(43, 121, 69)],
  [
    "Квадрат",
    [
      [-53, -48],
      [50, -51],
      [52, 49],
      [-51, 50],
      [-52, -44],
    ],
  ],
  [
    "Прямоугольник",
    [
      [-118, -60],
      [122, -56],
      [120, 60],
      [-122, 58],
      [-117, -52],
    ],
  ],
  ["Треугольник", radial(3, 88)],
  ["Звезда", radial(10, 97, 102, 1, true), "outline"],
  ["Звезда", radial(5, 100, 102, 2), "crossed"],
  ["Многоугольник", radial(5, 83), "5"],
  ["Многоугольник", radial(6, 110), "6"],
];
async function pen(p: Page) {
  const session = await p.context().newCDPSession(p);
  return (
    x: number,
    y: number,
    type: "mousePressed" | "mouseReleased" | "mouseMoved" = "mouseMoved",
  ) =>
    session.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      pointerType: "pen",
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      force: type === "mouseReleased" ? 0 : 0.53 + 0.19 * Math.cos(x),
    });
}
for (const [name, points, variant] of cases)
  test(`pen: ${name} ${variant || ""} jitter, lock, resize, rotate, commit`, async ({
    page: p,
  }) => {
    const send = await pen(p),
      shape = p.locator(".paper [data-shape]");
    const [x, y] = points[0];
    await send(700 + x, 320 + y, "mousePressed");
    let u = 0,
      v = 0;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [c, d] = points[i],
        n = points.length > 20 ? 1 : 5 + (i % 3);
      for (let j = 1; j <= n; j++) {
        const t = (j / n) ** 1.35;
        u = 700 + a + (c - a) * t + 2.4 * Math.sin(3 * i + j);
        v = 320 + b + (d - b) * t + 2.7 * Math.cos(2 * i + j);
        if (i === points.length - 1 && j === n && points.length > 20) v += 6;
        await send(u, v);
      }
    }
    for (let i = 0; i < 7; i++) {
      await p.waitForTimeout(90);
      await send(u + Math.cos(i), v + Math.sin(i));
    }
    await expect(shape).toHaveAttribute("data-shape", name, { timeout: 1200 });
    const start = await shape.boundingBox();
    const t = await shape.getAttribute("transform");
    await send(u + 7, v - 6);
    await expect(shape).toHaveCount(1);
    const nx = 700 + (u - 700) * 1.35 - (v - 320) * 0.56,
      ny = 320 + (v - 320) * 1.35 + (u - 700) * 0.56;
    await send(nx, ny);
    await expect(shape).not.toHaveAttribute("transform", t!);
    await expect(shape).not.toHaveAttribute("transform", /rotate\(0 /);
    await send(nx, ny, "mouseReleased");
    await expect(shape).toHaveAttribute("data-shape", name);
    const end = await shape.boundingBox();
    expect(Math.hypot(end!.width, end!.height)).toBeGreaterThan(
      Math.hypot(start!.width, start!.height) * 1.05,
    );
    if (variant === "5" || variant === "6")
      expect(
        (await shape.locator("polyline").getAttribute("points"))!
          .trim()
          .split(/\s+/),
      ).toHaveLength(+variant + 1);
  });
test("mouse: select transformed line, move, resize, undo and redo", async ({
  page: p,
}) => {
  const shape = p.locator(".paper [data-shape]");
  await p.mouse.move(520, 300);
  await p.mouse.down();
  await p.mouse.move(727, 308, { steps: 12 });
  await expect(shape).toHaveCount(1);
  await p.mouse.move(816, 395);
  await p.mouse.up();
  await p.getByTitle("Выбор", { exact: true }).click();
  const before = await shape.getAttribute("transform");
  await p.mouse.move(520, 300);
  await p.mouse.down();
  await p.mouse.move(580, 350, { steps: 4 });
  await p.mouse.up();
  await expect(shape).not.toHaveAttribute("transform", before!);
  const moved = await shape.getAttribute("transform");
  await p.getByTitle("Увеличить", { exact: true }).click();
  const resized = await shape.getAttribute("transform");
  expect(resized).not.toBe(moved);
  await p.keyboard.press("Control+z");
  await expect(shape).toHaveAttribute("transform", moved!);
  await p.getByTitle("Повторить").click();
  await expect(shape).toHaveAttribute("transform", resized!);
});
for (const dark of [false, true])
  test(`eraser diameter, hover and cut dark=${dark}`, async ({ page: p }) => {
    if (dark) {
      await p.getByTitle("Тема оформления").click();
      await p.getByText("Тёмная", { exact: true }).click();
      await p.getByTitle("Закрыть").click();
    }
    await p.mouse.move(540, 300);
    await p.mouse.down();
    await p.mouse.move(840, 300, { steps: 10 });
    await p.mouse.up();
    await p.getByTitle("Ластик").click();
    const ring = p.locator(".eraser-ring circle").last();
    for (const direction of [
      "Увеличить",
      "Увеличить",
      "Уменьшить",
      "Уменьшить",
      "Уменьшить",
    ]) {
      await p.getByTitle(direction + " масштаб").click();
      await p.mouse.move(618, 325);
      await expect(ring).toBeVisible();
      const rect = (await ring.boundingBox())!;
      const scale = await p
        .locator(".paper > g")
        .first()
        .evaluate((g) => (g as SVGGElement).getScreenCTM()!.a);
      const diameter = await ring.evaluate(
        (el) => (el as SVGCircleElement).r.baseVal.value * 2,
      );
      expect(diameter).toBeCloseTo(20 * scale, 2);
      expect(rect.x + rect.width / 2).toBeCloseTo(618, 2);
      expect(rect.y + rect.height / 2).toBeCloseTo(325, 2);
    }
    await p.getByTitle("Масштаб 100%").click();
    await p.getByTitle("Ластик").click();
    await p.getByText("Частично", { exact: true }).click();
    const send = await pen(p);
    await send(700, 300, "mousePressed");
    await expect(ring).toBeVisible();
    await send(700, 301, "mouseReleased");
    await expect(p.locator(".paper mask")).toHaveCount(1);
    const alpha = await p.locator(".paper").evaluate(async (el) => {
      const svg = el.cloneNode(true) as SVGSVGElement;
      svg.querySelector(".eraser-ring")?.remove();
      svg.removeAttribute("style");
      const r = el.getBoundingClientRect();
      svg.setAttribute("width", String(r.width));
      svg.setAttribute("height", String(r.height));
      const image = new Image();
      image.src =
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = r.width;
      canvas.height = r.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      return [700, 720].map(
        (x) => ctx.getImageData(x - r.x, 300 - r.y, 1, 1).data[3],
      );
    });
    expect(alpha[0]).toBe(0);
    expect(alpha[1]).toBeGreaterThan(80);
    await p.mouse.move(400, 28);
    await expect(ring).toBeHidden();
    await p.getByTitle("Ластик").click();
    await p.getByText("Весь штрих").click();
    await p.mouse.click(560, 300);
    await expect(p.locator(".paper path")).toHaveCount(0);
    await p.getByTitle("Перо", { exact: true }).click();
    await p.mouse.move(630, 350);
    await expect(ring).toBeHidden();
  });
test("navigation, flyouts, settings, diagnostic refusal and cancel", async ({
  page: p,
}) => {
  for (const title of ["Поиск", "Недавние", "Все холсты", "Быстрые заметки"]) {
    await p.locator("nav").getByText(title).click();
    await expect(p.locator(".dialog")).toBeVisible();
    await p.keyboard.press("Escape");
  }
  for (const title of [
    "Экспорт",
    "Фон холста",
    "Избранное",
    "Горячие клавиши",
  ]) {
    if (title === "Экспорт") await p.getByTitle(title).click();
    else {
      await p.getByTitle("Ещё").click();
      await p.locator(".menu").getByText(title).click();
    }
    await expect(p.locator(".dialog")).toBeVisible();
    await p.keyboard.press("Escape");
  }
  for (const title of ["Перо", "Палитра", "Фигуры"]) {
    await p.getByTitle(title, { exact: true }).click();
    await expect(p.locator(".options")).toBeVisible();
    await p.keyboard.press("Escape");
  }
  await p.getByTitle("Перо", { exact: true }).click();
  await p.getByTitle("Тема оформления").click();
  await p.getByLabel("Диагностика Draw & Hold").check();
  await p.getByTitle("Закрыть").click();
  await p.mouse.move(530, 320);
  await p.mouse.down();
  await p.mouse.move(546, 326);
  await expect(p.locator(".debug")).toContainText("Слишком короткий");
  await p.mouse.up();
  await p.mouse.move(500, 400);
  await p.mouse.down();
  await p.mouse.move(800, 410, { steps: 5 });
  await expect(p.locator(".debug")).toContainText("Изменение");
  await p.locator(".paper").evaluate((el) => el.releasePointerCapture(1));
  await p.mouse.move(810, 415);
  await p.mouse.up();
  await expect(p.locator("[data-shape]")).toHaveCount(0);
});

test("wide ink: change diameter, mask, persist and undo a second cut", async ({
  page: p,
}) => {
  await p.getByTitle("Перо", { exact: true }).click();
  await p.locator(".options input[type=range]").fill("128");
  await p.mouse.move(525, 270);
  await p.mouse.down();
  await p.mouse.move(860, 270, { steps: 20 });
  await p.mouse.up();
  await p.getByTitle("Ластик").click();
  await p.getByTitle("Ластик").click();
  const input = p.locator(".options input[type=range]");
  await input.fill("37");
  await input.press("ArrowRight");
  await expect(input).toHaveValue("38");
  await p.getByText("Частично", { exact: true }).click();
  await p.mouse.click(660, 270);
  await expect(p.locator(".paper mask line")).toHaveAttribute(
    "stroke-width",
    "38",
  );
  await expect(p.locator(".save")).toContainText("Сохранено");
  await p.reload();
  await expect(p.locator(".paper mask line")).toHaveAttribute(
    "stroke-width",
    "38",
  );
  await p.getByTitle("Ластик").click();
  await p.mouse.click(750, 270);
  await expect(p.locator(".paper mask line")).toHaveCount(2);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".paper mask line")).toHaveCount(1);
});
test("cancel waiting pointer; delay settings and sidebar menus", async ({
  page: p,
}) => {
  await p.getByTitle("Тема оформления").click();
  await p.getByLabel("Задержка", { exact: false }).fill("300");
  await p.getByLabel("Вертикальная панель").check();
  await p.getByLabel("Стеклянные панели").uncheck();
  await p.getByLabel("Уменьшить движение").check();
  await p.getByText("Локальные данные и копии").click();
  await expect(p.locator(".dtitle")).toContainText("Локальные данные");
  await p.keyboard.press("Escape");
  await expect(p.locator(".vertical")).toBeVisible();
  await expect(p.locator(".app")).toHaveClass(/still solid/);
  await p.locator(".project").first().hover();
  await p.locator(".project .more").first().click();
  await expect(p.locator(".dialog")).toBeVisible();
  await p.keyboard.press("Escape");
  await p.locator(".tree .active .more").click();
  await expect(p.locator(".dialog")).toBeVisible();
  await p.keyboard.press("Escape");
  await p.mouse.move(510, 280);
  await p.mouse.down();
  await p.mouse.move(700, 290, { steps: 6 });
  await p
    .locator(".paper")
    .dispatchEvent("pointercancel", { pointerId: 1, pointerType: "mouse" });
  await p.waitForTimeout(450);
  await p.mouse.up();
  await expect(p.locator(".paper path,.paper [data-shape]")).toHaveCount(0);
});
