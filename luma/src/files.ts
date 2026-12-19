import { item, type Item } from "./scene";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?raw";
GlobalWorkerOptions.workerSrc = URL.createObjectURL(
  new Blob([worker], { type: "text/javascript" }),
);
const cache = new Map<string, { src: string; total: number; ratio: number }>();
export async function renderPage(pdf: string, page: number, id: string) {
  const key = id + ":" + page;
  const cached = cache.get(key);
  if (cached) return cached;
  const doc = await getDocument({
    data: await (await fetch(pdf)).arrayBuffer(),
    isEvalSupported: false,
  }).promise;
  try {
    const p = await doc.getPage(page),
      v = p.getViewport({ scale: 1 }),
      viewport = p.getViewport({ scale: 1600 / Math.max(v.width, v.height) });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await p.render({ canvasContext: canvas.getContext("2d")!, viewport })
      .promise;
    const data = {
      src: canvas.toDataURL(),
      total: doc.numPages,
      ratio: v.height / v.width,
    };
    cache.set(key, data);
    if (cache.size > 6) cache.delete(cache.keys().next().value!);
    return data;
  } finally {
    await doc.destroy();
  }
}
export async function load(f: File, x: number, y: number) {
  const src = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(f);
  });
  let o: Item;
  if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
    o = item("pdf", 0, 0, 430, 0, { pdf: src, page: 1, notes: {} });
    const d = await renderPage(src, 1, o.id);
    o = { ...o, h: o.w * d.ratio, total: d.total, src: d.src };
  } else {
    if (!/^image\/(png|jpeg|webp)$/.test(f.type))
      throw Error("Формат не поддерживается");
    const img = new Image();
    img.src = src;
    await img.decode();
    let z = Math.min(1, 500 / Math.max(img.width, img.height));
    o = item("image", 0, 0, img.width * z, img.height * z, { src });
  }
  return { ...o, x: x - o.w / 2, y: y - o.h / 2 };
}
export function save(data: Blob, name: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(data);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function exportBoard(
  scene: SVGGElement,
  name: string,
  format: string,
  box?: number[],
) {
  await document.fonts.ready;
  const b = scene.getBBox(),
    pad = Math.max(
      25,
      ...Array.from(
        scene.querySelectorAll("[stroke-width]"),
        (n) => Number(n.getAttribute("stroke-width")) / 2 + 5,
      ),
    ),
    rect = box || [b.x - pad, b.y - pad, b.width + pad * 2, b.height + pad * 2],
    w = rect[2],
    h = rect[3];
  const fonts = Array.from(document.styleSheets)
    .flatMap((s) => Array.from(s.cssRules))
    .filter((r) => r instanceof CSSFontFaceRule)
    .map((r) => r.cssText)
    .join("");
  const bg = getComputedStyle(scene.ownerSVGElement!).backgroundColor;
  const clone = scene.cloneNode(true) as SVGGElement;
  const original = scene.querySelectorAll("[fill],[stroke]");
  clone.querySelectorAll("[fill],[stroke]").forEach((el, i) => {
    for (const key of ["fill", "stroke"] as const)
      if (el.getAttribute(key) === "#252637")
        el.setAttribute(key, getComputedStyle(original[i])[key]);
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${rect.join(" ")}"><style>${fonts}</style><rect x="${rect[0]}" y="${rect[1]}" width="${w}" height="${h}" fill="${bg}"/>${new XMLSerializer().serializeToString(clone)}</svg>`;
  let blob = new Blob([svg], { type: "image/svg+xml" });
  if (format !== "SVG") {
    let img = new Image();
    img.src = URL.createObjectURL(blob);
    try {
      await img.decode();
      const canvas = document.createElement("canvas"),
        z = Math.min(2, 6000 / Math.max(w, h));
      canvas.width = w * z;
      canvas.height = h * z;
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject()),
          `image/${format.toLowerCase()}`,
          0.94,
        ),
      );
    } finally {
      URL.revokeObjectURL(img.src);
    }
  }
  save(blob, `${name}.${format.toLowerCase()}`);
}
