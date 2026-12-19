import { useId } from "react";
import { sweep } from "./core";
import photo from "./positano.jpg";
export type Pt = [number, number, number?, number?];
export type Item = {
  id: string;
  k: string;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  c: string;
  size: number;
  t?: string;
  p?: Pt[];
  shape?: string;
  fill?: boolean;
  src?: string;
  page?: number;
  total?: number;
  pdf?: string;
  notes?: Record<number, Item[]>;
  font?: string;
  bold?: boolean;
  italic?: boolean;
  art?: string;
  opacity?: number;
  gamma?: number;
  cuts?: [number, number, number, number, number][];
};
export const uid = () => crypto.randomUUID(),
  ink = "#252637",
  violet = "#109d96";
export function item(
  k: string,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: Partial<Item> = {},
): Item {
  return { id: uid(), k, x, y, w, h, c: ink, r: 0, size: 3, ...opts };
}
const art = (art: string, x: number, y: number, w: number, h: number, r = 0) =>
  item("art", x, y, w, h, { art, r });
const text = (
  t: string,
  x: number,
  y: number,
  w: number,
  size: number,
  r = 0,
  c = ink,
  bold = false,
) =>
  item("text", x, y, w, size * 1.2, {
    t,
    size,
    r,
    c,
    font: "Caveat Variable",
    bold,
  });
export function sample() {
  return [
    art("sun", 56, 16, 99, 99),
    art("underline", 180, 91, 510, 22, -1),
    text("Путешествие в Италию", 158, 14, 565, 65, -1, ink, true),
    art("plane", 688, 15, 177, 116),
    art("lilac", 78, 156, 201, 47, -3),
    text("Маршрут", 94, 141, 177, 45, -3, ink, true),
    art("route", 95, 224, 34, 152),
    ...["Рим", "Флоренция", "Венеция"].flatMap((s, i) => [
      text(s, 146, 211 + 58 * i, 155, 35, -1 + i * 0.5),
      text(
        ["—  3 дня", "—  2 дня", "—  2 дня"][i],
        319,
        210 + i * 58,
        127,
        33,
        i - 1,
      ),
    ]),
    art("mint", 73, 427, 222, 48, -2),
    text("Не забыть", 91, 412, 191, 44, -2, ink, true),
    ...["Купить билеты", "Забронировать отель", "Собрать чемодан"].flatMap(
      (s, i) => [
        art(i === 0 ? "checked" : "box", 95, 499 + 51 * i, 29, 29, i - 2),
        text(s, 142, 486 + 51 * i, 302, 34, -1),
      ],
    ),
    item("photo", 489, 186, 327, 320, { r: 6, src: photo }),
    art("tape", 580, 161, 165, 43, -4),
    art("arrow", 454, 496, 110, 83),
    text("Хочу сюда!", 524, 565, 188, 39, -6, violet, true),
    art("heart", 708, 558, 57, 49, 9),
    art("sparks", 821, 165, 56, 58, 8),
    art("sparks", 425, 346, 41, 43, -16),
  ];
}
function Doodle({ name }: { name: string }) {
  let body;
  let view = "0 0 100 100";
  switch (name) {
    case "sparks":
      body = (
        <g fill="#ffcc55" stroke="#efa822" strokeWidth="3">
          <path d="M32 5Q36 43 57 46Q36 51 32 86Q29 53 6 46Q29 40 32 5Z" />
          <path d="M76 46Q79 65 91 69Q79 72 76 91Q73 73 61 69Q73 66 76 46Z" />
        </g>
      );
      break;
    case "sun":
      body = (
        <g stroke="#f7ae22" strokeWidth="3.8">
          <path
            fill="#ffdf72"
            d="M23 51C21 18 73 14 76 45C81 82 26 87 23 51Z"
          />
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              transform={`rotate(${i * 30 + 7} 50 50)`}
              d={`M50 14l${(i % 3) - 1} -${i % 2 ? 10 : 13}`}
            />
          ))}
        </g>
      );
      break;
    case "plane":
      view = "0 0 177 116";
      body = (
        <>
          <path
            strokeDasharray="7 7"
            strokeWidth="2.4"
            d="M4 96Q42 109 62 83C87 48 30 59 51 85Q81 114 115 54"
          />
          <path
            fill="#c4f4f1"
            strokeWidth="3"
            d="M87 36L173 6L142 78L122 54L109 69L110 46Z"
          />
          <path
            fill="#53c3bf"
            strokeWidth="2.7"
            d="M109 69L110 46L173 6L117 51Z"
          />
          <path strokeWidth="2.7" d="M118 51L143 77" />
        </>
      );
      break;
    case "underline":
      view = "0 0 510 22";
      body = (
        <path
          stroke="#67d4c8"
          strokeWidth="5"
          d="M3 13Q185 -1 505 9 M40 17Q228 6 410 13"
        />
      );
      break;
    case "mint":
    case "lilac":
      body = (
        <path
          stroke="none"
          fill={name === "mint" ? "#acf0dc" : "#ffe79a"}
          className="highlight-strip"
          d="M5 9L94 3L93 10L100 9L97 83L92 85L93 97L1 94L3 83L0 86L3 22L6 21Z"
        />
      );
      break;
    case "route":
      view = "0 0 34 152";
      body = (
        <g stroke="#0aa79a" strokeWidth="3.4">
          <path strokeDasharray="4 7" d="M16 27L16 123" />
          {[0, 58, 116].map((y) => (
            <g key={y} transform={`translate(0 ${y})`}>
              <path fill="white" d="M16 31C-23 -5 55 -6 16 31Z" />
              <circle cx="16" cy="14" r="3.2" fill="#0aa79a" stroke="none" />
            </g>
          ))}
        </g>
      );
      break;
    case "checked":
    case "box":
      body = (
        <g strokeWidth="9" stroke={name === "box" ? ink : "#28b792"}>
          <path
            fill={name === "box" ? "none" : "#b7f6df"}
            d="M8 10Q47 6 87 9L88 91L8 90Z"
          />
          {name === "checked" && (
            <path strokeWidth="12" d="M23 45L44 69L96 6" />
          )}
        </g>
      );
      break;
    case "arrow":
      body = (
        <path
          strokeWidth="4"
          stroke={violet}
          d="M84 95Q6 77 21 9M4 31L22 6L40 34"
        />
      );
      break;
    case "heart":
      body = (
        <path
          stroke="#fb667d"
          fill="#ffacb8"
          strokeWidth="6"
          d="M49 94C-44 24 29 -31 48 29C75 -27 146 19 49 94Z"
        />
      );
      break;
    case "tape":
      body = (
        <path
          fill="#95e1d5"
          fillOpacity=".76"
          stroke="none"
          d="M1 6L99 1L98 13L100 18L98 30L100 42L98 59L100 75L98 85L99 96L0 100L2 86L0 70L2 59L0 49L2 34L0 19Z"
        />
      );
      break;
  }
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={view}
      preserveAspectRatio="none"
      stroke={ink}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      overflow="visible"
    >
      {body}
    </svg>
  );
}
export function shapePoints(o: Item): Pt[] {
  const { w, h, shape: s } = o;
  if (o.p && o.p.length > 2) return o.p;
  if (s === "Линия" || s === "Стрелка") {
    let a = o.p?.[0] || [0, 0],
      b = o.p?.[1] || [w, h],
      r = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const wing = (d: number): Pt => [
      b[0] - 18 * Math.cos(r + d),
      b[1] - 18 * Math.sin(r + d),
    ];
    return s === "Линия" ? [a, b] : [a, b, wing(0.5), b, wing(-0.5)];
  }
  if (s === "Ломаная")
    return [
      [0, h],
      [w * 0.4, h * 0.2],
      [w * 0.7, h * 0.8],
      [w, 0],
    ];
  if (s === "Прямоугольник" || s === "Квадрат")
    return [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
      [0, 0],
    ];
  let n =
    s === "Треугольник"
      ? 3
      : s === "Звезда"
        ? 10
        : s === "Многоугольник"
          ? 6
          : 64;
  return Array.from({ length: n + 1 }, (_, i) => {
    let r = n === 10 && i % 2 ? 0.42 : 1;
    return [
      (w * (1 + r * Math.sin((2 * Math.PI * i) / n))) / 2,
      (h * (1 - r * Math.cos((2 * Math.PI * i) / n))) / 2,
    ] as Pt;
  });
}
export function path(o: Item) {
  return sweep(o.p ?? [], o.size, o.k === "pen", o.gamma);
}
export const transform = (o: Item) =>
  `translate(${o.x} ${o.y}) rotate(${o.r} ${o.w / 2} ${o.h / 2})`;
export function Draw({ o }: { o: Item }) {
  const { w, h, k, c, size } = o;
  const maskId = useId();
  return (
    <g data-shape={o.shape} transform={transform(o)} opacity={o.opacity ?? 1}>
      {k === "art" ? (
        <svg width={w} height={h} overflow="visible">
          <Doodle name={o.art!} />
        </svg>
      ) : k === "photo" ? (
        <svg width={w} height={h} viewBox="0 0 327 320" overflow="visible">
          <rect
            width="327"
            height="320"
            fill="white"
            rx="3"
            style={{ filter: "drop-shadow(0 5px 8px #22264429)" }}
          />
          <image
            href={o.src}
            x="13"
            y="13"
            width="301"
            height="246"
            preserveAspectRatio="xMidYMid slice"
          />
          <text
            x="150"
            y="299"
            textAnchor="middle"
            fill={ink}
            fontFamily="Caveat Variable"
            fontWeight="600"
            fontSize="35"
          >
            Позитано
          </text>
          <path
            stroke="#fa6477"
            strokeWidth="3"
            fill="none"
            d="M246 294C208 275 241 260 244 278C258 258 273 278 246 294Z"
          />
        </svg>
      ) : k === "image" || k === "pdf" ? (
        <>
          <image width={w} height={h} href={o.src} preserveAspectRatio="none" />
          {o.notes?.[o.page!]?.map((n) => (
            <Draw key={n.id} o={n} />
          ))}
        </>
      ) : k === "text" ? (
        o.t?.split("\n").map((line, i) => (
          <text
            key={i}
            fill={c}
            y={size * (0.93 + i * 1.2)}
            style={{ whiteSpace: "pre" }}
            fontFamily={o.font || "Inter Variable"}
            fontSize={size}
            fontWeight={o.bold ? 700 : o.font === "Caveat Variable" ? 530 : 400}
            fontStyle={o.italic ? "italic" : "normal"}
          >
            {line}
          </text>
        ))
      ) : k === "shape" && ["Круг", "Эллипс"].includes(o.shape || "") ? (
        <ellipse
          cx={w / 2}
          cy={h / 2}
          rx={w / 2}
          ry={h / 2}
          stroke={c}
          strokeWidth={size}
          fill={o.fill ? c : "none"}
          fillOpacity=".23"
        />
      ) : k === "shape" ? (
        <polyline
          points={shapePoints(o)
            .map((p) => p.slice(0, 2).join(","))
            .join(" ")}
          stroke={c}
          strokeWidth={size}
          strokeLinejoin="round"
          strokeLinecap="round"
          fill={o.fill ? c : "none"}
          fillOpacity=".23"
        />
      ) : (
        <>
          {o.cuts?.length ? (
            <mask
              id={maskId}
              maskUnits="userSpaceOnUse"
              x={-size}
              y={-size}
              width={w + 2 * size}
              height={h + 2 * size}
            >
              <rect
                x={-size}
                y={-size}
                width={w + 2 * size}
                height={h + 2 * size}
                fill="white"
              />
              {o.cuts.map(([x1, y1, x2, y2, r], i) => (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  strokeWidth={r * 2}
                  stroke="black"
                  strokeLinecap="round"
                />
              ))}
            </mask>
          ) : null}
          <path
            d={path(o)}
            fill={c}
            mask={o.cuts?.length ? `url(#${maskId})` : undefined}
          />
        </>
      )}
    </g>
  );
}
export function local(o: Item, p: Pt): Pt {
  let a = (-o.r * Math.PI) / 180,
    x = p[0] - o.x - o.w / 2,
    y = p[1] - o.y - o.h / 2;
  return [
    o.w / 2 + x * Math.cos(a) - y * Math.sin(a),
    o.h / 2 + x * Math.sin(a) + y * Math.cos(a),
    p[2],
    p[3],
  ];
}
export function bounds(ps: Pt[]) {
  let x = Infinity,
    y = Infinity,
    m = -Infinity,
    n = -Infinity;
  for (const [a, b] of ps) {
    x = Math.min(x, a);
    y = Math.min(y, b);
    m = Math.max(m, a);
    n = Math.max(n, b);
  }
  return { x, y, w: m - x, h: n - y };
}
export function stroke(ps: Pt[], opts: Partial<Item>) {
  const { x, y, w, h } = bounds(ps);
  return item("pen", x, y, w, h, {
    ...opts,
    p: ps.map(([a, b, c, t]) => [a - x, b - y, c, t]),
  });
}
function inside([x, y]: Pt, ps: Pt[]) {
  let result = false;
  for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) {
    let [a, b] = ps[i],
      [c, d] = ps[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a)
      result = !result;
  }
  return result;
}
function dist([x, y]: Pt, [a, b]: Pt, [c, d]: Pt) {
  let u = c - a,
    v = d - b,
    t = Math.max(
      0,
      Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1)),
    );
  return Math.hypot(x - a - t * u, y - b - t * v);
}
const cross = (a: Pt, b: Pt, c: Pt) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export function hit(o: Item, poly: Pt[], rad = 0) {
  const { w, h } = o,
    ps = poly.map((p) => local(o, p)),
    line =
      o.k === "shape"
        ? shapePoints(o)
        : o.p ||
          ([
            [0, 0],
            [w, 0],
            [w, h],
            [0, h],
            [0, 0],
          ] as Pt[]);
  if (
    poly.length <= 2 &&
    o.cuts?.some(([x, y, u, v, r]) =>
      ps.every((p) => dist(p, [x, y], [u, v]) + rad <= r),
    )
  )
    return false;
  const margin = rad + (o.p || o.k === "shape" ? o.size / 2 : 0);
  if (((!o.p && o.k !== "shape") || o.fill) && ps.some((p) => inside(p, line)))
    return true;
  for (let i = 0; i < line.length; i++) {
    let a = line[i],
      b = line[i + 1] || a;
    if (inside(a, ps)) return true;
    for (let j = 0; j < ps.length; j++) {
      let c = ps[j],
        d = ps[(j + 1) % ps.length];
      if (
        dist(a, c, d) <= margin ||
        dist(c, a, b) <= margin ||
        (cross(a, b, c) * cross(a, b, d) < 0 &&
          cross(c, d, a) * cross(c, d, b) < 0)
      )
        return true;
    }
  }
  return false;
}
export function scale(o: Item, f: number): Item {
  return {
    ...o,
    x: o.x + (o.w * (1 - f)) / 2,
    y: o.y + (o.h * (1 - f)) / 2,
    w: o.w * f,
    h: o.h * f,
    size: o.size * f,
    cuts: o.cuts?.map(([x, y, u, v, r]) => [x * f, y * f, u * f, v * f, r * f]),
    p: o.p?.map(([x, y, c, t]) => [x * f, y * f, c, t]),
    notes:
      o.notes &&
      Object.fromEntries(
        Object.entries(o.notes).map(([page, ns]) => [
          page,
          ns.map((n) => ({ ...scale(n, f), x: n.x * f, y: n.y * f })),
        ]),
      ),
  };
}

// Match Disc::new's pressure response for picking, without altering the renderer.
// A local luminance mask removes only the swept disk, even on very wide ink.
export function eraseInk(
  o: Item,
  from: Pt,
  to: Pt,
  radius: number,
  partial: boolean,
): Item[] {
  if (!o.p || !["pen", "marker", "highlight"].includes(o.k))
    return hit(o, [from, to], radius) ? [] : [o];
  const a = local(o, from),
    b = local(o, to);
  const pad = radius + o.size;
  if (
    Math.max(a[0], b[0]) < -pad ||
    Math.max(a[1], b[1]) < -pad ||
    Math.min(a[0], b[0]) > o.w + pad ||
    Math.min(a[1], b[1]) > o.h + pad
  )
    return [o];
  if (
    o.cuts?.some(([x, y, u, v, r]) =>
      [a, b].every((p) => dist(p, [x, y], [u, v]) + radius <= r),
    )
  )
    return [o];
  let last = 0;
  for (let i = 0; i < o.p.length; i++) {
    const p = o.p[i],
      q = o.p[i - 1] || p;
    const width =
      o.size *
      (o.k === "pen"
        ? 0.17 + 0.66 * Math.min(1, Math.max(0, p[2] ?? 0.5)) ** (o.gamma ?? 1)
        : 0.5);
    const travel = Math.hypot(p[0] - q[0], p[1] - q[1]);
    const next = i
      ? Math.max(last - travel * 0.45, Math.min(last + travel * 0.45, width))
      : width;
    const gap = (t: number) =>
      dist([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t], a, b) -
      radius -
      last -
      (next - last) * t;
    let touches = gap(1) <= 0;
    if (!touches && i && gap(0) <= travel * 1.45) {
      // Convex distance to the swept capsule, minus interpolated nib radius.
      let l = 0,
        h = 1;
      for (let j = 0; j < 18; j++) {
        const d = (h - l) / 3;
        if (gap(l + d) < gap(h - d)) h -= d;
        else l += d;
      }
      touches = gap((l + h) / 2) <= 0;
    }
    if (touches)
      return partial
        ? [
            {
              ...o,
              cuts: [...(o.cuts || []), [a[0], a[1], b[0], b[1], radius]],
            },
          ]
        : [];
    last = next;
  }
  return [o];
}
