import { stroke, ink, type Pt } from "./scene";
import { start } from "./Board";
export async function replay(file: File, gamma: number) {
  if (file.size > 32 * 1024 * 1024)
    throw Error("Размер записи превышает 32 МБ");
  const { strokes } = JSON.parse(await file.text());
  if (!Array.isArray(strokes) || !strokes.length || strokes.length > 30000)
    throw Error("Нет подходящих штрихов");
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  const items = strokes.map((points) => {
    if (!Array.isArray(points) || !points.length)
      throw Error("Некорректный штрих");
    return stroke(
      points.map(({ x, y, pressure, time }): Pt => {
        if (
          ![x, y, time].every(Number.isFinite) ||
          Math.abs(x) > 1e8 ||
          Math.abs(y) > 1e8 ||
          !(
            pressure === null ||
            (Number.isInteger(pressure) && pressure >= 0 && pressure <= 1024)
          )
        )
          throw Error("Некорректная точка");
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
        return [x, y, pressure === null ? 0.5 : pressure / 1024, time];
      }),
      { c: ink, size: 3.5, gamma: points[0].pressure === null ? 1 : gamma },
    );
  });
  return {
    items,
    cam: {
      ...start,
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      z: Math.max(
        0.05,
        Math.min(1, 820 / (right - left), 540 / (bottom - top)),
      ),
    },
  };
}
