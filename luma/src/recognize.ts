import { bounds, stroke, type Pt, type Item } from "./scene";
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const vector = (a: Pt, b: Pt): Pt => [b[0] - a[0], b[1] - a[1]];
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const det = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
function simplify(ps: Pt[], epsilon: number, depth = 0): Pt[] {
  const a = ps[0],
    b = ps[ps.length - 1],
    u = vector(a, b);
  let best = epsilon,
    k = 0;
  for (let i = 1; i < ps.length - 1; i++) {
    const v = vector(a, ps[i]),
      t = Math.max(0, Math.min(1, dot(u, v) / (dot(u, u) || 1))),
      d = Math.hypot(v[0] - t * u[0], v[1] - t * u[1]);
    if (d > best) {
      k = i;
      best = d;
    }
  }
  return !k || depth > 12
    ? [a, b]
    : [
        ...simplify(ps.slice(0, k + 1), epsilon, depth + 1).slice(0, -1),
        ...simplify(ps.slice(k), epsilon, depth + 1),
      ];
}
export function recognize(
  ps: Pt[],
  zoom: number,
  c: string,
  size: number,
): Item | null {
  if (ps.length < 4) return null;
  const a = ps[0],
    b = ps[ps.length - 1],
    span = dist(a, b),
    { x, y, w, h } = bounds(ps),
    big = Math.max(w, h),
    small = Math.min(w, h);
  if (big * zoom < 62) return null;
  const len = ps.slice(1).reduce((n, p, i) => n + dist(ps[i], p), 0);
  if (len > 4.6 * big) return null;
  const make = (shape: string, p: Pt[]) =>
    stroke(p, { shape, k: "shape", size, c });
  const q = simplify(ps, Math.max(2.7 / zoom, big * 0.034));
  if (q.length === 2 && span * zoom > 65 && len < 1.085 * span)
    return make("Линия", [a, b]);
  if (span > small * 0.29 || small * zoom < 44) {
    // Arrow: dominant shaft, two backward wings on opposite sides of its axis.
    if (q.length >= 4 && q.length <= 6) {
      const tip = q[1],
        shaft = vector(a, tip),
        l = dist(a, tip),
        v = vector(tip, q[2]),
        u = vector(tip, b);
      if (
        l > 0.8 * big &&
        len < 2.5 * l &&
        det(shaft, v) * det(shaft, u) < 0 &&
        [u, v].every(
          (t) =>
            dot(shaft, t) < -0.045 * l * l &&
            Math.abs(det(shaft, t)) > 0.038 * l * l &&
            dot(t, t) < 0.18 * l * l,
        )
      )
        return make("Стрелка", [a, tip]);
    }
    if (
      q.length < 3 ||
      q.length > 6 ||
      span < big * 0.78 ||
      len > span * 1.85 ||
      small * zoom < 30
    )
      return null;
    for (let i = 1; i < q.length; i++) {
      if (dist(q[i - 1], q[i]) < big * 0.16) return null;
      if (i > 1) {
        const u = vector(q[i - 2], q[i - 1]),
          v = vector(q[i - 1], q[i]);
        if (
          Math.abs(det(u, v)) < 0.4 * Math.sqrt(dot(u, u) * dot(v, v)) ||
          dot(u, v) < -0.79 * Math.sqrt(dot(u, u) * dot(v, v))
        )
          return null;
      }
    }
    return make("Ломаная", q);
  }
  const rect = (name: string, equal: boolean) => {
    const d = (w + h) / 2;
    return make(
      name,
      equal
        ? [
            [x + (w - d) / 2, y + (h - d) / 2],
            [x + (w + d) / 2, y + (h + d) / 2],
          ]
        : [
            [x, y],
            [x + w, y + h],
          ],
    );
  };
  const equal = small > 0.9 * big;
  let radial = 0,
    edge = 0;
  for (let i = 1; i < ps.length; i++) {
    const u = ((ps[i][0] - x) * 2) / w - 1,
      v = ((ps[i][1] - y) * 2) / h - 1,
      weight = dist(ps[i - 1], ps[i]) / len;
    radial += Math.abs(Math.hypot(u, v) - 1) * weight;
    edge += (1 - Math.max(Math.abs(u), Math.abs(v))) * weight;
  }
  const ratio = (len + span) / (w + h);
  if (edge < 0.048 && ratio > 1.81 && ratio < 2.18)
    return rect(equal ? "Квадрат" : "Прямоугольник", equal);
  if (radial < 0.065 && ratio > 1.43 && ratio < 1.96 && q.length >= 8)
    return rect(equal ? "Круг" : "Эллипс", equal);
  const v = simplify([...ps, a], big * 0.05).slice(0, -1);
  if (v.length < 3 || v.length > 10) return null;
  const next = (i: number) => v[i % v.length];
  const turns = v.map((p, i) =>
    det(vector(p, next(i + 1)), vector(next(i + 1), next(i + 2))),
  );
  const perimeter = v.reduce((s, p, i) => s + dist(p, next(i + 1)), 0);
  if (
    len > perimeter * 1.13 ||
    v.some((p, i) => dist(p, next(i + 1)) < big * 0.12)
  )
    return null;
  if (v.length === 10 && turns.every((t, i) => t * turns[(i + 1) % 10] < 0))
    return rect("Звезда", false);
  if (v.length === 5 && ratio > 2.15) return rect("Звезда", false);
  if (!turns.every((t) => t * turns[0] > 0) || ratio > 2.15) return null;
  return make(v.length === 3 ? "Треугольник" : "Многоугольник", [...v, v[0]]);
}
