/** The pictures and measurements behind the machine vision bench. Always the same for one level and task, so it can be checked. */
export const VW = 320, VH = 180;
export type Spot = { n: number; x0: number; y0: number; x1: number; y1: number };
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Eight parts on a belt: four washers, two bars, two plates. `dust` adds small bright spots. */
export function picture(level: "college" | "professional", dust: boolean): Uint8Array {
  const r = rng(level === "college" ? (dust ? 12 : 11) : dust ? 22 : 21), g = new Uint8Array(VW * VH), pro = level === "professional";
  const parts = [[42, 44, 0], [112, 48, 1], [196, 40, 0], [274, 52, 2], [48, 130, 2], [124, 128, 0], [206, 134, 1], [276, 126, 0]].map(([x, y, k], i) => ({ x, y, k, a: (i * 37 * Math.PI) / 180, v: 150 + r() * 30 }));
  const bits = dust ? Array.from({ length: 34 }, () => ({ x: 8 + r() * 304, y: 8 + r() * 164, s: 1 + r() * (pro ? 2.7 : 2.2) })).filter((b) => parts.every((p) => Math.hypot(p.x - b.x, p.y - b.y) > 36)) : [];
  for (let y = 0; y < VH; y++)
    for (let x = 0; x < VW; x++) {
      const light = pro ? 0.8 + 0.34 * (x / VW) : 0.96 + 0.06 * (x / VW);
      let v = 62 + (pro ? 14 * Math.sin(y / 9) * 0.5 : 0);
      for (const p of parts) {
        const dx = x - p.x, dy = y - p.y, u = dx * Math.cos(p.a) + dy * Math.sin(p.a), w = -dx * Math.sin(p.a) + dy * Math.cos(p.a), d = Math.hypot(dx, dy);
        if (p.k === 0 ? d < 21 && d > 8 : p.k === 1 ? Math.abs(u) < 27 && Math.abs(w) < 8 : Math.abs(u) < 18 && Math.abs(w) < 14 && Math.hypot(u, w) > 5) v = p.v;
      }
      for (const b of bits) if (Math.hypot(x - b.x, y - b.y) < b.s) v = 172;
      g[y * VW + x] = Math.max(0, Math.min(255, v * light + (r() + r() + r() - 1.5) * (pro ? 23 : 24)));
    }
  return g;
}
/** Bright pixels that touch each other form one spot. Spots smaller than `least` are left out. */
export function spots(g: Uint8Array, limit: number, least: number): { on: Uint8Array; list: Spot[]; small: number } {
  const on = new Uint8Array(VW * VH), list: Spot[] = [], stack: number[] = [];
  let small = 0;
  for (let i = 0; i < g.length; i++) on[i] = g[i] > limit ? 1 : 0;
  for (let i = 0; i < on.length; i++) {
    if (on[i] !== 1) continue;
    const s: Spot = { n: 0, x0: VW, y0: VH, x1: 0, y1: 0 };
    on[i] = 2;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop()!, x = p % VW, y = (p - x) / VW;
      s.n++;
      if (x < s.x0) s.x0 = x;
      if (x > s.x1) s.x1 = x;
      if (y < s.y0) s.y0 = y;
      if (y > s.y1) s.y1 = y;
      for (const [q, ok] of [[p - 1, x > 0], [p + 1, x < VW - 1], [p - VW, y > 0], [p + VW, y < VH - 1]] as [number, boolean][]) {
        if (!ok || on[q] !== 1) continue;
        on[q] = 2;
        stack.push(q);
      }
    }
    if (s.n >= least) list.push(s);
    else small++;
  }
  return { on, list, small };
}
export const SEED = { college: 108, professional: 75 };
export type Piece = { real: number; seen: number; good: boolean };
/** Forty shafts of 20.00 mm, tolerance ±0.10 mm. The camera sees each one with a small scatter. */
export function pieces(level: "college" | "professional"): Piece[] {
  const r = rng(level === "college" ? SEED.college : SEED.professional), n = (s: number) => (r() + r() + r() + r() - 2) * s;
  return Array.from({ length: 40 }, (_, i) => {
    const real = i % 7 === 3 ? 20 + (i % 2 ? 1 : -1) * (0.107 + r() * 0.05) : 20 + Math.max(-0.094, Math.min(0.094, n(0.095)));
    return { real, seen: Math.round((real + n(0.028)) * 1000) / 1000, good: Math.abs(real - 20) <= 0.1 };
  });
}
