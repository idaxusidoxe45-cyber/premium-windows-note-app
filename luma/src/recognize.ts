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
// Resample by distance, not time: stationary pressure samples have no weight.
function uniform(input: Pt[], step: number) {
  const points = [input[0]];
  for (const p of input.slice(1))
    if (dist(p, points.at(-1)!) >= step) points.push(p);
  const lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(lengths[i - 1] + dist(points[i - 1], points[i]));
  const length = lengths.at(-1)!;
  let j = 1;
  return Array.from({ length: 129 }, (_, i): Pt => {
    const s = (length * i) / 128;
    while (j < points.length - 1 && lengths[j] < s) j++;
    const a = points[j - 1],
      d = vector(a, points[j]),
      t = (s - lengths[j - 1]) / (lengths[j] - lengths[j - 1]);
    return [a[0] + t * d[0], a[1] + t * d[1]];
  });
}
export function recognize(
  raw: Pt[],
  zoom: number,
  c: string,
  size: number,
  report?: (candidate: string, reason: string) => void,
): Item | null {
  const reject = (candidate: string, reason: string) => {
    report?.(candidate, reason);
    return null;
  };
  const box = bounds(raw),
    extent = Math.max(box.w, box.h);
  if (raw.length < 2 || extent * zoom < 38)
    return reject("—", "Слишком короткий штрих");
  const ps = uniform(raw, Math.max(1.35 / zoom, extent * 0.009));
  const a = ps[0],
    b = ps.at(-1)!,
    span = dist(a, b),
    axis = vector(a, b);
  const { x, y, w, h } = bounds(ps),
    big = Math.max(w, h),
    small = Math.min(w, h);
  const make = (shape: string, p: Pt[]) =>
    stroke(p, { shape, k: "shape", size, c });
  const q = simplify(ps, big * 0.047);
  const length = (v: Pt[]) =>
    v.slice(1).reduce((s, p, i) => s + dist(p, v[i]), 0);
  const len = length(simplify(ps, big * 0.017));
  if (span > big * 0.38 || small * zoom < 23) {
    // Find the shaft tip independently of the order of the wing strokes.
    const tip = ps.reduce((u, v) => (dist(a, u) > dist(a, v) ? u : v)),
      shaft = vector(a, tip),
      l = dist(a, tip);
    const wings = ps
      .slice(ps.findIndex((p) => dist(a, p) >= l * 0.94))
      .map((p) => vector(tip, p))
      .filter((d) => dot(d, shaft) < -0.035 * l * l && dot(d, d) < 0.25 * l * l)
      .map((d) => det(shaft, d) / (l * l));
    if (
      l > big * 0.78 &&
      len < 2.7 * l &&
      Math.min(...wings) < -0.038 &&
      Math.max(...wings) > 0.038 &&
      dist(tip, b) < 0.52 * l
    )
      return make("Стрелка", [a, tip]);
    const errors = ps.map(
      (p) => Math.abs(det(axis, vector(a, p))) / (span * span || 1),
    );
    if (
      span > 0.89 * big &&
      len < span * 1.22 &&
      Math.max(...errors) < 0.113 &&
      errors.reduce((s, d) => s + d, 0) / ps.length < 0.053
    )
      return make("Линия", [a, b]);
    if (
      q.length >= 3 &&
      q.length <= 6 &&
      span > big * 0.8 &&
      len < span * 1.8 &&
      small * zoom >= 30 &&
      q.slice(1).every((p, i) => {
        const u = vector(q[i], p),
          v = vector(p, q[i + 2] || a),
          m = Math.sqrt(dot(u, u) * dot(v, v));
        return (
          dist(q[i], p) > big * 0.16 &&
          (i === q.length - 2 ||
            (Math.abs(det(u, v)) > 0.4 * m && dot(u, v) > -0.79 * m))
        );
      })
    )
      return make("Ломаная", q);
    return reject("Линия / стрелка", "Неровная ось или незамкнутый контур");
  }
  if (len > 6.6 * big || small < big * 0.16)
    return reject(
      "Контур",
      "Слишком много повторных проходов или узкий контур",
    );
  const rect = (name: string, equal = false) => {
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
  // Start at an extremal vertex so a mid-edge pen-down doesn't add a corner.
  const center: Pt = [x + w / 2, y + h / 2];
  const k = ps.indexOf(
    ps.reduce((u, v) => (dist(u, center) > dist(v, center) ? u : v)),
  );
  const ring = [...ps.slice(k), ...ps.slice(0, k + 1)];
  const vertices = (t: number) => simplify(ring, big * t).slice(0, -1);
  const v = vertices(0.052);
  // A rounded corner sometimes becomes two short bevel endpoints. Keep
  // the stronger turn, including when the bevel crosses the ring seam.
  while (v.length > 3) {
    const count = v.length;
    const k = v.findIndex((p, i) => dist(p, v[(i + 1) % count]) < big * 0.135);
    if (k < 0) break;
    const strength = (i: number) => {
      const a = vector(v[i], v[(i + 1) % count]),
        b = vector(v[i], v[(i + count - 1) % count]);
      return dot(a, b) / (Math.sqrt(dot(a, a) * dot(b, b)) || 1);
    };
    const j = (k + 1) % count;
    v.splice(strength(k) > strength(j) ? j : k, 1);
  }
  const n = v.length;
  const next = (i: number) => v[i % n];
  const turns = v.map((p, i) =>
    det(vector(p, next(i + 1)), vector(next(i + 1), next(i + 2))),
  );
  const convex = turns.every((t) => t * turns[0] > 0);
  const ratio = (len + span) / (w + h);
  const equal = small > 0.865 * big;
  const radial = ps.map(([u, t]) =>
    Math.abs(
      Math.hypot(((u - center[0]) * 2) / w, ((t - center[1]) * 2) / h) - 1,
    ),
  );
  if ((ratio > 2.07 || (n >= 9 && !convex)) && ratio < 3.45) {
    const peaks = vertices(0.074);
    const outer = peaks.filter((p) => dist(p, center) > 0.34 * big);
    const angles = outer
      .map((p) => Math.atan2(p[1] - center[1], p[0] - center[0]))
      .sort((a, b) => a - b);
    if (
      outer.length === 5 &&
      angles.every(
        (t, i) => (angles[i + 1] ?? angles[0] + Math.PI * 2) - t > 0.56,
      ) &&
      ((ratio > 2.07 && peaks.length <= 6) || peaks.length >= 9)
    )
      return rect("Звезда");
    return reject("Звезда", "Не найдено пять раздельных лучей");
  }
  if (
    n === 4 &&
    convex &&
    ratio > 1.68 &&
    v.every(
      (p, i) =>
        Math.abs(dot(vector(p, next(i + 1)), vector(p, next(i + 3)))) <
        0.36 * dist(p, next(i + 1)) * dist(p, next(i + 3)),
    )
  )
    return rect(equal ? "Квадрат" : "Прямоугольник", equal);
  // Flat sides distinguish a deliberately drawn polygon from a sampled circle.
  const perimeter = length([...v, v[0]]);
  const polygon =
    n >= 3 &&
    n <= 9 &&
    convex &&
    len < perimeter * 1.19 &&
    v.every((p, i) => dist(p, next(i + 1)) > 0.135 * big);
  // Average fit is less sensitive to one shaky point than a second
  // simplification pass. A circle also simplifies to ~8 vertices but its
  // samples consistently bow away from the inscribed polygon.
  const flat =
    polygon &&
    ps.reduce(
      (sum, p) =>
        sum +
        Math.min(
          ...v.map((u, i) => {
            const side = vector(u, next(i + 1)),
              d = vector(u, p);
            const t = Math.max(0, Math.min(1, dot(side, d) / dot(side, side)));
            return Math.hypot(d[0] - t * side[0], d[1] - t * side[1]);
          }),
        ),
      0,
    ) /
      ps.length <
      big * (n <= 6 ? 0.019 : 0.012);
  if (polygon && flat && n <= 8)
    return make(n === 3 ? "Треугольник" : "Многоугольник", [...v, v[0]]);
  if (
    ratio > 1.31 &&
    ratio < 2.02 &&
    radial.reduce((s, d) => s + d, 0) / ps.length < 0.112 &&
    Math.max(...radial) < 0.36
  )
    return rect(equal ? "Круг" : "Эллипс", equal);
  if (polygon)
    return make(n === 3 ? "Треугольник" : "Многоугольник", [...v, v[0]]);
  return reject(
    "Эллипс / многоугольник",
    "Нестабильный радиус или лишние углы",
  );
}
