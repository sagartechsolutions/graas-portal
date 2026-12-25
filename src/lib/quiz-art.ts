/* Pictures for quiz questions (25 Dec 2026). A question keeps a short description of its picture (`art`), never an image file;
   this file turns it into a drawing. With `solved` the same picture also shows the way to the answer, so it is used only
   after the member has finished. Every text is escaped here, because staff can edit questions. */
import { C, ICONS, INK, gearPath } from "./quiz-icons.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Art = { k: string; [x: string]: any };
const W = 440;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m]!);
const n = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const f1 = (v: number) => Number(v.toFixed(1));
const T = (x: number, y: number, s: unknown, o: { z?: number; f?: string; a?: string; w?: number; m?: boolean } = {}) =>
  `<text x="${f1(x)}" y="${f1(y)}" font-size="${o.z ?? 18}" font-weight="${o.w ?? 600}" text-anchor="${o.a ?? "middle"}" fill="${o.f ?? INK}"${o.m ? ` font-family="'IBM Plex Mono',ui-monospace,monospace"` : ""} stroke="none" xml:space="preserve">${esc(s)}</text>`;
const R = (x: number, y: number, w: number, h: number, f = "#fff", q = 8, st = INK, sw = 2.5) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="${q}" fill="${f}" stroke="${st}" stroke-width="${sw}"/>`;
const K = (x: number, y: number, q: number, f = "#fff", st = INK, sw = 2.5) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(q)}" fill="${f}" stroke="${st}" stroke-width="${sw}"/>`;
const P = (d: string, st = INK, sw = 2.5, f = "none", x = "") => `<path d="${d}" fill="${f}" stroke="${st}" stroke-width="${sw}" ${x}/>`;
const arrow = (x1: number, y1: number, x2: number, y2: number, st = INK, sw = 2.5) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 6 + sw * 1.6, q = (s: number) => `${f1(x2 - h * Math.cos(a + s))} ${f1(y2 - h * Math.sin(a + s))}`;
  return P(`M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}M${q(0.5)}L${f1(x2)} ${f1(y2)}L${q(-0.5)}`, st, sw);
};
const icon = (name: string, x: number, y: number, s: number, rot = 0) =>
  `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s) / 100})${rot ? ` rotate(${rot} 50 50)` : ""}" stroke="${INK}" stroke-width="3" fill="none">${ICONS[name] ?? ICONS.box}</g>`;
const wrap = (h: number, body: string, bg: string) => ({ h, body, bg });
/** Splits a text into lines of at most `max` letters. */
const lines = (s: string, max: number) => {
  const out: string[] = [];
  for (const w of String(s).split(" ")) {
    const last = out[out.length - 1];
    if (last != null && (last + " " + w).length <= max) out[out.length - 1] = last + " " + w;
    else out.push(w);
  }
  return out;
};
const para = (x: number, y: number, s: string, max: number, o: Parameters<typeof T>[3] = {}) => {
  const l = lines(s, max), g = (o.z ?? 18) * 1.15;
  return l.map((v, i) => T(x, y + (i - (l.length - 1) / 2) * g + (o.z ?? 18) * 0.35, v, o)).join("");
};
const TONES = ["#eaf3ff", "#e9f8ee", "#fff6dc", "#fff0e6", "#f2edff", "#ffeef4"];
const tone = (s: string) => TONES[[...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];
const COL: Record<string, string> = { red: C.red, blue: C.blue, green: C.go, yellow: C.sun, orange: C.orange, purple: C.purple, white: "#ffffff", black: INK, grey: C.grey, pink: C.pink };
const polar = (x: number, y: number, r: number, deg: number) => [x + r * Math.cos((deg * Math.PI) / 180), y - r * Math.sin((deg * Math.PI) / 180)];

/* The robot's walk on a grid. U D L R go one square on the map; F goes forward, B back, < and > turn left and right. */
const DIRS: Record<string, [number, number]> = { U: [0, -1], R: [1, 0], D: [0, 1], L: [-1, 0] };
export function walk(at: [number, number], dir: string, moves: string): { path: [number, number][]; dir: string } {
  const ring = "URDL", path: [number, number][] = [[at[0], at[1]]];
  let d = dir || "U", [x, y] = at;
  for (const m of moves) {
    if (m === "<" || m === ">") { d = ring[(ring.indexOf(d) + (m === ">" ? 1 : 3)) % 4]; continue; }
    const v = m === "F" ? DIRS[d] : m === "B" ? DIRS[d].map((q) => -q) : DIRS[m];
    if (!v) continue;
    x += v[0]; y += v[1];
    path.push([x, y]);
  }
  return { path, dir: d };
}
export type Gate = string | [string, ...Gate[]];
export function evalGate(g: Gate, on: Record<string, number>): number {
  if (typeof g === "string") return on[g] ? 1 : 0;
  const v = g.slice(1).map((x) => evalGate(x as Gate, on)), a = v.every(Boolean) ? 1 : 0, o = v.some(Boolean) ? 1 : 0, x = v.reduce((p, q) => p ^ q, 0);
  return { AND: a, OR: o, NOT: 1 - v[0], NAND: 1 - a, NOR: 1 - o, XOR: x, XNOR: 1 - x }[g[0]] ?? 0;
}

type Draw = (a: Art, solved: boolean) => { h: number; body: string; bg?: string };
const KIND: Record<string, Draw> = {
  /* One to six drawings side by side: "robot", "robot:A name" */
  scene: (a) => {
    const it: string[] = (a.i ?? ["robot"]).slice(0, 8), rows = it.length > 4 ? 2 : 1, per = Math.ceil(it.length / rows), lab = it.some((s) => s.includes(":"));
    const s = Math.min(per === 1 ? 150 : per === 2 ? 128 : per === 3 ? 108 : 88, rows === 2 ? 84 : 200), rh = s + (lab ? 46 : 26), h = rows * rh + 24;
    const key = it.join(), v = key.length % 3, top = tone(key);
    let b = v === 0 ? [30, 96, 350, 410, 214].map((x, i) => K(x, 22 + ((i * 47) % (h - 50)), 5 + (i % 3) * 4, "#fff", "none", 0)).join("")
      : v === 1 ? `<path d="M0 ${h - 30}Q110 ${h - 62} 220 ${h - 34}T440 ${h - 42}V${h}H0Z" fill="#fff" opacity=".65"/>`
        : P(`M0 26H70L86 42H150M440 30H372L356 46H300M0 ${h - 20}H50L64 ${h - 34}M440 ${h - 20}H390L376 ${h - 34}`, "#fff", 4) + K(150, 42, 5, "#fff", "none", 0) + K(300, 46, 5, "#fff", "none", 0);
    it.forEach((q, i) => {
      const [name, ...rest] = q.split(":"), r = Math.floor(i / per), inRow = Math.min(per, it.length - r * per), cw = W / inRow, x = cw * (i % per) + cw / 2, y = 14 + r * rh;
      b += icon(name, x - s / 2, y, s);
      if (rest.length) b += para(x, y + s + 18, rest.join(":"), Math.floor(cw / 9.6), { z: 17 });
    });
    return { h, body: b, bg: top };
  },
  /* A map with squares, pictures on it and the robot's program */
  grid: (a, solved) => {
    const w = n(a.w, 5), hh = n(a.h, 5), s = Math.min(44, 220 / hh), gx = 18, gy = 18, prog = String(a.prog ?? ""), h = Math.max(hh * s + 36, 190);
    const mid = (x: number, y: number) => [gx + x * s + s / 2, gy + y * s + s / 2];
    let b = R(gx, gy, w * s, hh * s, "#fff", 6);
    for (let i = 1; i < w; i++) b += P(`M${gx + i * s} ${gy}V${gy + hh * s}`, "#c9ced6", 1.5);
    for (let i = 1; i < hh; i++) b += P(`M${gx} ${gy + i * s}H${gx + w * s}`, "#c9ced6", 1.5);
    for (const [x, y] of a.walls ?? []) b += `<rect x="${gx + x * s + 2}" y="${gy + y * s + 2}" width="${s - 4}" height="${s - 4}" rx="4" fill="${C.dark}"/>`;
    for (const [k, v] of Object.entries<[number, number]>(a.goals ?? {})) b += icon(k, gx + v[0] * s + s * 0.12, gy + v[1] * s + s * 0.12, s * 0.76);
    const go = walk(a.at, a.dir, a.moves ?? "");
    if (solved && a.moves) {
      b += P(go.path.map(([x, y], i) => `${i ? "L" : "M"}${mid(x, y).map(f1).join(" ")}`).join(""), C.go, 5, "none", `stroke-linejoin="round" opacity=".85" stroke-dasharray="9 7"`);
      const [x, y] = mid(...go.path[go.path.length - 1]);
      b += K(x, y, s * 0.46, "none", C.go, 4);
    }
    const [rx, ry] = mid(a.at[0], a.at[1]);
    b += icon("robot", rx - s * 0.42, ry - s * 0.44, s * 0.84);
    if (a.dir) { const v = DIRS[a.dir], L = s * 0.82; b += K(rx + v[0] * s * 0.5, ry + v[1] * s * 0.5, 7, C.sun, INK, 1.5) + arrow(rx + v[0] * s * 0.38, ry + v[1] * s * 0.38, rx + v[0] * L, ry + v[1] * L, C.red, 4); }
    const x0 = gx + w * s + 20, room = W - x0 - 12;
    b += T(x0, gy + 14, a.title ?? "Program", { a: "start", z: 17 });
    if (/^[UDLR ]+$/.test(prog)) {
      const list = prog.replace(/ /g, "").split(""), per = Math.max(1, Math.floor(room / 36));
      list.forEach((m, i) => { const x = x0 + (i % per) * 36, y = gy + 26 + Math.floor(i / per) * 36, v = DIRS[m]; b += R(x, y, 31, 31, C.sky, 6, INK, 2) + arrow(x + 15.5 - v[0] * 8, y + 15.5 - v[1] * 8, x + 15.5 + v[0] * 9, y + 15.5 + v[1] * 9, INK, 3); });
    } else prog.split("\n").forEach((l, i) => { b += T(x0, gy + 40 + i * 23, l, { a: "start", z: Math.min(17, (room / Math.max(8, l.length)) * 1.6), m: true, w: 500 }); });
    return { h, body: b, bg: "#eaf3ff" };
  },
  /* A row of meshing gears: number of teeth of each. `turn` is the direction of the first one */
  gears: (a, solved) => {
    const t: number[] = a.t, sum = t.reduce((p, q) => p + q, 0), u = Math.min(4.2, 196 / sum, 88 / Math.max(...t)), rad = t.map((q) => Math.max(15, q * u)), all = rad.reduce((p, q) => p + 2 * q, 0) - (t.length - 1) * 5, big = Math.max(...rad), h = big * 2 + 84, cy = big + 40;
    let x = (W - all) / 2, b = "";
    const fill = [C.sun, C.sky, C.soft, C.pink, "#d9ccff"];
    t.forEach((q, i) => {
      const cx = x + rad[i], cw = (a.turn === "left") !== (i % 2 === 0);
      b += `<path d="${gearPath(cx, cy, rad[i], Math.max(6, Math.min(40, q)), Math.min(8, rad[i] * 0.25))}" fill="${fill[i % 5]}" stroke="${INK}" stroke-width="2.2"/>` + K(cx, cy, Math.max(4, rad[i] * 0.16)) + T(cx, cy + big + 20, (a.name ?? [])[i] ?? `Gear ${i + 1}`, { z: 17 });
      if (a.show !== false) b += T(cx, cy + big + 38, `${q} teeth`, { z: 16, w: 500, f: C.dark });
      if ((i === 0 && a.turn) || solved) {
        const r = rad[i] * 0.62, [sx, sy] = polar(cx, cy, r, 150), [ex, ey] = polar(cx, cy, r, 30), col = i === 0 ? C.red : "#067a2e";
        b += cw ? P(`M${f1(sx)} ${f1(sy)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(ex)} ${f1(ey)}`, col, 4) + arrow(ex - 3, ey - 5, ex + 2, ey + 4, col, 4) : P(`M${f1(ex)} ${f1(ey)}A${f1(r)} ${f1(r)} 0 0 0 ${f1(sx)} ${f1(sy)}`, col, 4) + arrow(sx + 3, sy - 5, sx - 2, sy + 4, col, 4);
      }
      x += 2 * rad[i] - 5;
    });
    return { h: h + 8, body: b, bg: "#fff6dc" };
  },
  /* Two wheels joined by a belt; `cross` for a crossed belt */
  belt: (a, solved) => {
    const [p, q] = a.d as number[], u = 66 / Math.max(p, q), r1 = Math.max(16, p * u), r2 = Math.max(16, q * u), x1 = 110, x2 = 330, y = 96, s = a.cross ? -1 : 1;
    let b = P(`M${x1} ${y - r1}L${x2} ${y - r2 * s}M${x1} ${y + r1}L${x2} ${y + r2 * s}`, C.brown, 6) + K(x1, y, r1, C.sun, INK, 3) + K(x2, y, r2, C.sky, INK, 3) + K(x1, y, 5) + K(x2, y, 5);
    b += T(x1, y + 90, (a.name ?? ["Wheel 1", "Wheel 2"])[0], {}) + T(x2, y + 90, (a.name ?? ["Wheel 1", "Wheel 2"])[1], {}) + T(x1, y + 110, a.l?.[0] ?? `${p} cm`, { z: 16, w: 500, f: C.dark }) + T(x2, y + 110, a.l?.[1] ?? `${q} cm`, { z: 16, w: 500, f: C.dark });
    if (a.turn) b += arrow(x1 - 14, y - r1 - 14, x1 + 18, y - r1 - 14, C.red, 4);
    if (solved && a.turn) b += a.cross ? arrow(x2 + 18, y - r2 - 14, x2 - 14, y - r2 - 14, "#067a2e", 4) : arrow(x2 - 14, y - r2 - 14, x2 + 18, y - r2 - 14, "#067a2e", 4);
    return { h: 222, body: b, bg: "#fff0e6" };
  },
  /* What comes next: "circle red", "n 12", "icon robot", "arrow R", "?" */
  seq: (a) => {
    const s: string[] = a.s, per = s.length > 7 ? Math.ceil(s.length / 2) : s.length, rows = Math.ceil(s.length / per), z = Math.min(62, (W - 24) / per - 8), h = rows * (z + 14) + 40;
    let b = "";
    s.forEach((q, i) => {
      const x = (W - per * (z + 8) + 8) / 2 + (i % per) * (z + 8), y = 26 + Math.floor(i / per) * (z + 14), cx = x + z / 2, cy = y + z / 2, [k, v = ""] = [q.split(" ")[0], q.split(" ").slice(1).join(" ")], c = COL[v] ?? C.sky, g = z * 0.32;
      b += R(x, y, z, z, q === "?" ? C.sun : "#fff", 10, INK, 2);
      if (q === "?") b += T(cx, cy + z * 0.2, "?", { z: z * 0.6, w: 700 });
      else if (k === "n") b += T(cx, cy + z * 0.13, v, { z: Math.min(z * 0.42, (z * 1.5) / Math.max(1, v.length)), w: 700 });
      else if (k === "icon") b += icon(v, x + z * 0.12, y + z * 0.12, z * 0.76);
      else if (k === "arrow") { const d = DIRS[v]; b += arrow(cx - d[0] * g, cy - d[1] * g, cx + d[0] * g, cy + d[1] * g, INK, 5); }
      else if (k === "circle") b += K(cx, cy, g, c);
      else if (k === "square") b += R(cx - g, cy - g, 2 * g, 2 * g, c, 3);
      else if (k === "triangle") b += P(`M${cx} ${cy - g}L${cx + g * 1.1} ${cy + g}H${cx - g * 1.1}Z`, INK, 2.5, c);
      else if (k === "diamond") b += P(`M${cx} ${cy - g * 1.2}L${cx + g} ${cy}L${cx} ${cy + g * 1.2}L${cx - g} ${cy}Z`, INK, 2.5, c);
      else if (k === "dots") { const m = n(v), pr = Math.ceil(Math.sqrt(m)); for (let j = 0; j < m; j++) b += K(cx + ((j % pr) - (pr - 1) / 2) * (z / (pr + 0.7)), cy + (Math.floor(j / pr) - (Math.ceil(m / pr) - 1) / 2) * (z / (pr + 0.7)), Math.min(7, z / (pr * 3.2)), C.go, INK, 1.5); }
    });
    return { h, body: b, bg: "#f2edff" };
  },
  /* Logic gates as a tree: ["AND","A",["NOT","B"]] */
  gate: (a, solved) => {
    const g: Gate = a.e, on: Record<string, number> = a.on ?? {}, depth = (q: Gate): number => (typeof q === "string" ? 0 : 1 + Math.max(...q.slice(1).map((v) => depth(v as Gate))));
    const leaves = (q: Gate): number => (typeof q === "string" ? 1 : q.slice(1).reduce((p: number, v) => p + leaves(v as Gate), 0)), D = depth(g), L = leaves(g), rh = Math.max(46, Math.min(66, 200 / L)), h = Math.max(L * rh + 40, 150), dx = (W - 150) / D;
    let row = 0, b = "", over = "";
    const col = (v: number) => (v ? C.go : C.dark), live = solved || a.live;
    const put = (q: Gate, d: number): [number, number, number] => {
      if (typeof q === "string") { const y = 20 + rh * (row++ + 0.5) + (h - 40 - L * rh) / 2, v = on[q]; over += K(34, y, 17, v == null ? C.sky : v ? C.go : "#fff") + T(34, y + 6, q, { z: 18, w: 700, f: v ? "#fff" : INK }); if (v != null) over += T(62, y - 8, v, { z: 16, m: true, w: 700 }); return [51, y, v ?? 0]; }
      const x = 60 + dx * d - 30, kids = q.slice(1).map((v) => put(v as Gate, d - 1)), y = kids.reduce((p, k) => p + k[1], 0) / kids.length, v = evalGate(q, on), nm = q[0];
      kids.forEach((k, i) => { const ty = kids.length === 1 ? y : y - 12 + (24 * i) / (kids.length - 1), mx = x - 14 - i * 5; b += P(`M${k[0]} ${f1(k[1])}H${f1(mx)}V${f1(ty)}H${f1(x + 4)}`, live && Object.keys(on).length ? col(k[2]) : INK, 3); });
      const inv = /^(NAND|NOR|XNOR|NOT)$/.test(nm), w = 62;
      over += nm === "NOT" ? P(`M${x} ${y - 20}L${x + 44} ${y}L${x} ${y + 20}Z`, INK, 2.5, C.sun) + T(x + 16, y + 5, "NOT", { z: 12, w: 700 })
        : /AND/.test(nm) ? P(`M${x} ${y - 23}h${w - 26}a23 23 0 0 1 0 46h${-(w - 26)}Z`, INK, 2.5, C.soft) + T(x + 27, y + 5, nm, { z: nm.length > 3 ? 14 : 16, w: 700 })
          : P(`M${x - 4} ${y - 23}h26q28 4 38 23q-10 19 -38 23h-26q14 -23 0 -46Z`, INK, 2.5, C.sky) + (/^X/.test(nm) ? P(`M${x - 12} ${y - 23}q14 23 0 46`) : "") + T(x + 27, y + 5, nm, { z: nm.length > 3 ? 13 : 16, w: 700 });
      const end = nm === "NOT" ? x + 44 : x + 60;
      if (inv) over += K(end + 5, y, 5);
      return [end + (inv ? 10 : 0), y, v];
    };
    const [ox, oy, v] = put(g, D);
    b += P(`M${f1(ox)} ${f1(oy)}H392`, live && Object.keys(on).length ? col(v) : INK, 3);
    over += solved && Object.keys(on).length ? icon(v ? "bulb" : "bulboff", 384, oy - 30, 50) : R(388, oy - 19, 38, 38, C.sun, 10) + T(407, oy + 7, a.out ?? "?", { z: 20, w: 700 });
    return { h, body: b + over, bg: "#f5f6f8" };
  },
  /* A row of lamps, on or off */
  bits: (a, solved) => {
    const s: string = a.b, z = Math.min(62, (W - 30) / s.length), x0 = (W - z * s.length) / 2;
    let b = "";
    [...s].forEach((q, i) => {
      const x = x0 + z * i + z / 2, w = 2 ** (s.length - 1 - i);
      b += K(x, 62, z * 0.36, q === "1" ? C.sun : "#fff", INK, 3) + (q === "1" ? P(`M${x} ${62 - z * 0.45}v-9M${x - z * 0.34} ${62 - z * 0.34}l-5 -6M${x + z * 0.34} ${62 - z * 0.34}l5 -6`, C.orange, 3) : "") + T(x, 116, a.icons ? "" : q === "?" ? "?" : q, { m: true, z: 22, w: 700 });
      if (a.w || solved) b += T(x, 142, w, { z: Math.min(18, z * 0.42), f: "#067a2e", w: 700 });
    });
    return { h: a.w || solved ? 160 : 136, body: b, bg: "#fff6dc" };
  },
  bars: (a) => {
    const l: string[] = a.l, v: number[] = a.v, mx = Math.max(...v), bw = (W - 60) / l.length, H = 150, y0 = a.t ? 44 : 26;
    let b = a.t ? T(W / 2, 26, a.t, { z: 18 }) : "";
    b += P(`M34 ${y0}V${y0 + H}H${W - 14}`);
    l.forEach((q, i) => { const h = Math.max(2, (v[i] / mx) * (H - 24)), x = 44 + bw * i; b += R(x, y0 + H - h, bw - 16, h, [C.go, C.blue, C.sun, C.orange, C.purple, C.red][i % 6], 4, INK, 2) + (a.hide ? "" : T(x + (bw - 16) / 2, y0 + H - h - 7, v[i] + (a.u ?? ""), { z: 17 })) + para(x + (bw - 16) / 2, y0 + H + 18, q, Math.floor(bw / 9), { z: 16, w: 500 }); });
    if (a.hide) for (let i = 1; i <= 4; i++) b += T(28, y0 + H - (i / 4) * (H - 24) + 6, (mx * i) / 4, { z: 14, a: "end", w: 500 }) + P(`M34 ${y0 + H - (i / 4) * (H - 24)}H${W - 14}`, "#c9ced6", 1);
    return { h: y0 + H + 46, body: b, bg: "#f5f6f8" };
  },
  /* Lines on a graph: p = [[x, y], ...] with 0 to 100 on both sides */
  plot: (a) => {
    const X = (x: number) => 48 + x * 3.7, Y = (y: number) => 178 - y * 1.5;
    let b = P(`M48 18V178H428`) + T(238, a.tx ? 213 : 204, a.x ?? "Time", { z: 17, w: 500 }) + `<g transform="rotate(-90 22 98)">${T(22, 104, a.y ?? "Speed", { z: 17, w: 500 })}</g>`;
    let marks = "";
    for (const g of a.g ?? []) marks += P(`M48 ${Y(g[0])}H428`, C.dark, 1.5, "none", `stroke-dasharray="6 6"`) + T(424, Y(g[0]) - 6, g[1], { z: 16, a: "end", w: 500 }).replace("<text", `<text paint-order="stroke"`).replace(`stroke="none"`, `stroke="#f5f6f8" stroke-width="6"`);
    (a.s as [number, number][][]).forEach((s, i) => { b += P(s.map((q, j) => `${j ? "L" : "M"}${f1(X(q[0]))} ${f1(Y(q[1]))}`).join(""), [C.go, C.blue, C.orange, C.purple][i % 4], 4, "none", `stroke-linejoin="round"`); });
    b += marks;
    for (const m of a.m ?? []) b += K(X(m[0]), Y(m[1]), 5, C.red) + T(X(m[0]) + (m[3] ?? 0), Y(m[1]) - 11, m[2], { z: 16 });
    for (const t of a.tx ?? []) b += T(X(t[0]), 193, t[1], { z: 14, w: 500 });
    return { h: a.tx ? 224 : 216, body: b, bg: "#f5f6f8" };
  },
  code: (a) => {
    const l = String(a.c).split("\n"), z = Math.min(20, (W - 56) / Math.max(18, ...l.map((q) => q.length)) / 0.602), h = l.length * z * 1.42 + 74;
    let b = R(14, 14, W - 28, h - 28, INK, 12, INK, 0) + K(34, 31, 4.5, C.red, "none", 0) + K(49, 31, 4.5, C.sun, "none", 0) + K(64, 31, 4.5, C.go, "none", 0) + (a.t ? T(W - 30, 36, a.t, { z: 14, a: "end", f: "#b7babf", w: 500 }) : "");
    l.forEach((q, i) => { b += T(28, 44 + z + i * z * 1.42, q, { a: "start", m: true, z: f1(z), w: 500, f: /^\s*(#|\/\/)/.test(q) ? "#8fd8a8" : "#ffffff" }); });
    return { h, body: b, bg: "#ffffff" };
  },
  /* Boxes with arrows: "Set speed", "?Is it dark" for a question; `fb` draws a line back with its own box */
  chain: (a) => {
    const s: string[] = a.b, per = s.length > 4 ? Math.ceil(s.length / 2) : s.length, rows = Math.ceil(s.length / per), cw = (W - 20) / per, bw = cw - 24, bh = 58, h = rows * 84 + (a.fb ? 78 : 26);
    let b = "";
    s.forEach((q, i) => {
      const r = Math.floor(i / per), k = r % 2 ? per - 1 - (i % per) : i % per, x = 10 + k * cw + 12, y = 26 + r * 84, last = i === s.length - 1;
      b += (q[0] === "?" ? P(`M${x} ${y + bh / 2}L${x + bw / 2} ${y - 8}L${x + bw} ${y + bh / 2}L${x + bw / 2} ${y + bh + 8}Z`, INK, 2.5, C.sun) : R(x, y, bw, bh, q === "??" ? C.sun : ["#ffffff", C.sky, C.soft, "#ffe3cf"][i % 4], 10)) + para(x + bw / 2, y + bh / 2, q.replace(/^\?(?=.)/, ""), Math.floor((q[0] === "?" ? bw * 0.72 : bw - 6) / 9), { z: q[0] === "?" && q.length > 9 ? 14.5 : 16 });
      if (last) return;
      const nr = Math.floor((i + 1) / per);
      b += nr !== r ? arrow(x + bw / 2, y + bh, x + bw / 2, y + 82, INK, 3) : r % 2 ? arrow(x, y + bh / 2, x - 23, y + bh / 2, INK, 3) : arrow(x + bw, y + bh / 2, x + bw + 23, y + bh / 2, INK, 3);
    });
    if (a.fb) { const y = 26 + bh, xe = 10 + (per - 1) * cw + 12 + bw / 2, xs = 10 + 12 + (a.to ?? 0) * cw + bw / 2, ym = y + 44; b += P(`M${xe} ${y}V${ym}H${xs}`, INK, 3) + arrow(xs, ym, xs, y + 1, INK, 3) + R((xe + xs) / 2 - 66, ym - 19, 132, 38, a.fb === "?" ? C.sun : "#fff", 10) + T((xe + xs) / 2, ym + 6, a.fb, { z: 17 }); }
    return { h, body: b, bg: "#eaf3ff" };
  },
  /* A circuit: v = battery, r = parts, m = series or parallel, lamps, sw = switches */
  circuit: (a, solved) => {
    const parts: string[] = a.r, sw: string[] = a.sw ?? [], y1 = 40, y2 = 176;
    const part = (x: number, y: number, s: string, up: boolean) => a.lamp ? K(x, y, 17, solved && a.lit?.[parts.indexOf(s)] ? C.sun : "#fff", INK, 3) + P(`M${x - 12} ${y - 12}L${x + 12} ${y + 12}M${x + 12} ${y - 12}L${x - 12} ${y + 12}`) + T(x + (up ? 0 : 26), up ? y - 24 : y + 6, s, { z: 17, a: up ? "middle" : "start" })
      : (up ? R(x - 26, y - 10, 52, 20, C.sun, 3) : R(x - 10, y - 26, 20, 52, C.sun, 3)) + T(x + (up ? 0 : s.length > 5 && x > W - 90 ? -18 : 18), up ? y - 18 : y + 6, s, { z: 17, a: up ? "middle" : s.length > 5 && x > W - 90 ? "end" : "start" });
    const swt = (x: number, y: number, s: string) => `<rect x="${x - 22}" y="${y - 5}" width="44" height="10" fill="#f5f6f8"/>` + K(x - 20, y, 4.5, INK) + K(x + 20, y, 4.5, INK) + P(/open/.test(s) ? `M${x - 20} ${y}L${x + 14} ${y - 22}` : `M${x - 20} ${y}H${x + 20}`, C.red, 4) + T(x, y + 25, s.split(":")[1] ?? "", { z: 16 });
    let b = "";
    if (a.m === "parallel") {
      b += P(`M50 ${y1}H${W - 60}M50 ${y2}H${W - 60}M50 ${y1}V${y2}`, INK, 3);
      const g = (W - 214) / Math.max(1, parts.length - 1 || 1);
      parts.forEach((s, i) => { const x = parts.length === 1 ? W - 60 : 154 + g * i; b += P(`M${x} ${y1}V${y2}`, INK, 3) + part(x, sw[i] ? 126 : 108, s, false); if (sw[i]) b += `<g transform="rotate(90 ${x} 68)">${swt(x, 68, sw[i].split(":")[0])}</g>` + T(x + 14, 74, sw[i].split(":")[1] ?? "", { z: 16, a: "start" }); });
      if (a.main) b += swt(74, y1, a.main);
    } else {
      b += P(`M50 ${y1}H${W - 30}V${y2}H50Z`, INK, 3);
      const all = parts.length, g = (W - 110) / all;
      parts.forEach((s, i) => { b += part(74 + g * (i + 0.5), y1 + 6, s, true).replace(/ y="([-\d.]+)"/g, (m) => m); });
      sw.forEach((s, i) => { b += swt(120 + (i * (W - 200)) / Math.max(1, sw.length), y2, s); });
    }
    b += `<rect x="38" y="96" width="24" height="24" fill="#f5f6f8"/>` + P(`M30 98H70M40 118H60`, INK, 4) + T(26, 92, "+", { z: 20 }) + T(76, 114, a.v ?? "", { z: 17, a: "start" });
    return { h: 214, body: `<g transform="translate(0 8)">${b}</g>`, bg: "#f5f6f8" };
  },
  lever: (a) => {
    const [lw, ld] = a.L, [rw, rd] = a.Rt, px = 60 + 320 * n(a.p, 0.5), y = 104;
    return { h: 206, bg: "#fff0e6", body: R(40, y, 360, 12, C.brown, 4) + P(`M${px} ${y + 12}L${px + 24} ${y + 54}H${px - 24}Z`, INK, 2.5, C.orange) + R(46, y - 56, 64, 56, C.sky, 6) + para(78, y - 28, lw, 7, { z: 17 }) + R(330, y - 56, 64, 56, C.soft, 6) + para(362, y - 28, rw, 7, { z: 17 }) + arrow(px, y + 74, 78, y + 74) + arrow(px, y + 74, 362, y + 74) + T((px + 78) / 2, y + 95, ld) + T((px + 362) / 2, y + 95, rd) };
  },
  pulley: (a) => {
    const k = n(a.n, 1), x0 = 180;
    let b = R(110, 14, 200, 10, C.dark, 3);
    const top = k > 2 ? [x0 - 20, x0 + 40] : [x0 + (k === 1 ? 0 : 40)], bot = k === 1 ? [] : k > 3 ? [x0 - 20, x0 + 40] : [x0];
    b += top.map((x) => P(`M${x} 24V44`) + K(x, 60, 18, C.sun) + K(x, 60, 4)).join("") + bot.map((x) => K(x, 128, 18, C.sky) + K(x, 128, 4)).join("");
    const lx = k === 1 ? x0 - 18 : (bot[0] + bot[bot.length - 1]) / 2, ly = k === 1 ? 128 : 152;
    if (k === 1) b += P(`M${x0 - 18} 60V128M${x0 + 18} 60V150`, C.brown, 4);
    else if (k === 2) b += P(`M${x0 - 18} 24V128M${x0 + 18} 128L${x0 + 22} 60M${x0 + 58} 60V150`, C.brown, 4);
    else b += P(`M${x0 - 38} 60V128M${x0 - 2} 60V128M${x0 + 22} 60V128M${x0 + 58} 60V128M${x0 + 58} 60L${x0 + 92} 150`, C.brown, 4);
    if (bot.length > 1) b += P(`M${bot[0]} 128H${bot[1]}`, INK, 4);
    b += P(`M${lx} ${ly - (k === 1 ? 0 : 22)}V${ly}`) + R(lx - 34, ly, 68, 40, C.sky, 5) + T(lx, ly + 26, a.load) + arrow(k === 1 ? x0 + 18 : k === 2 ? x0 + 58 : x0 + 92, 150, k === 1 ? x0 + 18 : k === 2 ? x0 + 58 : x0 + 100, 184, C.red, 4) + T((k > 2 ? x0 + 100 : k === 2 ? x0 + 58 : x0 + 18) + 16, 182, a.pull ?? "Pull", { a: "start" });
    return { h: 212, body: b, bg: "#eaf3ff" };
  },
  /* A two-part arm seen from the side: lengths and angles, the second measured from the first */
  arm2: (a, solved) => {
    const [l1, l2] = a.l as number[], [q1, q2] = a.a as number[], u = 150 / (l1 + l2), ox = n(a.x, 130), oy = 176, [ex, ey] = polar(ox, oy, l1 * u, q1), [tx, ty] = polar(ex, ey, l2 * u, q1 + q2);
    let b = P(`M30 ${oy}H410`, "#8e919a", 2) + R(ox - 24, oy, 48, 18, C.dark, 4) + P(`M${f1(ox)} ${oy}L${f1(ex)} ${f1(ey)}`, C.orange, 14, "none", `stroke-linecap="round"`) + P(`M${f1(ex)} ${f1(ey)}L${f1(tx)} ${f1(ty)}`, C.sun, 12, "none", `stroke-linecap="round"`);
    if (q2) { const [zx, zy] = polar(ex, ey, 44, q1); b += P(`M${f1(ex)} ${f1(ey)}L${f1(zx)} ${f1(zy)}`, "#8e919a", 2, "none", `stroke-dasharray="4 5"`); }
    b += K(ox, oy, 9) + K(ex, ey, 9) + K(tx, ty, 7, C.red);
    // Names of the parts beside them, the angles near the joints
    const side = (mx: number, my: number, deg: number, t: string) => { const [x, y] = polar(mx, my, 20, deg), c = Math.cos((deg * Math.PI) / 180); return T(x, y + 6 - 6 * Math.sin((deg * Math.PI) / 180), t, { z: 17, a: Math.abs(c) < 0.6 ? "middle" : c < 0 ? "end" : "start" }); };
    const [m1x, m1y] = polar(ox, oy, (l1 * u) / 2, q1), [m2x, m2y] = polar(ex, ey, (l2 * u) / 2, q1 + q2), flat = Math.abs(q1) < 10;
    b += side(m1x + (flat ? 12 : 0), m1y, flat ? -90 : q1 + 90, a.ll?.[0] ?? `${l1} cm`) + side(m2x + (flat && !q2 ? 12 : 0), m2y, a.s2 ?? (flat && !q2 ? -90 : q2 >= 0 || q1 + q2 < -20 ? q1 + q2 + 90 : -90), a.ll?.[1] ?? `${l2} cm`);
    const [ax, ay] = polar(ox, oy, 30, Math.max(12, Math.min(34, q1 / 2))), [bx, by] = polar(ex, ey, a.r2 ?? 30, a.s3 ?? q1 + q2 / 2);
    b += T(ax, ay + 4, a.al?.[0] ?? (q1 ? `${q1}°` : ""), { z: 17, a: "start", w: 700, f: "#067a2e" }) + T(bx, by, a.al?.[1] ?? (q2 ? `${q2}°` : ""), { z: 17, a: "start", w: 700, f: "#067a2e" });
    if (solved) b += P(`M${f1(tx)} ${f1(ty)}V${oy}`, C.go, 3, "none", `stroke-dasharray="6 5"`) + arrow(ox, oy + 8, tx, oy + 8, C.go, 3);
    return { h: 212, body: b, bg: "#fff6dc" };
  },
  /* The robot from above with sensors over a black line: s = 1 for a sensor that sees the line */
  follow: (a) => {
    const s: number[] = a.s, k = s.length, g = 34, x0 = W / 2 - ((k - 1) * g) / 2, on = s.map((v, i) => (v ? i : -1)).filter((i) => i >= 0), lx = on.length ? x0 + (on.reduce((p, q) => p + q, 0) / on.length) * g : x0 - 90;
    let b = `<rect x="0" y="0" width="${W}" height="210" fill="#fff"/>` + P(`M${lx} 0V60Q${lx} 120 ${W / 2} 210`, INK, on.length > 1 ? 24 + (on.length - 1) * g : 24);
    b += R(W / 2 - Math.max(56, (k * g) / 2 + 10), 66, Math.max(112, k * g + 20), 92, "#cfe6ffdd", 14) + R(W / 2 - Math.max(56, (k * g) / 2 + 10) - 16, 100, 16, 48, C.dark, 4) + R(W / 2 + Math.max(56, (k * g) / 2 + 10), 100, 16, 48, C.dark, 4) + arrow(W / 2, 150, W / 2, 112, C.red, 4);
    s.forEach((v, i) => { b += K(x0 + i * g, 82, 12, v ? C.go : "#fff") + T(x0 + i * g, 88, a.n?.[i] ?? "", { z: 14, f: v ? "#fff" : INK, w: 700 }); });
    b += T(54, 128, "Left", { z: 17 }) + T(W - 54, 128, "Right", { z: 17 }) + T(W / 2, 200, "Green sensor: sees the line", { z: 16, w: 500, f: "#067a2e" }).replace("<text", `<rect x="${W / 2 - 116}" y="182" width="232" height="28" rx="6" fill="#ffffffee"/><text`);
    return { h: 210, body: b, bg: "#ffffff" };
  },
  /* A robot measuring a distance with sound or light */
  echo: (a) => ({ h: 176, bg: "#e9f8ee", body: icon(a.from ?? "robot", 14, 40, 96) + icon(a.obj ?? "house", 334, 40, 96) + [0, 1, 2, 3].map((i) => P(`M${128 + i * 30} 64q14 22 0 44`, C.blue, 4)).join("") + [0, 1, 2].map((i) => P(`M${310 - i * 30} 70q-12 18 0 36`, C.orange, 3, "none", `stroke-dasharray="5 4"`)).join("") + arrow(220, 148, 116, 148) + arrow(220, 148, 330, 148) + T(222, 170, a.d ?? "?", { z: 18 }) + (a.t ? T(222, 38, a.t, { z: 18 }) : "") }),
  /* Ladder logic: rungs [["X1","/X2"],"Y1"]; a second branch as [["X1"],["Y1"]]. on = inputs that are on */
  ladder: (a, solved) => {
    const rung: any[] = a.r, on: Record<string, number> = a.on ?? {};
    let y = 40, b = "", has = Object.keys(on).length > 0;
    if (a.on === undefined) has = false;
    for (const [inp, coil] of rung) {
      const br: string[][] = Array.isArray(inp[0]) ? inp : [inp], y0 = y;
      let live = false;
      br.forEach((c, i) => {
        const g = 230 / c.length, yy = y + i * 58, ok = c.every((q) => (q[0] === "/" ? !on[q.slice(1)] : !!on[q]));
        live = live || ok;
        b += P(`M${i ? 44 : 24} ${yy}H${i ? 282 : 330}${i ? `V${y0}M44 ${yy}V${y0}` : ""}`, solved && has && ok ? C.go : INK, 3);
        c.forEach((q, j) => { const x = 52 + g * (j + 0.5), nc = q[0] === "/", nm = q.replace("/", ""); b += `<rect x="${x - 9}" y="${yy - 4}" width="18" height="8" fill="#f5f6f8"/>` + P(`M${x - 9} ${yy - 13}V${yy + 13}M${x + 9} ${yy - 13}V${yy + 13}${nc ? `M${x - 13} ${yy + 13}L${x + 13} ${yy - 13}` : ""}`, INK, 3) + T(x, yy - 20, nm + (has && nm in on ? `=${on[nm]}` : ""), { z: 15, m: true }); });
      });
      b += P(`M${388} ${y0}H416`, INK, 3) + (coil.length > 4 && !coil.includes(" ") ? R(322, y0 - 17, 74, 34, solved && has && live ? C.soft : "#fff", 17) + T(359, y0 + 5, coil, { z: 14, m: true }) : /^T|^C/.test(coil) && coil.includes(" ") ? R(330, y0 - 18, 58, 36, "#fff", 4) + T(359, y0 + 5, coil.split(" ")[0], { z: 15, m: true }) + T(359, y0 + 34, coil.split(" ").slice(1).join(" "), { z: 14, w: 500 }) : P(`M342 ${y0 - 15}q-14 15 0 30M376 ${y0 - 15}q14 15 0 30M330 ${y0}H336M382 ${y0}H390`, solved && has && live ? C.go : INK, 3) + T(359, y0 + 5, coil, { z: 15, m: true }));
      y += br.length * 58 + 6;
    }
    return { h: y + 2, body: P(`M24 14V${y - 18}M416 14V${y - 18}`, INK, 4) + b, bg: "#f5f6f8" };
  },
  table: (a) => {
    const hd: string[] = a.h ?? [], rows: any[][] = a.r, k = Math.max(hd.length, rows[0].length), wd = Array.from({ length: k }, (_, i) => Math.max(3.4, ...[hd, ...rows].map((q) => String(q[i] ?? "").length))), sum = wd.reduce((p, q) => p + q, 0), tw = Math.min(W - 28, sum * 14 + 30), z = Math.min(18, tw / sum / 0.58), x0 = (W - tw) / 2, rh = 31, all = hd.length ? [hd, ...rows] : rows;
    let b = R(x0, 16, tw, all.length * rh, "#fff", 8);
    all.forEach((q, j) => {
      if (hd.length && !j) b += `<path d="M${x0 + 1.5} ${16 + rh}V24a7 7 0 0 1 7 -7H${x0 + tw - 8}a7 7 0 0 1 7 7V${16 + rh}Z" fill="${C.sky}"/>`;
      if (j) b += P(`M${x0} ${16 + j * rh}H${x0 + tw}`, j === 1 && hd.length ? INK : "#c9ced6", 1.5);
      let x = x0;
      q.forEach((v, i) => { const cw = (wd[i] / sum) * tw; b += T(x + cw / 2, 16 + j * rh + 21, v, { z: f1(z), w: j || !hd.length ? 500 : 700, f: v === "?" ? "#c2261a" : INK }); x += cw; });
    });
    return { h: all.length * rh + 32, body: b, bg: "#eaf3ff" };
  },
  /* Blocks piled up: h = heights, back row first */
  cubes: (a) => {
    const g: number[][] = a.h, s = Math.min(32, 150 / (g.length + g[0].length)), mx = Math.max(...g.flat()), X = (i: number, j: number) => W / 2 + (i - j) * s * 0.87, Y = (i: number, j: number, z: number) => 24 + mx * s + ((i + j) * s) / 2 - z * s;
    let b = "";
    g.forEach((row, j) => row.forEach((h, i) => { for (let z = 0; z < h; z++) { const q = (di: number, dj: number, dz: number) => `${f1(X(i + di, j + dj))} ${f1(Y(i + di, j + dj, z + dz))}`; b += P(`M${q(0, 0, 1)}L${q(1, 0, 1)}L${q(1, 1, 1)}L${q(0, 1, 1)}Z`, INK, 2, C.sun, `stroke-linejoin="round"`) + P(`M${q(0, 1, 1)}L${q(1, 1, 1)}L${q(1, 1, 0)}L${q(0, 1, 0)}Z`, INK, 2, C.orange, `stroke-linejoin="round"`) + P(`M${q(1, 0, 1)}L${q(1, 1, 1)}L${q(1, 1, 0)}L${q(1, 0, 0)}Z`, INK, 2, "#d9702b", `stroke-linejoin="round"`); } }));
    return { h: 24 + mx * s + ((g.length + g[0].length) * s) / 2 + 22, body: b, bg: "#eaf3ff" };
  },
  clock: (a) => {
    const m = n(a.m), hr = (n(a.h) % 12) * 30 + m / 2, q = (r: number, d: number) => polar(220, 104, r, 90 - d);
    let b = K(220, 104, 88, "#fff", INK, 5);
    for (let i = 1; i <= 12; i++) { const [x, y] = q(70, i * 30); b += T(x, y + 7, i, { z: 20 }); }
    const [hx, hy] = q(40, hr), [mx, my] = q(62, m * 6);
    return { h: 208, bg: "#eaf3ff", body: b + P(`M220 104L${f1(hx)} ${f1(hy)}`, INK, 8, "none", `stroke-linecap="round"`) + P(`M220 104L${f1(mx)} ${f1(my)}`, C.red, 5, "none", `stroke-linecap="round"`) + K(220, 104, 6, INK) + icon("robot", 10, 84, 100) };
  },
  /* A wheel that rolls */
  roll: (a) => ({ h: 176, bg: "#e9f8ee", body: P("M16 142H424", INK, 4) + icon("wheel", 26, 46, 96) + `<g opacity=".35">${icon("wheel", 316, 46, 96)}</g>` + arrow(140, 94, 304, 94, C.red, 4) + T(222, 80, a.n ?? "1 turn") + T(222, 122, a.l ?? "", { z: 17 }) + T(74, 32, a.d ?? "") + T(222, 166, a.g ?? "Distance?", { z: 17, w: 500 }) }),
  gauge: (a) => {
    const lo = n(a.lo), hi = n(a.hi, 100), q = (v: number) => 210 - ((v - lo) / (hi - lo)) * 240, st = n(a.st, (hi - lo) / 5), mi = n(a.mi, 0);
    let b = K(220, 110, 94, "#fff", INK, 5);
    if (mi) for (let v = lo; v <= hi + 1e-9; v += mi) { const [x, y] = polar(220, 110, 84, q(v)), [x2, y2] = polar(220, 110, 76, q(v)); b += P(`M${f1(x)} ${f1(y)}L${f1(x2)} ${f1(y2)}`, INK, 1.8); }
    for (let v = lo; v <= hi + 1e-9; v += st) { const [x, y] = polar(220, 110, 84, q(v)), [x2, y2] = polar(220, 110, 72, q(v)), [tx, ty] = polar(220, 110, 56, q(v)); b += P(`M${f1(x)} ${f1(y)}L${f1(x2)} ${f1(y2)}`, INK, 3.5) + T(tx, ty + 6, f1(v), { z: 17 }); }
    const [x, y] = polar(220, 110, 66, q(n(a.v)));
    return { h: 218, bg: "#fff0e6", body: b + P(`M220 110L${f1(x)} ${f1(y)}`, C.red, 5, "none", `stroke-linecap="round"`) + K(220, 110, 7, INK) + T(220, 168, a.u ?? "", { z: 18 }) };
  },
  tank: (a) => {
    const lv = n(a.v, 0.5), y = (q: number) => 186 - q * 160;
    let b = R(140, 26, 130, 160, "#fff", 10, INK, 4) + `<rect x="142" y="${y(lv)}" width="126" height="${184 - y(lv)}" rx="6" fill="#8cc4ff"/>` + P(`M142 ${y(lv)}H268`, C.blue, 3);
    for (const [q, s] of a.m ?? []) b += P(`M270 ${y(q)}H292`, C.red, 4) + T(298, y(q) + 6, s, { z: 17, a: "start" });
    return { h: 206, bg: "#eaf3ff", body: b + arrow(60, 44, 136, 44, C.blue, 5) + T(74, 32, a.in ?? "Pump", { z: 17 }) + (a.o ? arrow(140, 170, 70, 170, C.blue, 5) + T(92, 194, a.o, { z: 17 }) : "") + (a.l ? T(205, y(lv) + 30, a.l, { z: 17 }) : "") };
  },
  /* Signals over time: [["A","0110"], ...] */
  timing: (a) => {
    const ch: [string, string][] = a.ch, w = 340 / Math.max(...ch.map((q) => q[1].length));
    let b = "";
    ch.forEach(([nm, s], i) => { const y = 24 + i * 58, Y = (q: string) => (q === "1" ? y : y + 34); let d = `M80 ${Y(s[0])}`; [...s].forEach((q, j) => { d += `V${Y(q)}H${f1(80 + (j + 1) * w)}`; }); b += T(70, y + 24, nm, { a: "end", z: 17 }) + P(d, [C.go, C.blue, C.orange][i % 3], 4); });
    if (a.x) b += T(250, ch.length * 58 + 34, a.x, { z: 16, w: 500 });
    for (const m of a.v ?? []) b += P(`M${80 + m * w} 14V${ch.length * 58 + 8}`, "#8e919a", 1.5, "none", `stroke-dasharray="4 5"`);
    return { h: ch.length * 58 + (a.x ? 48 : 24), body: b, bg: "#f5f6f8" };
  },
  /* A robot from above with a speed for each wheel */
  drive: (a, solved) => {
    const l = n(a.l), r = n(a.r), ar = (x: number, v: number) => (v ? arrow(x, 104 + v * 8, x, 104 - v * 14, v > 0 ? "#067a2e" : C.red, 6) : K(x, 104, 8, C.red));
    let b = R(170, 54, 100, 100, C.sky, 18) + R(142, 78, 22, 52, C.dark, 5) + R(276, 78, 22, 52, C.dark, 5) + P("M206 72L220 56L234 72Z", INK, 2, C.sun) + T(220, 112, "Top view", { z: 16, w: 500 }) + ar(108, l) + ar(332, r) + T(70, 184, a.tl ?? "Left wheel", { z: 17 }) + T(368, 184, a.tr ?? "Right wheel", { z: 17 }) + T(220, 38, "Front", { z: 16, w: 500 });
    if (solved && l !== r) b += r > l ? P("M262 34A84 84 0 0 0 150 38", C.go, 4) + arrow(158, 34, 146, 42, C.go, 4) : P("M178 34A84 84 0 0 1 290 38", C.go, 4) + arrow(282, 34, 294, 42, C.go, 4);
    return { h: 200, body: b, bg: "#e9f8ee" };
  },
  /* Yes or no questions: {q, y, n}; a text is an end */
  tree: (a) => {
    const dep = (q: any): number => (typeof q === "string" ? 1 : 1 + Math.max(dep(q.y), dep(q.n))), D = dep(a.t), rh = 66;
    let b = "", o = "";
    const put = (q: any, x: number, w: number, d: number) => {
      const y = 34 + d * rh;
      if (typeof q === "string") { o += R(x - Math.min(56, w / 2 - 3), y - 19, Math.min(112, w - 6), 38, C.soft, 19) + para(x, y, q, Math.floor(Math.min(112, w) / 8.8), { z: 15 }); return; }
      const bw = Math.min(190, Math.max(w - 6, 104));
      o += R(x - bw / 2, y - 21, bw, 42, C.sun, 10) + para(x, y, q.q, Math.floor(bw / 8.6), { z: 15.5 });
      [[q.y, -1, "Yes"], [q.n, 1, "No"]].forEach(([k, s, t]: any) => { const nx = x + (s * w) / 4; b += P(`M${x} ${y}L${nx} ${y + rh}`, INK, 2.5); o += T((x + nx) / 2 + s * 15, y + rh / 2 + 4, t, { z: 15, f: s < 0 ? "#067a2e" : "#c2261a" }); put(k, nx, w / 2, d + 1); });
    };
    put(a.t, W / 2, W, 0);
    return { h: D * rh + 12, body: b + o, bg: "#e9f8ee" };
  },
  /* A picture made of squares: # dark, . light, or numbers */
  px: (a) => {
    const g: string[][] = (a.g as (string | any[])[]).map((q) => (typeof q === "string" ? [...q] : q.map(String))), w = Math.max(...g.map((q) => q.length)), s = Math.min(38, 200 / g.length, 390 / w), x0 = (W - w * s) / 2;
    let b = "";
    g.forEach((row, j) => row.forEach((v, i) => { const x = x0 + i * s, y = 18 + j * s, m = /^\d+$/.test(v) && !a.bw; if (v === " ") return;
      if (v === "." && a.txt) { b += R(x, y, s, s, "#fff", 0, "#8e919a", 1); return; } b += R(x, y, s, s, v === "#" ? INK : v === "o" ? C.go : v === "x" ? C.red : v === "s" ? C.sun : "#fff", 0, "#8e919a", 1) + (m || a.txt ? T(x + s / 2, y + s * 0.68, v, { z: s * (v.length > 2 ? 0.4 : 0.5) }) : ""); }));
    return { h: g.length * s + 36 + (a.t ? 24 : 0), body: b + (a.t ? T(W / 2, g.length * s + 44, a.t, { z: 17, w: 500 }) : ""), bg: "#f2edff" };
  },
  /* Big letters or a formula with a small line below */
  big: (a) => {
    const x = String(a.x), z = Math.min(54, 640 / Math.max(6, x.length)), ic = a.i ? 1 : 0;
    if (ic && x.length > 22) return { h: a.s ? 162 : 126, bg: tone(x), body: icon(a.i, 14, 30, 92) + para(276, a.s ? 58 : 63, x, 22, { z: 25, w: 700 }) + (a.s ? para(276, 126, a.s, 34, { z: 17, w: 500 }) : "") };
    return { h: a.s ? 150 : 126, bg: tone(String(a.x)), body: (ic ? icon(a.i, 18, 24, 96) : "") + T(ic ? 276 : 220, a.s ? 78 : 76, a.x, { z: ic ? Math.min(z, 480 / Math.max(6, String(a.x).length)) : z, w: 700, m: !!a.m }) + (a.s ? para(ic ? 276 : 220, 114, a.s, ic ? 34 : 46, { z: 17, w: 500 }) : "") };
  },
  /* A box, field or plate with its measures */
  rect: (a) => {
    const rw = n(a.w, 4), rh = n(a.h, 3), u = Math.min(280 / rw, 130 / rh), w = rw * u, h = rh * u, x = (W - w) / 2;
    let b = R(x, 24, w, h, a.f ?? C.soft, 4, INK, 3) + T(220, h + 48, a.lw ?? `${rw} cm`) + T(x + w + 12, 24 + h / 2 + 6, a.lh ?? `${rh} cm`, { a: "start" });
    for (let i = 1; i < n(a.c, 1); i++) b += P(`M${x + (w * i) / a.c} 24V${24 + h}`, "#8e919a", 1.5);
    for (let i = 1; i < n(a.r, 1); i++) b += P(`M${x} ${24 + (h * i) / a.r}H${x + w}`, "#8e919a", 1.5);
    if (a.diag) b += P(`M${x} ${24 + h}L${x + w} 24`, C.red, 4, "none", `stroke-dasharray="8 6"`) + T(220 - 12, 24 + h / 2 - 12, a.diag === true ? "?" : a.diag, { z: 20, f: "#c2261a" });
    if (a.i) b += icon(a.i, a.diag ? x + w - 60 : 220 - 32, a.diag ? 24 + h - 60 : 24 + h / 2 - 32, a.diag ? 54 : 64);
    return { h: h + 62, body: b, bg: "#eaf3ff" };
  },
  /* A slope with a load */
  ramp: (a) => ({ h: 200, bg: "#fff0e6", body: P("M50 160H390V54Z", INK, 3, C.sand) + `<g transform="rotate(-17.3 220 107)">${R(192, 60, 56, 46, C.sky, 5) + T(220, 89, a.load ?? "", { z: 16 })}${arrow(254, 84, 306, 84, C.red, 4)}</g>` + T(196, 186, a.b ?? "") + T(400, 112, a.h ?? "", { a: "start" }).replace('x="400"', 'x="394"') + T(130, 112, a.l ?? "", {}) }),
};

/** The kinds that exist, for the check before questions are loaded. */
export const ART_KINDS = Object.keys(KIND);
export const hasArt = (a?: Art | null): a is Art => !!a && !!KIND[a.k];
/** The finished picture as SVG text. `alt` is read out by screen readers. */
export function quizArt(a: Art, alt = "", solved = false): string {
  let d: ReturnType<Draw>;
  try { d = KIND[a.k](a, solved); } catch { return ""; }
  const w = wrap(Math.ceil(d.h), d.body, d.bg ?? "#eaf3ff");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${w.h}" role="img" aria-label="${esc(alt)}" font-family="'IBM Plex Sans Variable','IBM Plex Sans',system-ui,sans-serif" stroke-linecap="round" stroke-linejoin="round"><rect width="${W}" height="${w.h}" rx="16" fill="${w.bg}"/>${w.body}</svg>`;
}
