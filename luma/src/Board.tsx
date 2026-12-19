import { useEffect, useRef, useState, memo } from "react";
import { recognize } from "./recognize";
import {
  Draw,
  hit,
  scale as resizeItem,
  eraseInk,
  local,
  stroke,
  transform,
  type Item,
  type Pt,
  bounds,
} from "./scene";
import { ChevronLeft, ChevronRight } from "lucide-react";
export type Cam = { x: number; y: number; z: number };
export type BoardData = {
  id: string;
  name: string;
  project: string;
  items: Item[];
  cam: Cam;
  grid: boolean;
  paper?: string;
  spacing: number;
  dot: number;
  dc: string;
  updated: number;
  star?: boolean;
};
export const start = { x: 450, y: 382, z: 1 };
export const MemoDraw = memo(Draw);
export function Board({
  b,
  tool,
  shape,
  color,
  size,
  fill,
  ids,
  select,
  cam,
  commit,
  edit,
  turn,
  zoom,
  space,
  stage,
  upload,
  scene,
  sliders,
  hold,
  diagnostics,
  partial,
  eraserSize,
  gamma,
  delay,
  area,
}: {
  hold: boolean;
  diagnostics: boolean;
  partial: boolean;
  eraserSize: number;
  gamma: number;
  delay: number;
  b: BoardData;
  tool: string;
  shape: string;
  color: string;
  size: number;
  fill: boolean;
  ids: string[];
  select: (ids: string[]) => void;
  cam: (c: Cam) => void;
  commit: (items: Item[], converted?: Item[]) => void;
  edit: (at: Pt, o?: Item) => void;
  turn: (o: Item, d: number) => void;
  zoom: (f: number, p?: Pt) => void;
  space: boolean;
  stage: { w: number; h: number; scale: number };
  upload: (files: File[], p?: Pt) => void;
  scene: React.RefObject<SVGGElement | null>;
  sliders: boolean;
  area: (box: number[]) => void;
}) {
  const { w, h, scale } = stage,
    z = scale * b.cam.z,
    c = b.cam,
    ox = w / 2 - c.x * z,
    oy = h / 2 - c.y * z;
  const timer = useRef(0);
  const cursor = useRef<SVGGElement>(null);
  const [debug, report] = useState("Готово");
  const [clock, tick] = useState(0);
  useEffect(() => {
    if (!diagnostics) return;
    const id = setInterval(() => tick(performance.now()), 60);
    return () => clearInterval(id);
  }, [diagnostics]);
  useEffect(() => {
    const cancel = () => {
      contacts.current.clear();
      reset();
      hideCursor();
    };
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("blur", cancel);
      clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    reset();
    hideCursor();
  }, [tool, b.id, space, hold]);
  function hideCursor() {
    cursor.current?.setAttribute("visibility", "hidden");
  }
  function track(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    if (
      space ||
      (drag.current?.mode ?? tool) !== "eraser" ||
      x < 0 ||
      x >= r.width ||
      y < 0 ||
      y >= r.height
    )
      return hideCursor();
    cursor.current?.setAttribute("transform", `translate(${x} ${y})`);
    cursor.current?.setAttribute("visibility", "visible");
  }
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<{
      phase: "drawing" | "waiting" | "recognizing" | "adjusting" | "committing";
      anchor?: Pt;
      since: number;
      base?: Item;
      result?: Item;
      handle?: Pt;
      mode: string;
      first: Pt;
      pts: Pt[];
      target?: Item;
      orig: Item[];
      ids: string[];
      pointer: number;
      isPen: boolean;
      prev: Pt;
    } | null>(null);
  const [draft, setDraft] = useState<Item[] | null>(null),
    [trace, setTrace] = useState<Pt[]>([]),
    [live, setLive] = useState<Item | null>(null);
  const world = (e: { clientX: number; clientY: number }): Pt => {
    const r = svg.current!.getBoundingClientRect();
    return [(e.clientX - r.left - ox) / z, (e.clientY - r.top - oy) / z];
  };
  const contacts = useRef(new Map<number, Pt>());
  const point = (e: PointerEvent): Pt => {
    const [x, y] = world(e);
    return [x, y, e.pointerType === "pen" ? e.pressure : 0.5, e.timeStamp];
  };
  useEffect(() => {
    const el = svg.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.002), world(e));
      else
        cam({
          ...c,
          x: c.x + (e.shiftKey ? e.deltaY : e.deltaX) / z,
          y: c.y + (e.shiftKey ? 0 : e.deltaY) / z,
        });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });
  function down(e: React.PointerEvent<SVGSVGElement>) {
    if (drag.current?.isPen && e.pointerId !== drag.current.pointer) return;
    const p = point(e.nativeEvent);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType === "touch") {
      contacts.current.set(e.pointerId, [e.clientX, e.clientY]);
      if (contacts.current.size > 1) {
        reset();
        return;
      }
    }
    if (drag.current) return;
    let mode =
      space || e.button === 1
        ? "hand"
        : e.button === 5
          ? "eraser"
          : e.button === 2
            ? "lasso"
            : tool;
    const top = [...b.items].reverse().find((o) => hit(o, [p], 3 / z)),
      pdf = b.items.find((o) => o.k === "pdf" && hit(o, [p]));
    let group = ids;
    if (mode === "text") {
      edit(p, top?.k === "text" ? top : undefined);
      return;
    }
    if (
      mode === "select" ||
      (mode === "lasso" && top && ids.includes(top.id))
    ) {
      group = top ? (ids.includes(top.id) ? ids : [top.id]) : [];
      select(group);
      mode = top ? "move" : "rect";
    } else if (mode !== "hand") select([]);
    if (diagnostics) report(mode === "pen" ? "Рисование" : "Готово");
    drag.current = {
      phase: "drawing",
      since: performance.now(),
      mode,
      first: p,
      prev: [e.clientX, e.clientY],
      pts: [p],
      orig: b.items,
      ids: group,
      target: pdf,
      pointer: e.pointerId,
      isPen: e.pointerType === "pen",
    };
    track(e);
    if (mode === "eraser") erase(p, p);
  }
  function erase(p: Pt, q: Pt) {
    setDraft((old) =>
      (old || b.items).flatMap((o) => {
        if (o.k === "pdf") {
          const page = o.page!,
            notes = o.notes?.[page] || [];
          return [
            {
              ...o,
              notes: {
                ...o.notes,
                [page]: notes.flatMap((n) =>
                  eraseInk(
                    n,
                    local(o, p),
                    local(o, q),
                    eraserSize / 2,
                    partial,
                  ),
                ),
              },
            },
          ];
        }
        return eraseInk(o, p, q, eraserSize / 2, partial);
      }),
    );
  }
  function draw(ps: Pt[], mode: string) {
    if (mode === "shape") {
      let a = ps[0],
        end = ps[ps.length - 1];
      if (["Круг", "Квадрат"].includes(shape)) {
        const l = Math.max(Math.abs(end[0] - a[0]), Math.abs(end[1] - a[1]));
        end = [
          a[0] + (end[0] < a[0] ? -l : l),
          a[1] + (end[1] < a[1] ? -l : l),
        ];
      }
      return stroke([a, end], { k: "shape", c: color, size, shape, fill });
    }
    return stroke(ps, {
      k: mode,
      gamma: drag.current?.isPen ? gamma : 1,
      c: color,
      size,
      opacity: mode === "highlight" ? 0.36 : 1,
    });
  }
  function adjust(dr: NonNullable<typeof drag.current>, p: Pt) {
    const o = dr.base!,
      h = dr.handle!;
    const axial = o.shape === "Линия" || o.shape === "Стрелка";
    const center: Pt = axial ? dr.first : [o.x + o.w / 2, o.y + o.h / 2];
    const dx = p[0] - center[0],
      dy = p[1] - center[1],
      hx = h[0] - center[0],
      hy = h[1] - center[1];
    const factor = Math.max(
      0.08,
      Math.min(20, Math.hypot(dx, dy) / Math.max(0.01, Math.hypot(hx, hy))),
    );
    const angle = Math.atan2(dy, dx) - Math.atan2(hy, hx);
    const result = resizeItem(o, factor);
    if (axial) {
      const x = o.x + o.w / 2 - center[0],
        y = o.y + o.h / 2 - center[1];
      result.x =
        center[0] +
        factor * (x * Math.cos(angle) - y * Math.sin(angle)) -
        result.w / 2;
      result.y =
        center[1] +
        factor * (x * Math.sin(angle) + y * Math.cos(angle)) -
        result.h / 2;
    }
    result.r = o.r + (angle * 180) / Math.PI;
    result.size = o.size;
    dr.result = result;
    setLive(result);
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag.current || drag.current.pointer === e.pointerId) track(e);
    if (contacts.current.has(e.pointerId)) {
      const pts = contacts.current,
        other = Array.from(pts.keys()).find((k) => k !== e.pointerId),
        last = pts.get(e.pointerId)!;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (other !== undefined) {
        const [a, d] = pts.get(other)!;
        zoom(
          Math.hypot(e.clientX - a, e.clientY - d) /
            Math.max(1, Math.hypot(last[0] - a, last[1] - d)),
          world({ clientX: (a + e.clientX) / 2, clientY: (d + e.clientY) / 2 }),
        );
        return;
      }
    }
    const dr = drag.current;
    if (!dr || dr.pointer !== e.pointerId) return;
    const { mode, pts, first, prev } = dr,
      p = point(e.nativeEvent),
      dx = p[0] - first[0],
      dy = p[1] - first[1];
    if (dr.phase === "adjusting") return adjust(dr, p);
    if (mode === "hand") {
      cam({
        ...c,
        x: c.x - (e.clientX - prev[0]) / z,
        y: c.y - (e.clientY - prev[1]) / z,
      });
      dr.prev = [e.clientX, e.clientY];
      return;
    }
    if (mode === "move") {
      setDraft(
        dr.orig.map((o) =>
          dr.ids.includes(o.id) ? { ...o, x: o.x + dx, y: o.y + dy } : o,
        ),
      );
      return;
    }
    const events = e.nativeEvent.getCoalescedEvents?.();
    if (mode === "eraser") {
      const samples = events?.length ? events.map(point) : [p];
      for (const q of samples) {
        erase(pts[0], q);
        pts[0] = q;
      }
      return;
    }
    if (events?.length) for (const event of events) pts.push(point(event));
    else pts.push(p);
    if (mode === "pen" && hold && !dr.target) {
      const anchor = dr.anchor;
      if (
        !anchor ||
        Math.hypot(p[0] - anchor[0], p[1] - anchor[1]) * z >
          (dr.isPen ? 5 : 3.5)
      ) {
        clearTimeout(timer.current);
        dr.anchor = p;
        dr.since = performance.now();
        dr.phase = "waiting";
        const count = pts.length;
        if (diagnostics) report("Ожидание");
        timer.current = window.setTimeout(() => {
          if (drag.current !== dr || dr.phase !== "waiting") return;
          dr.phase = "recognizing";
          const elapsed = Math.round(performance.now() - dr.since) + " мс";
          const o = recognize(
            pts.slice(0, count),
            z,
            color,
            size,
            (guess, reason) => {
              if (diagnostics)
                report(`Отказ · ${guess} · ${elapsed} · ${reason}`);
            },
          );
          if (!o) {
            dr.phase = "drawing";
            return;
          }
          dr.phase = "adjusting";
          dr.base = o;
          dr.result = o;
          dr.handle = pts[pts.length - 1];
          if (diagnostics) report(`Изменение · ${o.shape} · ${elapsed}`);
          setLive(o);
        }, delay);
      }
    }
    if (mode === "lasso") setTrace(pts.slice());
    else if (mode === "rect" || mode === "area")
      setTrace([first, [p[0], first[1]], p, [first[0], p[1]]]);
    else setLive(draw(pts, mode));
  }
  function reset() {
    clearTimeout(timer.current);

    drag.current = null;
    setDraft(null);
    setTrace([]);
    setLive(null);
  }
  function up(e: React.PointerEvent<SVGSVGElement>) {
    contacts.current.delete(e.pointerId);
    const dr = drag.current;
    if (!dr || dr.pointer !== e.pointerId) return;
    const { mode, pts, target } = dr;
    if (e.pointerType === "touch" || tool !== "eraser") hideCursor();
    if (dr.phase === "adjusting") adjust(dr, point(e.nativeEvent));
    if (diagnostics && dr.phase === "waiting")
      report(
        `Отпущено до задержки · ${Math.round(performance.now() - dr.since)} мс`,
      );
    dr.phase = "committing";
    if (dr.result) {
      if (diagnostics) report((old) => old.replace("Изменение", "Сохранено"));
      commit([...b.items, draw(pts, mode)], [...b.items, dr.result]);
    } else if (mode === "area") {
      if (trace.length) {
        let r = bounds(trace);
        if (r.w > 0 && r.h > 0) area([r.x, r.y, r.w, r.h]);
      }
    } else if (mode === "lasso" || mode === "rect")
      select(
        b.items
          .filter((o) => hit(o, trace.length ? trace : pts))
          .map((o) => o.id),
      );
    else if (draft) commit(draft);
    else if (!["move", "hand", "eraser"].includes(mode)) {
      const p = point(e.nativeEvent);
      if (
        pts.length > 1 ||
        Math.hypot(pts[0][0] - p[0], pts[0][1] - p[1]) > 0.2
      )
        pts.push(p);
      if (target) {
        let page = target.page!;
        const n = draw(
          pts.map((p) => local(target, p)),
          mode,
        );
        commit(
          b.items.map((o) =>
            o === target
              ? {
                  ...o,
                  notes: {
                    ...o.notes,
                    [page]: [...(o.notes?.[page] || []), n],
                  },
                }
              : o,
          ),
        );
      } else commit([...b.items, draw(pts, mode)]);
    }
    reset();
  }
  const items = draft || b.items,
    step = b.spacing * z * (b.spacing * z < 6 ? 5 : b.spacing * z < 12 ? 2 : 1);
  return (
    <>
      <svg
        ref={svg}
        className="paper"
        width="100%"
        height="100%"
        style={{
          cursor:
            space || tool === "hand"
              ? "grab"
              : tool === "eraser"
                ? "none"
                : tool === "select"
                  ? "default"
                  : tool === "text"
                    ? "text"
                    : "crosshair",
          backgroundColor: b.paper || "var(--paper)",
          backgroundImage: b.grid
            ? `radial-gradient(circle,${b.dc === "#d9dbe6" ? (b.paper ? (parseInt(b.paper.slice(1, 3), 16) > 135 ? "#dbdce5" : "#595966") : "var(--dots)") : b.dc} ${b.dot}px,transparent ${b.dot + 0.35}px)`
            : "none",
          backgroundSize: `${step}px ${step}px`,
          backgroundPosition: `${ox}px ${oy}px`,
        }}
        onPointerEnter={track}
        onPointerLeave={hideCursor}
        onLostPointerCapture={(e) => {
          contacts.current.delete(e.pointerId);
          if (drag.current?.pointer === e.pointerId) {
            reset();
            hideCursor();
            if (diagnostics) report("Потеря захвата");
          }
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(e) => {
          contacts.current.delete(e.pointerId);
          if (drag.current?.pointer === e.pointerId) {
            reset();
            hideCursor();
            if (diagnostics) report("Ввод отменён");
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        onDoubleClick={(e) => {
          if (tool === "select") {
            let p = world(e),
              o = b.items.find((o) => o.k === "text" && hit(o, [p]));
            if (o) edit(p, o);
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(Array.from(e.dataTransfer.files), world(e));
        }}
      >
        <g transform={`translate(${ox} ${oy}) scale(${z})`}>
          <g ref={scene}>
            {items.map((o) => (
              <MemoDraw key={o.id} o={o} />
            ))}
          </g>
          {live && <Draw o={live} />}
          {items
            .filter((o) => ids.includes(o.id))
            .map((o) => (
              <rect
                key={o.id}
                transform={transform(o)}
                x={-6 / z}
                y={-6 / z}
                width={o.w + 12 / z}
                height={o.h + 12 / z}
                rx={4 / z}
                fill="#08978d10"
                stroke="#08978d"
                strokeWidth={1.5 / z}
              />
            ))}
          {trace.length > 0 && (
            <polygon
              points={trace.map((p) => p.slice(0, 2).join(",")).join(" ")}
              fill="#14b8a618"
              stroke="#08978d"
              strokeWidth={1.5 / z}
              strokeDasharray={`${5 / z} ${4 / z}`}
            />
          )}
        </g>
        <g
          ref={cursor}
          className="eraser-ring"
          pointerEvents="none"
          visibility="hidden"
        >
          <circle
            r={(eraserSize * z) / 2}
            stroke="white"
            strokeWidth="3"
            fill="#97e2dc44"
          />
          <circle
            r={(eraserSize * z) / 2}
            stroke="#102f41"
            strokeWidth="1.4"
            fill="none"
          />
        </g>
      </svg>
      {diagnostics && (
        <output className="glass debug">
          Draw & Hold · {debug}
          {debug === "Ожидание" &&
            drag.current &&
            ` · ${Math.max(0, Math.round(clock - drag.current.since))} / ${delay} мс`}
        </output>
      )}
      {items
        .filter((o) => o.k === "pdf")
        .map((o) => (
          <div
            key={o.id}
            className="glass page"
            style={{
              left: ox + (o.x + o.w / 2) * z,
              top: Math.max(8, Math.min(h - 170, oy + o.y * z - 43)),
            }}
          >
            <button disabled={o.page === 1} onClick={() => turn(o, -1)}>
              <ChevronLeft />
            </button>
            {o.page} / {o.total}
            <button disabled={o.page === o.total} onClick={() => turn(o, 1)}>
              <ChevronRight />
            </button>
          </div>
        ))}
      {sliders &&
        (["x", "y"] as const).map((axis) => {
          const horiz = axis === "x",
            mid = horiz ? 450 : 382,
            len = (horiz ? w : h) / z,
            range = Math.max(
              len,
              ...items.map(
                (o) => Math.abs(o[axis] - mid) + (horiz ? o.w : o.h),
              ),
            );
          return (
            <input
              key={axis}
              className={"slider " + axis}
              type="range"
              aria-label={axis}
              min={-1.55}
              max={1.55}
              step=".001"
              value={Math.atan((c[axis] - mid) / range)}
              style={
                {
                  "--thumb": `${Math.max(12, (60 * len) / range)}px`,
                } as React.CSSProperties
              }
              onChange={(e) =>
                cam({ ...c, [axis]: mid + range * Math.tan(+e.target.value) })
              }
            />
          );
        })}
    </>
  );
}
