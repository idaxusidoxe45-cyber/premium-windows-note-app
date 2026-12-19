import { coast } from "./motion";
import { replay } from "./replay";
import { useState, useRef, useEffect, useLayoutEffect, type CSSProperties } from "react";
import { get, set } from "idb-keyval";
import {
  PanelLeft,
  Plus,
  Clock3,
  LayoutGrid,
  Zap,
  Search,
  ChevronRight,
  ChevronDown,
  FileText,
  Folder,
  Settings,
  Undo2,
  Redo2,
  Ellipsis,
  Upload,
  GripVertical,
  MousePointer2,
  Hand,
  PenLine,
  Highlighter,
  Eraser,
  Lasso,
  Shapes,
  Type,
  ImagePlus,
  Minus,
  Maximize,
  Star,
  X,
  Check,
  Copy,
  Trash2,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Pencil,
  Download,
  HardDrive,
  Keyboard,
  MoveRight,
  Paintbrush,
  Scan,
  FilePlus2,
  Sun,
  Moon,
  Monitor,
  CloudCheck,
  SlidersHorizontal,
} from "lucide-react";
import { Board, start, type BoardData } from "./Board";
import { item, uid, sample, ink, scale, type Item, type Pt } from "./scene";
import { load, renderPage, save, exportBoard } from "./files";
const colors = [ink, "#8759f5", "#ff6975", "#28bd99", "#458fff"],
  folders = ["#20b5a5", "#f5b552", "#9383ee", "#6da4ff", "#f587aa"];
const tools = [
  ["select", "Выбор", MousePointer2],
  ["hand", "Рука", Hand],
  ["pen", "Перо", PenLine],
  ["highlight", "Выделитель", Highlighter],
  ["eraser", "Ластик", Eraser],
  ["lasso", "Лассо", Lasso],
  ["shape", "Фигуры", Shapes],
  ["text", "Текст", Type],
  ["import", "Изображение или PDF", ImagePlus],
] as const;
const nav = [
  ["Поиск", Search],
  ["Недавние", Clock3],
  ["Все холсты", LayoutGrid],
  ["Быстрые заметки", Zap],
] as const;
const shapes = [
  "Линия",
  "Стрелка",
  "Ломаная",
  "Круг",
  "Эллипс",
  "Прямоугольник",
  "Квадрат",
  "Треугольник",
  "Звезда",
  "Многоугольник",
];
const board = (
  name: string,
  project: string,
  items: Item[] = [],
): BoardData => ({
  id: uid(),
  name,
  project,
  items,
  cam: start,
  grid: true,
  spacing: 24,
  dot: 0.9,
  dc: "#d9dbe6",
  updated: Date.now(),
});
function initial() {
  const first = board("Поездка в Италию", "1", sample());
  return {
    boards: [
      first,
      board("Планы на месяц", "1"),
      board("Идеи и мысли", "1"),
      board("Лекции", "2"),
      board("Концепции", "3"),
    ],
    current: first.id,
    projects: [
      "Быстрые заметки",
      "Личное",
      "Учёба",
      "Работа",
      "Вдохновение",
    ].map((name, i) => ({
      id: String(i),
      name,
      color: folders[(i + 4) % 5],
      open: i === 1,
    })),
    theme: "Светлая",
    quick: true,
    gamma: 1,
    hold: true,
    diagnostics: false,
    partial: false,
    delay: 570,
    sliders: true,
    vertical: false,
    reduced: false,
    glass: true,
    pos: null as null | { x: number; y: number },
    color: ink,
    sizes: { pen: 3, shape: 3, highlight: 23, eraser: 20, marker: 8 } as Record<
      string,
      number
    >,
  };
}
type DB = ReturnType<typeof initial>;
const key = "luma.workspace.1";
function dateName() {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ")
    .replace(":", "-");
}
function Logo() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="wave" x2=".7" y2="1">
          <stop stopColor="#42dfcb" />
          <stop offset="1" stopColor="#00776f" />
        </linearGradient>
      </defs>
      <path d="M3 28 12 7C16 -1 29 0 26 9L15 35Q0 39 3 28" fill="url(#wave)" />
      <path
        d="M4 34Q8 35 17 26L26 18Q33 12 38 20L29 32Q26 37 19 37H10Q6 37 4 34"
        fill="#15bcae"
      />
      <path
        d="M5 34Q12 37 21 30Q32 21 39 28L34 34Q31 38 22 38H11Q6 38 5 34"
        fill="#087e80"
      />
    </svg>
  );
}
function Range(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const min = Number(props.min ?? 0),
    max = Number(props.max ?? 100);
  return (
    <input
      {...props}
      type="range"
      style={
        {
          "--fill": `${(100 * (Number(props.value) - min)) / (max - min)}%`,
        } as React.CSSProperties
      }
    />
  );
}
export default function App() {
  const [db, D] = useState<DB>(initial),
    [ready, R] = useState(false),
    [status, S] = useState("Загрузка…"),
    [side, Side] = useState(innerWidth > 840),
    [win, W] = useState([innerWidth, innerHeight]),
    [tool, T] = useState("pen"),
    [shape, Shape] = useState("Прямоугольник"),
    [fill, Fill] = useState(false),
    [pop, P] = useState(""),
    [modal, M] = useState(""),
    [val, V] = useState(""),
    [ids, I] = useState<string[]>([]),
    [space, Space] = useState(false),
    [diagnosis, Diagnose] = useState("Коснитесь пером этой области"),
    [busy, Busy] = useState(false),
    [format, F] = useState("PNG"),
    [scope, Scope] = useState("Весь холст"),
    [rect, Rect] = useState<number[]>(),
    [edit, E] = useState<Item>(),
    [bold, B] = useState(false),
    [italic, It] = useState(false),
    [font, Font] = useState("Inter Variable"),
    [fs, Fs] = useState(28);
  const savedItems = useRef<Item[] | null>(null),
    scene = useRef<SVGGElement>(null),
    file = useRef<HTMLInputElement>(null),
    restore = useRef<HTMLInputElement>(null),
    clip = useRef<Item[]>([]),
    history = useRef<{ prev: Item[][]; next: Item[][] }>({
      prev: [],
      next: [],
    }),
    bar = useRef<HTMLDivElement>(null),
    nativeFile = useRef<HTMLInputElement>(null),
    velocity = useRef({ x: 0, y: 0, t: 0, vx: 0, vy: 0 }),
    position = useRef<Pt | null>(null),
    target = useRef(""),
    textAt = useRef<Pt>([0, 0]),
    seq = useRef(0);
  const b = db.boards.find((o) => o.id === db.current)!,
    project = db.projects.find((p) => p.id === b.project)!,
    selected = b.items.filter((o) => ids.includes(o.id)),
    color = db.color,
    size = db.sizes[tool] || 3;
  const sw = win[0] <= 840 ? 0 : win[0] < 1150 ? 232 : 260,
    w = win[0] - (side ? sw : 0),
    h = win[1] - 68,
    stage = {
      w,
      h,
      scale: Math.max(0.18, Math.min((w - 32) / 900, (h - 133) / 680, 1.35)),
    },
    z = stage.scale * b.cam.z;
  const patch = (d: Partial<DB>) => D((a) => ({ ...a, ...d })),
    update = (d: Partial<BoardData>) =>
      D((a) => ({
        ...a,
        boards: a.boards.map((o) => (o.id === b.id ? { ...o, ...d } : o)),
      }));
  useEffect(() => {
    let active = true;
    get<DB>(key)
      .then((d) => {
        if (active) {
          if (d) D(d);
          R(true);
        }
      })
      .catch(() => S("Ошибка чтения данных"));
    const resize = () => {
      W([innerWidth, innerHeight]);
      if (innerWidth <= 840) Side(false);
    };
    window.addEventListener("resize", resize);
    return () => {
      active = false;
      window.removeEventListener("resize", resize);
    };
  }, []);
  useLayoutEffect(() => {
    if (!ready) return;
    const n = ++seq.current;
    S("Сохранение…");
    const flush = () => {
      savedItems.current = b.items;
      set(key, db)
        .then(() => {
          if (n === seq.current) S("Сохранено локально");
        })
        .catch(() => {
          if (n === seq.current) S("Ошибка записи — сделайте копию");
        });
    };
    if (savedItems.current !== b.items) {
      flush();
      return;
    }
    let pending = true;
    const saveOnce = () => {
      if (pending) {
        pending = false;
        flush();
      }
    };
    const onVisibility = () => {
      if (document.hidden) saveOnce();
    };
    const timer = setTimeout(saveOnce, 180);
    document.addEventListener("visibilitychange", onVisibility);
    onVisibility();
    window.addEventListener("pagehide", saveOnce);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", saveOnce);
    };
  }, [db, ready]);
  function open(name: string, value = "", id = "") {
    P("");
    V(value);
    target.current = id;
    M(name);
  }
  function clear() {
    history.current = { prev: [], next: [] };
    I([]);
    P("");
    M("");
    T("pen");
    if (!sw) Side(false);
  }
  function go(id: string) {
    clear();
    patch({
      current: id,
      boards: db.boards.map((o) =>
        o.id === id ? { ...o, updated: Date.now() } : o,
      ),
      projects: db.projects.map((p) =>
        db.boards.some((o) => o.id === id && o.project === p.id)
          ? { ...p, open: true }
          : p,
      ),
    });
  }
  function create(pid = b.project) {
    const n = board(pid === "0" ? dateName() : "Новый холст", pid);
    clear();
    patch({
      boards: [n, ...db.boards],
      current: n.id,
      projects: db.projects.map((p) =>
        p.id === pid ? { ...p, open: true } : p,
      ),
    });
    if (pid === "0" && sw) Side(true);
  }
  function commit(items: Item[], converted?: Item[]) {
    const s = history.current;
    s.prev = [...s.prev.slice(-59), b.items];
    s.next = [];
    if (converted) s.prev.push(items);
    update({ items: converted || items, updated: Date.now() });
  }
  function undo(redo = false) {
    const s = history.current,
      items = (redo ? s.next : s.prev).pop();
    if (items) {
      (redo ? s.prev : s.next).push(b.items);
      I([]);
      update({ items });
    }
  }
  function change(fn: (o: Item) => Item) {
    commit(b.items.map((o) => (ids.includes(o.id) ? fn(o) : o)));
  }
  function remove() {
    commit(b.items.filter((o) => !ids.includes(o.id)));
    I([]);
  }
  function paste(list: Item[]) {
    if (!list.length) return;
    let copies = list.map((o) => ({
      ...o,
      id: uid(),
      x: o.x + 24,
      y: o.y + 24,
    }));
    commit([...b.items, ...copies]);
    I(copies.map((o) => o.id));
    T("select");
  }
  function zoom(f: number, p: Pt = [b.cam.x, b.cam.y]) {
    let c = b.cam,
      v = Math.max(0.08, Math.min(12, c.z * f));
    update({
      cam: {
        z: v,
        x: p[0] + ((c.x - p[0]) * c.z) / v,
        y: p[1] + ((c.y - p[1]) * c.z) / v,
      },
    });
  }
  function pick(c: string) {
    patch({ color: c });
    if (ids.length) change((o) => ({ ...o, c }));
  }
  function editText(at: Pt, o?: Item, first = "") {
    textAt.current = at;
    E(o);
    B(!!o?.bold);
    It(!!o?.italic);
    Fs(o?.size || 28);
    Font(o?.font || "Inter Variable");
    if (o) patch({ color: o.c });
    open(
      o ? "Редактировать текст" : first ? "Быстрый текст" : "Текст",
      o?.t || first,
    );
  }
  function submit() {
    if (!val.trim()) return;
    const id = target.current;
    if (modal === "Новый проект") {
      patch({
        projects: [
          ...db.projects,
          {
            id: uid(),
            name: val.trim(),
            color: folders[(db.projects.length - 1) % 5],
            open: true,
          },
        ],
      });
    } else if (modal === "Название проекта")
      patch({
        projects: db.projects.map((p) =>
          p.id === id ? { ...p, name: val.trim() } : p,
        ),
      });
    else if (modal === "Название холста")
      patch({
        boards: db.boards.map((o) =>
          o.id === id ? { ...o, name: val.trim() } : o,
        ),
      });
    else {
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.font = `${italic ? "italic " : ""}${bold ? "700" : "400"} ${fs}px "${font}"`;
      const lines = val.split("\n"),
        tw = Math.max(...lines.map((s) => ctx.measureText(s).width)),
        th = fs * 1.2 * lines.length,
        mid = modal === "Быстрый текст",
        o = item(
          "text",
          textAt.current[0] - (mid ? tw / 2 : 0),
          textAt.current[1] - (mid ? th / 2 : 0),
          tw,
          th,
          { t: val, c: color, font, size: fs, bold, italic },
        );
      commit(
        edit
          ? b.items.map((n) =>
              n.id === edit.id ? { ...o, id: n.id, x: n.x, y: n.y, r: n.r } : n,
            )
          : [...b.items, o],
      );
      T("select");
      I([o.id]);
    }
    M("");
  }
  async function upload(files: File[], p: Pt = [b.cam.x, b.cam.y]) {
    if (!files.length) return;
    Busy(true);
    try {
      let list = [];
      for (const f of files)
        list.push(
          await load(f, p[0] + list.length * 36, p[1] + list.length * 36),
        );
      commit([...b.items, ...list]);
      I(list.map((o) => o.id));
      T("select");
    } catch (e) {
      alert("Не удалось импортировать файл: " + e);
    } finally {
      Busy(false);
    }
  }
  async function turn(o: Item, d: number) {
    Busy(true);
    try {
      let page = o.page! + d;
      let data = await renderPage(o.pdf!, page, o.id);
      commit(
        b.items.map((n) =>
          n.id === o.id
            ? { ...o, page, src: data.src, h: o.w * data.ratio }
            : n,
        ),
      );
    } catch (e) {
      alert("Ошибка PDF: " + e);
    } finally {
      Busy(false);
    }
  }
  function toggle(s: string) {
    P(pop === s ? "" : s);
  }
  function choose(s: string) {
    if (s === "import") {
      P("");
      file.current?.click();
      return;
    }
    P(
      s === "shape" ||
        (s === tool && ["pen", "highlight", "eraser", "marker"].includes(s))
        ? pop === "tool"
          ? ""
          : "tool"
        : "",
    );
    T(s);
    I([]);
  }
  function moveBoard(id: string, pid: string, before = "") {
    if (id === before) return;
    let n = db.boards.find((o) => o.id === id);
    if (!n) return;
    let boards = db.boards.filter((o) => o !== n);
    boards.splice(
      before ? boards.findIndex((o) => o.id === before) : boards.length,
      0,
      { ...n, project: pid },
    );
    patch({
      boards,
      projects: db.projects.map((p) =>
        p.id === pid ? { ...p, open: true } : p,
      ),
    });
    M("");
    P("");
  }
  function destroy() {
    let id = target.current,
      isP = modal === "Удалить проект?",
      boards = db.boards.filter((o) => (isP ? o.project : o.id) !== id);
    if (!boards.length) boards.push(board("Новый холст", "0"));
    clear();
    patch({
      boards,
      current: boards.some((o) => o.id === b.id) ? b.id : boards[0].id,
      projects: db.projects.filter((p) => !isP || p.id !== id),
    });
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        P("");
        M("");
        I([]);
        if (tool === "area") {
          T("pen");
          Scope("Весь холст");
        }
        return;
      }
      if (
        modal ||
        busy ||
        !ready ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement)?.tagName,
        )
      )
        return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl) {
        switch (e.code) {
          case "KeyZ":
            undo(e.shiftKey);
            break;
          case "KeyY":
            undo(true);
            break;
          case "KeyC":
            clip.current = selected;
            break;
          case "KeyA":
            T("select");
            I(b.items.map((n) => n.id));
            break;
          case "KeyN":
            create(e.altKey ? "0" : b.project);
            break;
          case "KeyK":
            open("Поиск");
            break;
          case "KeyE":
            open("Экспорт");
            break;
          case "Equal":
            zoom(1.2);
            break;
          case "Minus":
            zoom(1 / 1.2);
            break;
          case "Digit0":
            update({ cam: start });
            break;
          default:
            return;
        }
        e.preventDefault();
        return;
      }
      if (e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        Space(true);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (ids.length) remove();
      } else if (e.key.length === 1 && db.quick) {
        e.preventDefault();
        editText([b.cam.x, b.cam.y], undefined, e.key);
      }
    };
    const up = (e: KeyboardEvent) => {
        if (e.code === "Space") Space(false);
      },
      blur = () => Space(false),
      onPaste = (e: ClipboardEvent) => {
        if (modal || busy) return;
        const files = Array.from(e.clipboardData?.files || []);
        if (files.length) upload(files);
        else if (clip.current.length) paste(clip.current);
        else if (e.clipboardData?.getData("text"))
          editText(
            [b.cam.x, b.cam.y],
            undefined,
            e.clipboardData.getData("text"),
          );
      };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      window.removeEventListener("paste", onPaste);
    };
  });
  const palette = (
    <div className="colors">
      {colors.map((c) => (
        <button
          key={c}
          title={c}
          className={color === c ? "chosen" : ""}
          style={{ background: c, "--tone": c } as CSSProperties}
          onClick={() => pick(c)}
        />
      ))}
      <button
        title="Палитра"
        className="rainbow"
        onClick={() => toggle("palette")}
      />
    </div>
  );
  const isText = ["Текст", "Редактировать текст", "Быстрый текст"].includes(
      modal,
    ),
    isName = ["Новый проект", "Название проекта", "Название холста"].includes(
      modal,
    ),
    isList = nav.some((n) => n[0] === modal) || modal === "Избранное";
  const rename = (o: BoardData) => open("Название холста", o.name, o.id);
  const toolsOptions = (
    <>
      <label>
        Толщина <strong>{size} px</strong>
        <Range
          min="1"
          max={tool === "eraser" ? 90 : 128}
          value={size}
          onChange={(e) =>
            patch({ sizes: { ...db.sizes, [tool]: +e.target.value } })
          }
        />
      </label>
      {tool === "eraser" && (
        <>
          <div className="row modes">
            {["Весь штрих", "Частично"].map((s, i) => (
              <button
                key={s}
                className={Boolean(db.partial) === Boolean(i) ? "active" : ""}
                onClick={() => patch({ partial: Boolean(i) })}
              >
                {s}
              </button>
            ))}
          </div>
          {db.partial && <p>Частично стираются только рукописные штрихи.</p>}
        </>
      )}
      {tool === "shape" && (
        <>
          <div className="choices">
            {shapes.map((s) => (
              <button
                key={s}
                className={s === shape ? "active" : ""}
                onClick={() => {
                  Shape(s);
                  P("");
                }}
              >
                {s}
              </button>
            ))}
          </div>
          <label>
            Заливка
            <input
              type="checkbox"
              checked={fill}
              onChange={() => Fill(!fill)}
            />
          </label>
        </>
      )}
      {["pen", "marker", "highlight"].includes(tool) && (
        <div className="row">
          {[
            ["pen", "Перо"],
            ["marker", "Маркер"],
            ["highlight", "Выделитель"],
          ].map(([k, s]) => (
            <button
              className={tool === k ? "active" : ""}
              key={k}
              onClick={() => T(k)}
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </>
  );
  if (!ready)
    return (
      <div className="loading">
        <Logo />
        {status}
      </div>
    );
  return (
    <div
      className={
        "app " +
        (db.theme === "Тёмная"
          ? "dark"
          : db.theme === "Системная"
            ? "system"
            : "") +
        (db.reduced ? " still" : "") +
        (db.glass ? "" : " solid")
      }
      onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest(".keep")) P("");
      }}
    >
      {side && (
        <>
          {!sw && <div className="shade" onClick={() => Side(false)} />}
          <aside>
            <div className="brand">
              <Logo />
              Luma
              <button title="Свернуть меню" onClick={() => Side(false)}>
                <PanelLeft />
              </button>
            </div>
            <button className="primary new" onClick={() => create()}>
              <Plus />
              Новый холст
            </button>
            <nav>
              {nav.map(([label, Icon]) => (
                <button key={label} onClick={() => open(label)}>
                  <Icon />
                  {label}
                  {label === "Поиск" && <kbd>Ctrl K</kbd>}
                </button>
              ))}
            </nav>
            <div className="projects">
              <div className="heading">
                Проекты
                <button
                  title="Новый проект"
                  onClick={() => open("Новый проект")}
                >
                  <Plus />
                </button>
              </div>
              {db.projects.slice(1).map((p) => (
                <section
                  key={p.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) =>
                    moveBoard(e.dataTransfer.getData("text/plain"), p.id)
                  }
                >
                  <div className="project line">
                    <button
                      className="expand"
                      onClick={() =>
                        patch({
                          projects: db.projects.map((n) =>
                            n === p ? { ...p, open: !p.open } : n,
                          ),
                        })
                      }
                      onDoubleClick={() =>
                        open("Название проекта", p.name, p.id)
                      }
                    >
                      {p.open ? <ChevronDown /> : <ChevronRight />}
                      <Folder style={{ color: p.color, fill: p.color }} />
                      <span>{p.name}</span>
                    </button>
                    <button
                      title="Меню проекта"
                      className="more"
                      onClick={() => open("Проект", p.name, p.id)}
                    >
                      <Ellipsis />
                    </button>
                  </div>
                  {p.open && (
                    <div className="tree">
                      {db.boards
                        .filter((o) => o.project === p.id)
                        .map((o) => (
                          <div
                            key={o.id}
                            className={
                              "line " + (b.id === o.id ? "active" : "")
                            }
                            draggable
                            onDragStart={(e) =>
                              e.dataTransfer.setData("text/plain", o.id)
                            }
                            onDrop={(e) => {
                              e.stopPropagation();
                              moveBoard(
                                e.dataTransfer.getData("text/plain"),
                                p.id,
                                o.id,
                              );
                            }}
                          >
                            <button
                              className="expand"
                              onClick={() => go(o.id)}
                              onDoubleClick={() => rename(o)}
                            >
                              <FileText />
                              <span>{o.name}</span>
                            </button>
                            <button
                              title="Меню холста"
                              className="more"
                              onClick={() => open("Холст", o.name, o.id)}
                            >
                              <Ellipsis />
                            </button>
                          </div>
                        ))}
                      {!db.boards.some((o) => o.project === p.id) && (
                        <button onClick={() => create(p.id)}>
                          <Plus />
                          Новый холст
                        </button>
                      )}
                    </div>
                  )}
                </section>
              ))}
            </div>
            <footer>
              <button onClick={() => open("Настройки")}>
                <Settings />
                Настройки
              </button>
              <div className="save">
                <CloudCheck />
                {status}
              </div>
            </footer>
          </aside>
        </>
      )}
      <main>
        <header>
          {!side && (
            <button title="Меню" onClick={() => Side(true)}>
              <PanelLeft />
            </button>
          )}
          <button className="crumb" onClick={() => open("Все холсты")}>
            <Folder />
            {project.name}
          </button>
          <ChevronRight className="sep" />
          <button className="title" onClick={() => rename(b)}>
            <span>{b.name}</span>
          </button>
          <button
            title="Избранное"
            className="favorite"
            onClick={() => update({ star: !b.star })}
          >
            <Star style={b.star ? { fill: "#ffcb56", color: "#eca92d" } : {}} />
          </button>
          <div className="spacer" />
          <button
            className="theme-switch"
            title="Тема оформления"
            onClick={() => open("Настройки")}
          >
            {db.theme === "Тёмная" ? (
              <Moon />
            ) : db.theme === "Системная" ? (
              <Monitor />
            ) : (
              <Sun />
            )}
          </button>
          <i className="theme-switch" />
          <button
            title="Отменить"
            disabled={!history.current.prev.length}
            onClick={() => undo()}
          >
            <Undo2 />
          </button>
          <button
            title="Повторить"
            disabled={!history.current.next.length}
            onClick={() => undo(true)}
          >
            <Redo2 />
          </button>
          <i />
          <button
            className="export"
            onClick={() => open("Экспорт")}
            title="Экспорт"
          >
            <Upload />
            <span>Экспорт</span>
          </button>
          <button title="Ещё" className="keep" onClick={() => toggle("menu")}>
            <Ellipsis />
          </button>
          {pop === "menu" && (
            <div className="glass menu keep">
              <button onClick={() => rename(b)}>
                <Pencil />
                Переименовать
              </button>
              <button onClick={() => open("Переместить", "", b.id)}>
                <MoveRight />
                Переместить
              </button>
              <button onClick={() => open("Фон холста")}>
                <Paintbrush />
                Фон холста
              </button>
              <button onClick={() => open("Избранное")}>
                <Star />
                Избранное
              </button>
              <button onClick={() => open("Горячие клавиши")}>
                <Keyboard />
                Горячие клавиши
              </button>
              <button
                className="danger"
                onClick={() => open("Удалить холст?", b.name, b.id)}
              >
                <Trash2 />
                Удалить холст
              </button>
            </div>
          )}
        </header>
        <div
          className={
            "workspace " +
            (b.paper
              ? parseInt(b.paper.slice(1, 3), 16) > 135
                ? "lightpaper"
                : "darkpaper"
              : "")
          }
        >
          <Board
            key={b.id}
            {...{
              b,
              tool,
              shape,
              fill,
              color,
              size,
              ids,
              stage,
              space,
              scene,
              upload,
              zoom,
              commit,
              turn,
            }}
            gamma={db.gamma ?? 1}
            hold={db.hold ?? true}
            diagnostics={db.diagnostics ?? false}
            partial={db.partial ?? false}
            eraserSize={db.sizes.eraser ?? 20}
            delay={db.delay || 570}
            sliders={db.sliders}
            select={I}
            cam={(cam) => update({ cam })}
            edit={editText}
            area={(r) => {
              Rect(r);
              Scope("Область");
              T("pen");
              open("Экспорт");
            }}
          />
          {tool === "area" && (
            <div className="selection glass">
              Выделите область экспорта · Esc — отмена
            </div>
          )}
          {selected.length > 0 && (
            <div className="selection glass">
              <span>{selected.length}</span>
              {selected.length === 1 && selected[0].k === "text" && (
                <button
                  title="Редактировать"
                  onClick={() => editText([0, 0], selected[0])}
                >
                  <Pencil />
                </button>
              )}
              <button
                title="Уменьшить"
                onClick={() => change((o) => scale(o, 0.9))}
              >
                <ZoomOut />
              </button>
              <button
                title="Увеличить"
                onClick={() => change((o) => scale(o, 1.1))}
              >
                <ZoomIn />
              </button>
              <button
                title="Повернуть"
                onClick={() => change((o) => ({ ...o, r: o.r + 15 }))}
              >
                <RotateCw />
              </button>
              <button title="Дублировать" onClick={() => paste(selected)}>
                <Copy />
              </button>
              <button title="Удалить" onClick={remove}>
                <Trash2 />
              </button>
              <button title="Снять выделение" onClick={() => I([])}>
                <X />
              </button>
            </div>
          )}
          <div
            className={"dock keep " + (db.vertical ? "vertical" : "")}
            ref={bar}
            style={
              db.pos
                ? {
                    left: Math.max(
                      4,
                      Math.min(
                        w - (bar.current?.offsetWidth || 0) - 4,
                        db.pos.x,
                      ),
                    ),
                    top: Math.max(
                      4,
                      Math.min(
                        h - (bar.current?.offsetHeight || 0) - 4,
                        db.pos.y,
                      ),
                    ),
                    bottom: "auto",
                    transform: "none",
                  }
                : {}
            }
          >
            <div className="glass toolbar">
              <button
                className="grip"
                title="Перетащить · двойной клик для поворота"
                onDoubleClick={() =>
                  patch({ vertical: !db.vertical, pos: null })
                }
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  let r = bar.current!.getBoundingClientRect();
                  velocity.current = {
                    x: e.clientX,
                    y: e.clientY,
                    t: e.timeStamp,
                    vx: 0,
                    vy: 0,
                  };
                  position.current = [e.clientX - r.left, e.clientY - r.top];
                }}
                onPointerMove={(e) => {
                  if (!position.current) return;
                  const x = e.clientX - position.current[0] - (win[0] - w),
                    y = e.clientY - position.current[1] - 68;
                  const v = velocity.current,
                    dt = Math.max(8, e.timeStamp - v.t);
                  velocity.current = {
                    x: e.clientX,
                    y: e.clientY,
                    t: e.timeStamp,
                    vx: (e.clientX - v.x) / dt,
                    vy: (e.clientY - v.y) / dt,
                  };
                  patch({ pos: { x: x < 18 ? 6 : x, y: y < 18 ? 6 : y } });
                }}
                onPointerUp={(e) => {
                  const v = velocity.current,
                    el = bar.current;
                  if (
                    !position.current ||
                    !el ||
                    !db.pos ||
                    db.reduced ||
                    matchMedia("(prefers-reduced-motion: reduce)").matches ||
                    e.timeStamp - v.t > 80 ||
                    !Math.hypot(v.vx, v.vy)
                  )
                    return;
                  const a = el.offsetLeft,
                    b = el.offsetTop;
                  const x = Math.max(
                      4,
                      Math.min(w - el.offsetWidth - 4, a + v.vx * 54),
                    ),
                    y = Math.max(
                      4,
                      Math.min(h - el.offsetHeight - 4, b + v.vy * 54),
                    );
                  patch({ pos: { x, y } });
                  coast(el, a - x, b - y);
                }}
                onLostPointerCapture={() => (position.current = null)}
              >
                <GripVertical />
              </button>
              {tools.map(([s, name, Icon], i) => (
                <div className="slot" key={s}>
                  {(i === 2 || i === 6) && <i />}
                  <button
                    aria-pressed={s === tool}
                    title={name}
                    className={
                      s === tool || (s === "pen" && tool === "marker")
                        ? "current"
                        : ""
                    }
                    onClick={() => choose(s)}
                  >
                    {s === "pen" && tool === "marker" ? (
                      <Paintbrush />
                    ) : (
                      <Icon />
                    )}
                    {s === "pen" && <b style={{ background: color }} />}
                  </button>
                </div>
              ))}
              <i />
              {palette}
              {["pen", "eraser", "marker", "highlight", "shape"].includes(
                tool,
              ) && (
                <button
                  title="Толщина и параметры"
                  className="nib"
                  onClick={() => toggle("tool")}
                >
                  <span
                    style={{
                      width: Math.min(13, 3 + Math.sqrt(size)),
                      background: tool === "eraser" ? "transparent" : color,
                    }}
                  />
                  {size} px
                  <ChevronDown />
                </button>
              )}
            </div>
            {["tool", "palette"].includes(pop) && (
              <div
                className="glass options"
                style={
                  db.pos || db.vertical
                    ? {
                        position: "fixed",
                        top: Math.max(80, win[1] / 2 - 160),
                        left: win[0] / 2 - 142,
                        bottom: "auto",
                        transform: "none",
                      }
                    : {}
                }
              >
                {pop === "tool" ? (
                  toolsOptions
                ) : (
                  <>
                    <strong>Палитра</strong>
                    <div className="swatches">
                      {[
                        ...colors,
                        "#ffac39",
                        "#bcafff",
                        "#f7b5ce",
                        "#92dfc6",
                        "#a7ceff",
                        "#ffdc87",
                        "#ffffff",
                      ].map((c) => (
                        <button
                          key={c}
                          style={{ background: c }}
                          onClick={() => pick(c)}
                        >
                          {color === c && <Check />}
                        </button>
                      ))}
                    </div>
                    <label>
                      Свой цвет
                      <input
                        type="color"
                        value={color}
                        onChange={(e) => pick(e.target.value)}
                      />
                      <code>{color}</code>
                    </label>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="zoom glass">
            <button title="Уменьшить масштаб" onClick={() => zoom(1 / 1.2)}>
              <Minus />
            </button>
            <button title="Масштаб 100%" onClick={() => zoom(1 / b.cam.z)}>
              {Math.round(b.cam.z * 100)}%
            </button>
            <button title="Увеличить масштаб" onClick={() => zoom(1.2)}>
              <Plus />
            </button>
            <i />
            <button title="В начало" onClick={() => update({ cam: start })}>
              <Maximize />
            </button>
          </div>
          <button
            className="glass paperopt"
            title="Фон холста"
            onClick={() => open("Фон холста")}
          >
            <SlidersHorizontal />
          </button>
        </div>
      </main>
      <input
        ref={file}
        hidden
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,application/pdf"
        onChange={(e) => {
          upload(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        ref={nativeFile}
        accept=".json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const trace = await replay(f, db.gamma ?? 1),
              n = {
                ...board("Проба пера · " + dateName(), b.project),
                ...trace,
              };
            clear();
            patch({ boards: [n, ...db.boards], current: n.id });
          } catch (error) {
            alert("Не удалось прочитать ink.json: " + error);
          }
        }}
      />
      <input
        ref={restore}
        hidden
        type="file"
        accept=".json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            let data: DB = JSON.parse(await f.text());
            if (
              !data.boards.find((o) => o.id === data.current) ||
              !data.projects.some((p) => p.id === "0") ||
              !data.boards.every(
                (o) =>
                  Array.isArray(o.items) &&
                  o.cam &&
                  data.projects.some((p) => p.id === o.project),
              ) ||
              !data.sizes
            )
              throw Error();
            if (confirm("Заменить все текущие данные копией?")) {
              await set(key + ".previous", db);
              D(data);
              clear();
            }
          } catch {
            alert("Не удалось восстановить копию");
          }
          e.target.value = "";
        }}
      />
      {busy && (
        <div className="shade">
          <div className="glass dialog">Обработка файла…</div>
        </div>
      )}
      {modal && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) M("");
          }}
        >
          <div className="dialog glass">
            <div className="dtitle">
              {modal}
              <button title="Закрыть" onClick={() => M("")}>
                <X />
              </button>
            </div>
            {isList && (
              <>
                {modal === "Быстрые заметки" && (
                  <button className="primary" onClick={() => create("0")}>
                    <Plus />
                    Быстрая заметка
                  </button>
                )}
                <input
                  autoFocus
                  placeholder="Найти холст…"
                  value={val}
                  onChange={(e) => V(e.target.value)}
                />
                {db.boards
                  .filter(
                    (o) =>
                      (modal !== "Быстрые заметки" || o.project === "0") &&
                      (modal !== "Избранное" || o.star) &&
                      o.name.toLowerCase().includes(val.toLowerCase()),
                  )
                  .sort((a, b) =>
                    modal === "Недавние" ? b.updated - a.updated : 0,
                  )
                  .map((o) => (
                    <div className="line" key={o.id}>
                      <button className="expand" onClick={() => go(o.id)}>
                        <FileText />
                        <span>{o.name}</span>
                      </button>
                      <button onClick={() => open("Холст", o.name, o.id)}>
                        <Ellipsis />
                      </button>
                    </div>
                  ))}
                <div className="empty">Холстов не найдено</div>
              </>
            )}
            {modal === "Проект" && (
              <>
                <strong>{val}</strong>
                <button onClick={() => create(target.current)}>
                  <FilePlus2 />
                  Новый холст
                </button>
                <button
                  onClick={() => open("Название проекта", val, target.current)}
                >
                  <Pencil />
                  Переименовать
                </button>
                <button
                  className="danger"
                  onClick={() => open("Удалить проект?", val, target.current)}
                >
                  <Trash2 />
                  Удалить проект
                </button>
              </>
            )}
            {modal === "Холст" && (
              <>
                <strong>{val}</strong>
                <button
                  onClick={() => open("Название холста", val, target.current)}
                >
                  <Pencil />
                  Переименовать
                </button>
                <button onClick={() => open("Переместить", "", target.current)}>
                  <MoveRight />
                  Переместить
                </button>
                <button
                  className="danger"
                  onClick={() => open("Удалить холст?", val, target.current)}
                >
                  <Trash2 />
                  Удалить холст
                </button>
              </>
            )}
            {modal === "Переместить" &&
              db.projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => moveBoard(target.current, p.id)}
                >
                  <Folder style={{ color: p.color }} />
                  {p.name}
                </button>
              ))}
            {modal.startsWith("Удалить") && (
              <>
                <p>
                  «{val}»{" "}
                  {modal.includes("проект") ? "и все холсты проекта " : ""}будут
                  удалены без возможности отмены.
                </p>
                <button className="primary" onClick={destroy}>
                  Удалить
                </button>
              </>
            )}
            {isName && (
              <input
                autoFocus
                maxLength={90}
                placeholder="Название"
                value={val}
                onFocus={(e) => e.target.select()}
                onChange={(e) => V(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submit();
                }}
              />
            )}
            {isText && (
              <>
                <div className="row">
                  <select value={font} onChange={(e) => Font(e.target.value)}>
                    <option value="Inter Variable">Inter</option>
                    <option value="Caveat Variable">Caveat</option>
                    <option>Georgia</option>
                  </select>
                  <input
                    type="number"
                    min={8}
                    max={160}
                    value={fs}
                    onChange={(e) => Fs(+e.target.value)}
                  />
                  <button
                    className={bold ? "active" : ""}
                    onClick={() => B(!bold)}
                  >
                    <b>B</b>
                  </button>
                  <button
                    className={italic ? "active" : ""}
                    onClick={() => It(!italic)}
                  >
                    <em>I</em>
                  </button>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => pick(e.target.value)}
                  />
                </div>
                <textarea
                  autoFocus
                  value={val}
                  onChange={(e) => V(e.target.value)}
                  style={{
                    fontFamily: font,
                    fontWeight: bold ? 700 : 400,
                    fontStyle: italic ? "italic" : "normal",
                  }}
                  onKeyDown={(e) => {
                    if (e.ctrlKey && e.key === "Enter") submit();
                  }}
                />
              </>
            )}
            {(isName || isText) && (
              <button
                className="primary"
                disabled={!val.trim()}
                onClick={submit}
              >
                {isText ? "Готово · Ctrl + Enter" : "Сохранить"}
              </button>
            )}
            {modal === "Экспорт" && (
              <>
                <div className="row">
                  {["PNG", "JPEG", "SVG"].map((s) => (
                    <button
                      key={s}
                      className={s === format ? "active" : ""}
                      onClick={() => F(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <label>
                  Область
                  <select
                    value={scope}
                    onChange={(e) => {
                      Scope(e.target.value);
                      if (e.target.value === "Область") {
                        T("area");
                        M("");
                        I([]);
                      }
                    }}
                  >
                    <option>Весь холст</option>
                    <option>Видимая часть</option>
                    <option>Область</option>
                  </select>
                </label>
                <button
                  className="primary"
                  onClick={async () => {
                    Busy(true);
                    M("");
                    try {
                      await exportBoard(
                        scene.current!,
                        b.name,
                        format,
                        scope === "Видимая часть"
                          ? [
                              b.cam.x - w / 2 / z,
                              b.cam.y - h / 2 / z,
                              w / z,
                              h / z,
                            ]
                          : scope === "Область"
                            ? rect
                            : undefined,
                      );
                    } catch (e) {
                      alert("Ошибка экспорта: " + e);
                    } finally {
                      Busy(false);
                      Scope("Весь холст");
                    }
                  }}
                >
                  <Download />
                  Скачать {format}
                </button>
              </>
            )}
            {modal === "Фон холста" && (
              <>
                <div className="row">
                  {[
                    ["По теме", ""],
                    ["Белый", "#ffffff"],
                    ["Графит", "#22242b"],
                  ].map(([label, paper]) => (
                    <button
                      key={label}
                      className={(b.paper || "") === paper ? "active" : ""}
                      onClick={() => update({ paper })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label>
                  Свой цвет
                  <input
                    type="color"
                    value={b.paper || "#ffffff"}
                    onChange={(e) => update({ paper: e.target.value })}
                  />
                </label>
                <label>
                  Точечная сетка
                  <input
                    type="checkbox"
                    checked={b.grid}
                    onChange={() => update({ grid: !b.grid })}
                  />
                </label>
                <label>
                  Расстояние
                  <Range
                    value={b.spacing}
                    min={12}
                    max={60}
                    onChange={(e) => update({ spacing: +e.target.value })}
                  />
                </label>
                <label>
                  Размер
                  <Range
                    min=".4"
                    max="3"
                    step=".1"
                    value={b.dot}
                    onChange={(e) => update({ dot: +e.target.value })}
                  />
                </label>
                <label>
                  Цвет точек
                  <input
                    type="color"
                    value={b.dc}
                    onChange={(e) => update({ dc: e.target.value })}
                  />
                </label>
              </>
            )}
            {modal === "Проба пера" && (
              <>
                <p>
                  Windows x64 · В этой версии доступен исходный код пробы пера,
                  без готового EXE. Для сборки в Windows откройте папку native
                  и выполните <code>cargo build --locked --release</code>.
                </p>
                <label>
                  Чувствительность · γ {(db.gamma ?? 1).toFixed(2)}
                  <Range
                    aria-label="Кривая давления"

                    min="0.5"
                    max="2"
                    step="0.05"
                    value={db.gamma ?? 1}
                    onChange={(e) => patch({ gamma: +e.target.value })}
                  />
                </label>
                <p>
                  Меньше 1 — мягче, больше 1 — сильнее нажим. Для новых штрихов
                  пером и импорта записей.
                </p>
                <div
                  style={{
                    border: "1px dashed var(--purple)",
                    padding: "20px 8px",
                    borderRadius: 14,
                    touchAction: "none",
                    textAlign: "center",
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons)
                      Diagnose(
                        e.pointerType === "pen"
                          ? `Перо · ${Math.round(e.pressure * 100)}% → ${Math.round(100 * e.pressure ** (db.gamma ?? 1))}% · кнопки ${e.buttons}`
                          : "Ожидалось перо, получено: " + e.pointerType,
                      );
                  }}
                >
                  {diagnosis}
                </div>
                <button
                  onClick={() =>
                    save(
                      new Blob([JSON.stringify({ gamma: db.gamma ?? 1 })], {
                        type: "application/json",
                      }),
                      "pen-profile.json",
                    )
                  }
                >
                  <Download />
                  Скачать pen-profile.json
                </button>
                <p>
                  Для Windows положите профиль рядом с EXE перед запуском.
                  Настройки драйвера не меняются.
                </p>
                <p>
                  Включите Windows Ink в драйвере Huion. Нарисуйте несколько
                  штрихов. F2 — давление и история, F3 — толщина, F9 — в трей,
                  Ctrl+Alt+N — показать окно.
                </p>
                <p>
                  Закройте приложение и выберите data/ink.json. Запись откроется
                  на новом холсте в текущем проекте.
                </p>
                <button onClick={() => nativeFile.current?.click()}>
                  <Upload />
                  Открыть ink.json
                </button>
                <a href="./Luma-Source.zip" download>
                  <Download />
                  Исходники и отчёты
                </a>
              </>
            )}
            {modal === "Настройки" && (
              <>
                <div className="row">
                  {(
                    [
                      ["Светлая", Sun],
                      ["Тёмная", Moon],
                      ["Системная", Monitor],
                    ] as const
                  ).map(([s, Icon]) => (
                    <button
                      key={s}
                      className={db.theme === s ? "active" : ""}
                      onClick={() => patch({ theme: s })}
                    >
                      <Icon />
                      {s}
                    </button>
                  ))}
                </div>
                {(
                  [
                    ["quick", "Быстрый текст"],
                    ["hold", "Фигуры при удержании пера"],
                    ["diagnostics", "Диагностика Draw & Hold"],
                    ["vertical", "Вертикальная панель"],
                    ["sliders", "Навигация X / Y"],
                    ["glass", "Стеклянные панели"],
                    ["reduced", "Уменьшить движение"],
                  ] as const
                ).map(([k, s]) => (
                  <label key={k}>
                    {s}
                    <input
                      type="checkbox"
                      checked={db[k] ?? k !== "diagnostics"}
                      onChange={() =>
                        patch({
                          [k]: !db[k],
                          ...(k === "vertical" ? { pos: null } : {}),
                        })
                      }
                    />
                  </label>
                ))}
                {db.hold && (
                  <label>
                    Задержка · {db.delay} мс
                    <Range
                      min="300"
                      max="1200"
                      value={db.delay}
                      onChange={(e) => patch({ delay: +e.target.value })}
                    />
                  </label>
                )}
                <button onClick={() => patch({ pos: null, vertical: false })}>
                  <Scan />
                  Сбросить положение панели
                </button>
                <button onClick={() => open("Фон холста")}>
                  <Paintbrush />
                  Фон холста
                </button>
                <button onClick={() => open("Горячие клавиши")}>
                  <Keyboard />
                  Горячие клавиши
                </button>
                <button onClick={() => open("Локальные данные")}>
                  <HardDrive />
                  Локальные данные и копии
                </button>
                <button onClick={() => open("Проба пера")}>
                  <PenLine />
                  Проба пера · Windows x64
                </button>
                <button onClick={() => open("Материалы проекта")}>
                  <Download />
                  Исходники и документация
                </button>
              </>
            )}
            {modal === "Материалы проекта" && (
              <>
                <p>Веб-редактор и нативная проба пера на Rust. В основе — ревизия 8403698. Личные заметки в архив не входят.</p>
                <a href="./Luma-Source.zip" download><Download />Исходники и отчёт · ZIP</a>
                <a href="./Luma.bundle" download><Download />История Git · bundle</a>
                <a href="./screenshots/light.png" download><ImagePlus />Светлый холст · PNG</a>
                <a href="./screenshots/dark.png" download><ImagePlus />Тёмный холст · PNG</a>
                <button onClick={() => open("Настройки")}><Settings />Вернуться в настройки</button>
              </>
            )}
            {modal === "Локальные данные" && (
              <>
                <p>
                  Веб-прототип · IndexedDB в этом профиле браузера. Очистка
                  данных сайта удалит заметки. Сохраните отдельную копию.
                </p>
                <button
                  onClick={() =>
                    save(
                      new Blob([JSON.stringify(db)], {
                        type: "application/json",
                      }),
                      "Luma-" + dateName() + ".json",
                    )
                  }
                >
                  <Download />
                  Скачать копию всех проектов
                </button>
                <button onClick={() => restore.current?.click()}>
                  <Upload />
                  Восстановить копию
                </button>
              </>
            )}
            {modal === "Горячие клавиши" && (
              <>
                {[
                  ["Перемещение", "Пробел + перетаскивание"],
                  ["Масштаб", "Ctrl + колесо"],
                  ["Отмена / повтор", "Ctrl + Z / Y"],
                  ["Выделить всё", "Ctrl + A"],
                  ["Копировать / вставить", "Ctrl + C / V"],
                  ["Поиск", "Ctrl + K"],
                  ["Экспорт", "Ctrl + E"],
                  ["Быстрая заметка", "Ctrl + Alt + N"],
                  ["Закрыть", "Esc"],
                ].map(([a, s]) => (
                  <label key={a}>
                    {a}
                    <kbd>{s}</kbd>
                  </label>
                ))}
                <p>
                  Сочетания действуют только в окне редактора и могут
                  перехватываться браузером.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
