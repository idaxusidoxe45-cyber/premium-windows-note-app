import { bounds, stroke, type Pt, type Item } from "./scene";
// Only accept large simple outlines. Check the travelled distance as well as
// the envelope so retraced handwriting is less likely to be converted.
export function recognize(
  ps: Pt[],
  zoom: number,
  color: string,
  size: number,
): Item | null {
  if (ps.length < 4) return null;
  const a = ps[0],
    b = ps[ps.length - 1],
    dx = b[0] - a[0],
    dy = b[1] - a[1],
    span = Math.hypot(dx, dy);
  const length = ps
    .slice(1)
    .reduce((n, p, i) => n + Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1]), 0);
  const options = { k: "shape", size, c: color };
  if (
    span * zoom > 65 &&
    length / span < 1.09 &&
    ps.every(
      ([x, y]) =>
        Math.abs((x - a[0]) * dy - (y - a[1]) * dx) <
        span * Math.max(3 / zoom, 0.027 * span),
    )
  )
    return stroke([a, b], { ...options, shape: "Линия" });
  const { x, y, w, h } = bounds(ps);
  if (Math.min(w, h) * zoom < 48 || span > Math.min(w, h) * 0.2) return null;
  const qs = ps.map(([u, v]) => [((u - x) / w) * 2 - 1, ((v - y) / h) * 2 - 1]);
  const rectError =
    qs.reduce(
      (sum, [u, v]) => sum + 1 - Math.max(Math.abs(u), Math.abs(v)),
      0,
    ) / qs.length;
  const circleError =
    qs.reduce((sum, [u, v]) => sum + Math.abs(1 - Math.hypot(u, v)), 0) /
    qs.length;
  const shape =
    rectError < 0.052 &&
    length / (w + h) > 1.78 &&
    length / (w + h) < 2.2 &&
    [-1, 1].every((i) =>
      [-1, 1].every((j) =>
        qs.some(([u, v]) => Math.hypot(u - i, v - j) < 0.22),
      ),
    )
      ? "Прямоугольник"
      : circleError < 0.075 &&
          length / (w + h) > 1.38 &&
          length / (w + h) < 1.95
        ? "Эллипс"
        : "";
  return shape
    ? stroke(
        [
          [x, y],
          [x + w, y + h],
        ],
        { ...options, shape },
      )
    : null;
}
