import binary from "./ink.wasm?url&inline";
import type { Pt } from "./scene";
type Engine = {
  memory: WebAssembly.Memory;
  prepare: (n: number) => number;
  render: (w: number) => number;
  length: () => number;
};
const bytes = Uint8Array.from(atob(binary.split(",")[1]), (x) =>
  x.charCodeAt(0),
);
const core = new WebAssembly.Instance(new WebAssembly.Module(bytes))
  .exports as unknown as Engine;
const decoder = new TextDecoder();
export function sweep(
  points: Pt[],
  width: number,
  pressure: boolean,
  gamma = 1,
) {
  const offset = core.prepare(points.length),
    input = new Float64Array(core.memory.buffer, offset, 3 * points.length);
  for (let i = 0; i < points.length; i++) {
    const [x, y, p] = points[i];
    input[i * 3] = x;
    input[i * 3 + 1] = y;
    input[i * 3 + 2] = pressure ? (p ?? 0.5) ** gamma : 0.5;
  }
  const start = core.render(width);
  return decoder.decode(
    new Uint8Array(core.memory.buffer, start, core.length()),
  );
}
