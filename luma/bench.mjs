import { readFileSync } from "node:fs";
const c = new WebAssembly.Instance(
  new WebAssembly.Module(readFileSync("src/ink.wasm")),
).exports;
for (const n of [500, 2000, 5000]) {
  const off = c.prepare(n),
    a = new Float64Array(c.memory.buffer, off, n * 3);
  for (let i = 0; i < a.length; i++) a[i] = Math.sin(i) * 70;
  const ts = [];
  for (let j = 0; j < 101; j++) {
    const t = performance.now();
    c.render(80);
    ts.push(performance.now() - t);
  }
  ts.sort((a, b) => a - b);
  console.log({ samples: n, p50: ts[50], p95: ts[95], bytes: c.length() });
}
