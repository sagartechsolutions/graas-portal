"use client";

import type { CSSProperties, ReactNode } from "react";
import { LogoShapes } from "@/components/site/Logo";
import { INK, Lockup, RobotArm, SERIF, Seal, bandD, mu, rosetteD } from "./DocKit";
import Qr from "./Qr";

/*
 * One identity, several families (17 Dec 2026, Sagar: "make all certification type/style little different to look better
 * and easy to identify ... but should look on the same theme so our identity will be constant").
 *
 * Constant on every certificate: the official logo, the serif lettering, navy and green lines on white, the round seal,
 * the record box at the top left and the scan-to-verify code at the bottom right.
 * Different by family: the pattern woven into the border, the corner pieces, the quiet drawing behind the words, the
 * line drawing at the bottom left, and the name plate riveted into the top border.
 * Everything is an outline on white: dark areas are costly to print.
 */

export type Family = "person" | "institution" | "industry" | "chapter" | "learning" | "award";
export type Art = "arm" | "campus" | "factory" | "network" | "lead" | "stage" | "quiz" | "steps" | "bench" | "laurel";

const GO = "#02ae3e";
const MID = "#8e919a";
const n2 = (x: number) => x.toFixed(2);

/* ---------- border patterns ---------- */

/** Repeats a small drawing along a straight line. `unit(s)` gets the distance along it and returns points (along, across). */
type Pt = [number, number];
function along(x1: number, y1: number, x2: number, y2: number, period: number, unit: (per: number) => { pts: Pt[]; close?: boolean }[]) {
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const n = Math.max(1, Math.round(L / period)), per = L / n, parts = unit(per);
  let d = "";
  for (let i = 0; i < n; i++)
    for (const { pts, close } of parts)
      d += pts.map(([s, o], k) => (k ? "L" : "M") + n2(x1 + ux * (s + i * per) + nx * o) + " " + n2(y1 + uy * (s + i * per) + ny * o)).join("") + (close ? "Z" : "");
  return d;
}
const arcPts = (cx: number, cy: number, r: number, a0: number, a1: number, ry = r, n = 14): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => a0 + ((a1 - a0) * i) / n).map((a) => [cx + r * Math.cos(a), cy + ry * Math.sin(a)]);
const ring = (cx: number, cy: number, r: number, sides: number, turn = 0): Pt[] =>
  Array.from({ length: sides }, (_, i) => turn + (i / sides) * Math.PI * 2).map((a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]);

/** The line work of one side of the frame. Every side runs clockwise, so "across" always points to the middle of the sheet. */
function side(f: Family, x1: number, y1: number, x2: number, y2: number) {
  const run = (period: number, unit: Parameters<typeof along>[5]) => along(x1, y1, x2, y2, period, unit);
  switch (f) {
    // interlaced arches on slim columns: a campus arcade. Two arches per unit, so both ends of a side look the same.
    case "institution":
      return run(4.6, (p) => {
        const arch = (c: number, r: number, h: number): Pt[] => [[c - r, 1.9], [c - r, 0], ...arcPts(c, 0, r, Math.PI, Math.PI * 2, h, 18), [c + r, 1.9]];
        return [{ pts: [[0, 2.6], [p, 2.6]] }, { pts: [[0, 1.9], [p, 1.9]] }, { pts: arch(0, p, 2.6) }, { pts: arch(0, p - 0.7, 2) }, { pts: arch(p, p, 2.6) }, { pts: arch(p, p - 0.7, 2) }];
      });
    // two racks in mesh
    case "industry": {
      const tooth = (p: number, o: number, h: number, sh: number): Pt[] => [[sh, o], [sh + p * 0.16, o], [sh + p * 0.28, o + h], [sh + p * 0.5, o + h], [sh + p * 0.62, o], [sh + p, o]];
      return run(5, (p) => [
        { pts: [[0, -2.6], [p, -2.6]] },
        { pts: [[0, 2.6], [p, 2.6]] },
        { pts: tooth(p, -1.45, 2.6, 0) },
        { pts: tooth(p, -0.85, 2.6, 0) },
      ]);
    }
    // a chain of hexagons: chapters joined in one network
    case "chapter":
      return run(8.4, (p) => [
        { pts: ring(p / 2, 0, 2.35, 6), close: true },
        { pts: ring(p / 2, 0, 1.45, 6), close: true },
        { pts: [[0, 0], [p / 2 - 2.35, 0]] },
        { pts: [[p / 2 + 2.35, 0], [p, 0]] },
        { pts: ring(0, 0, 0.62, 12), close: true },
        { pts: ring(p, 0, 0.62, 12), close: true },
        { pts: [[0, -2.035], [p, -2.035]] },
        { pts: [[0, 2.035], [p, 2.035]] },
      ]);
    // two square waves out of step, like a clock and its data line
    case "learning":
      return run(5.6, (p) => {
        const sq = (sh: number, a: number): Pt[] => [[sh, -a], [sh + p / 2, -a], [sh + p / 2, a], [sh + p, a], [sh + p, -a]];
        return [{ pts: sq(-p / 8, 2.3) }, { pts: sq(p / 8, 1.5) }];
      });
    // a running garland of leaves
    case "award":
      return run(5.2, (p) => {
        const leaf = (dir: 1 | -1): Pt[] => {
          const ax = 0.5, vx = p * 0.78, vy = dir * 2.25, L = Math.hypot(vx, vy);
          const edge = (w: number) => Array.from({ length: 11 }, (_, i): Pt => { const t = i / 10, o = w * Math.sin(Math.PI * Math.pow(t, 0.85)); return [ax + vx * t - (vy / L) * o, vy * t + (vx / L) * o]; });
          return [...edge(0.85), ...edge(-0.85).reverse()];
        };
        return [{ pts: [[0, 0], [p, 0]] }, { pts: leaf(1), close: true }, { pts: leaf(-1), close: true }];
      });
    default:
      return bandD(x1, y1, x2, y2, 2.3, 7, 4);
  }
}

const gearPts = (cx: number, cy: number, r: number, teeth: number, h: number): Pt[] =>
  Array.from({ length: teeth }, (_, i) => (i / teeth) * Math.PI * 2).flatMap((a) => {
    const w = Math.PI / teeth;
    return ([[-0.62, 0], [-0.36, h], [0.36, h], [0.62, 0]] as Pt[]).map(([k, e]): Pt => [cx + (r + e) * Math.cos(a + k * w), cy + (r + e) * Math.sin(a + k * w)]);
  });
const dOf = (p: Pt[]) => "M" + p.map(([x, y]) => `${n2(x)} ${n2(y)}`).join("L") + "Z";

function cornerD(f: Family, x: number, y: number) {
  switch (f) {
    case "institution":
      return dOf(ring(x, y, 4.1, 4)) + dOf(ring(x, y, 4.1, 4, Math.PI / 4)) + dOf(ring(x, y, 2.3, 24));
    case "industry":
      return dOf(gearPts(x, y, 3.2, 12, 0.95)) + dOf(ring(x, y, 2.2, 24));
    case "chapter":
      return dOf(ring(x, y, 4.1, 6)) + dOf(ring(x, y, 3.2, 6)) + dOf(ring(x, y, 2.3, 6));
    case "learning":
      return dOf(ring(x, y, 3.9, 4, Math.PI / 4)) + dOf(ring(x, y, 2.9, 4, Math.PI / 4)) + dOf(ring(x, y, 1.9, 4, Math.PI / 4));
    case "award":
      return dOf(Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2).map((a, i): Pt => [x + (i % 2 ? 2.4 : 4.2) * Math.cos(a), y + (i % 2 ? 2.4 : 4.2) * Math.sin(a)]));
    default:
      return rosetteD(x, y, 3.4, 0.9, 8, 5, 240);
  }
}

/** The quiet drawing behind the words, at very low strength. */
function backD(f: Family, cx: number, cy: number, k: number) {
  const turn = (n: number, make: (i: number) => Pt[]) => Array.from({ length: n }, (_, i) => dOf(make(i))).join("");
  switch (f) {
    case "institution": // a rose window
      return turn(24, (i) => ring(cx + 37 * k * Math.cos((i / 24) * Math.PI * 2), cy + 37 * k * Math.sin((i / 24) * Math.PI * 2), 30 * k, 72)) + dOf(ring(cx, cy, 69 * k, 120));
    case "industry": // gears on one shaft
      return [66, 62.5, 59, 44, 41.5, 39, 25, 23].map((r, i) => dOf(gearPts(cx, cy, r * k, i < 3 ? 48 : i < 6 ? 30 : 18, (i < 3 ? 3.4 : 2.6) * k))).join("") + [54, 51, 33, 18].map((r) => dOf(ring(cx, cy, r * k, 120))).join("");
    case "chapter": // turning hexagons
      return turn(20, (i) => ring(cx, cy, 70 * k * Math.pow(0.957, i), 6, (i * Math.PI) / 60));
    case "learning":
      return turn(20, (i) => ring(cx, cy, 70 * k * Math.pow(0.945, i), 4, Math.PI / 4 + (i * Math.PI) / 40));
    case "award": {
      let d = "";
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2, r1 = i % 2 ? 46 : 34;
        d += `M${n2(cx + r1 * k * Math.cos(a))} ${n2(cy + r1 * k * Math.sin(a))}L${n2(cx + 70 * k * Math.cos(a))} ${n2(cy + 70 * k * Math.sin(a))}`;
      }
      return d + dOf(ring(cx, cy, 32 * k, 90));
    }
    default:
      return rosetteD(cx, cy, 62 * k, 6 * k, 18, 14) + rosetteD(cx, cy, 44 * k, 4 * k, 14, 10);
  }
}

type FrameArt = { bands: string; corners: string; bg: string };
const cache = new Map<string, FrameArt>();
function frameArt(f: Family, W: number, H: number): FrameArt {
  const key = `${f}-${W}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const a = 11.5, b = W - 11.5, c = H - 11.5, g = 17.2;
  const made = {
    bands: side(f, g, a, W - g, a) + side(f, b, g, b, H - g) + side(f, W - g, c, g, c) + side(f, a, H - g, a, g),
    corners: [[a, a], [b, a], [a, c], [b, c]].map(([x, y]) => cornerD(f, x, y)).join(""),
    bg: W > H ? backD(f, W / 2, 112, 1) : backD(f, W / 2, 165, 0.93),
  };
  cache.set(key, made);
  return made;
}

/** The border for one family on a sheet of W x H mm, with the name plate in the top side. */
export function Frame({ family, W = 297, H = 210, plate }: { family: Family; W?: number; H?: number; plate?: string }) {
  const f = frameArt(family, W, H);
  const a = 11.5, pw = plate ? [...plate].reduce((w, x) => w + (/[A-Z]/.test(x) ? 2.9 : 2.05), 17) : 0, px = (W - pw) / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <path d={f.bg} fill="none" stroke={INK} strokeWidth="0.12" opacity={family === "person" ? 0.08 : 0.1} />
      <rect x="7" y="7" width={W - 14} height={H - 14} fill="none" stroke={INK} strokeWidth="0.6" />
      <path d={f.bands} fill="none" stroke="#5a616b" strokeWidth={family === "person" ? 0.22 : 0.24} strokeLinejoin="round" />
      <rect x="16" y="16" width={W - 32} height={H - 32} fill="none" stroke={INK} strokeWidth="0.35" />
      <rect x="17.4" y="17.4" width={W - 34.8} height={H - 34.8} fill="none" stroke={GO} strokeWidth="0.3" />
      {[[a, a], [W - a, a], [a, H - a], [W - a, H - a]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="#fff" stroke={INK} strokeWidth="0.35" />
      ))}
      <path d={f.corners} fill="none" stroke={INK} strokeWidth={family === "person" ? 0.18 : 0.26} strokeLinejoin="round" />
      {[[a, a], [W - a, a], [a, H - a], [W - a, H - a]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1" fill={GO} />
      ))}
      {plate && (
        <g>
          <rect x={px} y="6.1" width={pw} height="10.8" rx="1.8" fill="#fff" stroke={INK} strokeWidth="0.55" />
          <rect x={px + 1} y="7.1" width={pw - 2} height="8.8" rx="1.1" fill="none" stroke={GO} strokeWidth="0.3" />
          {[px + 4.2, px + pw - 4.2].map((x) => (
            <g key={x}>
              <circle cx={x} cy="11.5" r="0.95" fill="#fff" stroke={INK} strokeWidth="0.3" />
              <path d={`M${x - 0.5} 12l1-1`} stroke={INK} strokeWidth="0.3" />
            </g>
          ))}
          <text x={W / 2} y="12.95" textAnchor="middle" fontSize="4.1" fontWeight="600" fill={INK} style={{ fontFamily: "var(--font-sans)" }}>
            {plate}
          </text>
        </g>
      )}
    </svg>
  );
}

/* ---------- drawings, in the same line work as the robot arm ---------- */

const line = { stroke: INK, strokeWidth: 1.9, strokeLinejoin: "round", strokeLinecap: "round", fill: "#fff" } as const;
const thin = { stroke: MID, strokeWidth: 1.05, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;

/** A college building: steps, columns, pediment with a gear, two wings and a flag. */
function Campus({ style }: { style?: CSSProperties }) {
  const cols = [127, 158, 189, 220, 251];
  const win = (x: number, y: number) => (
    <g key={`${x}${y}`}>
      <path d={`M${x} ${y + 30}V${y + 8}a8 8 0 0 1 16 0v22Z`} {...line} strokeWidth="1.4" />
      <path d={`M${x + 8} ${y}v30M${x} ${y + 14}h16`} {...thin} />
    </g>
  );
  return (
    <svg viewBox="0 0 400 262" style={style} aria-hidden="true">
      <path d="M200 62V14" {...line} />
      <path d="M200 17c12-7 22 7 34 0v19c-12 7-22-7-34 0Z" {...line} />
      <circle cx="200" cy="11" r="5.4" fill={GO} />
      {/* wings */}
      <path d="M22 132h92v96H22ZM286 132h92v96h-92Z" {...line} />
      <path d="M16 122h98v10H16ZM286 122h98v10h-98Z" {...line} />
      <path d="M22 182h92M286 182h92" {...thin} />
      {[34, 60, 86].map((x) => win(x, 142))}
      {[298, 324, 350].map((x) => win(x, 142))}
      {[34, 60, 86].map((x) => win(x, 190))}
      {[298, 324, 350].map((x) => win(x, 190))}
      {/* pediment */}
      <path d="M100 112 200 58l100 54Z" {...line} />
      <path d="M122 106 200 65l78 41Z" {...thin} />
      <path d={dOf(gearPts(200, 91, 8.4, 10, 2.6))} {...line} strokeWidth="1.3" />
      <circle cx="200" cy="91" r="3.2" fill="none" stroke={INK} strokeWidth="1.3" />
      <path d="M104 112h192v13H104Z" {...line} />
      <path d="M108 118.500h184" {...thin} />
      {/* columns */}
      <path d="M112 125h176v91H112Z" {...line} />
      <path d="M184 216v-58a16 16 0 0 1 32 0v58Z" {...line} strokeWidth="1.5" />
      <path d="M200 143v73M211 180v6" {...thin} />
      {cols.filter((x) => x !== 189).map((x) => (
        <g key={x}>
          <path d={`M${x} 132h22v84h-22Z`} {...line} />
          <path d={`M${x - 3} 125h28v7h-28ZM${x - 3} 209h28v7h-28Z`} {...line} />
          <path d={`M${x + 7} 136v69M${x + 15} 136v69`} {...thin} />
        </g>
      ))}
      {/* steps */}
      <path d="M100 216h200v8H100ZM90 224h220v9H90ZM80 233h240v10H80Z" {...line} />
      <path d="M8 243h384" {...line} />
      <path d="M20 250h360" {...thin} />
    </svg>
  );
}

/** A factory bay: saw-tooth roof, chimney, and a robot working over the line. */
function Factory({ style }: { style?: CSSProperties }) {
  const box = (x: number, w: number, h: number) => (
    <g key={x}>
      <path d={`M${x} ${205 - h}h${w}v${h}h-${w}Z`} {...line} />
      <path d={`M${x + w * 0.36} ${205 - h}v${h * 0.42}h${w * 0.28}v-${h * 0.42}`} {...thin} />
    </g>
  );
  return (
    <svg viewBox="0 0 400 262" style={style} aria-hidden="true">
      {/* chimney */}
      <path d="M338 92V26h26v66" {...line} />
      <path d="M333 18h36v9h-36Z" {...line} />
      <path d="M338 40h26M338 47h26" {...thin} />
      <circle cx="351" cy="9.500" r="5.4" fill={GO} />
      {/* roof and walls */}
      <path d="M22 94V62l76-34v34l76-34v34l76-34v34l76-34v66Z" {...line} />
      {[98, 174, 250, 326].map((x) => (
        <path key={x} d={`M${x - 8} 41v44M${x - 24} 48v37M${x - 40} 55v30`} {...thin} />
      ))}
      <path d="M22 94h356v149H22Z" {...line} />
      <path d="M22 106h356" {...thin} />
      {/* gantry hooks and lamps */}
      <path d="M232 106v16M318 106v16" {...thin} />
      <path d="M220 130a12 9 0 0 1 24 0ZM306 130a12 9 0 0 1 24 0Z" {...line} strokeWidth="1.4" />
      {/* the line */}
      <path d="M152 205h214a12 12 0 0 1 0 24H152a12 12 0 0 1 0-24Z" {...line} />
      {[153, 188, 223, 259, 295, 330, 365].map((x) => (
        <g key={x}>
          <circle cx={x} cy="217" r="7.2" {...line} strokeWidth="1.4" />
          <circle cx={x} cy="217" r="1.6" fill={INK} />
        </g>
      ))}
      <path d="M176 229v14M258 229v14M340 229v14" {...line} />
      {box(222, 40, 34)}
      {box(284, 32, 26)}
      {box(332, 32, 40)}
      {/* the robot, the same arm as on every GRAAS document */}
      {box(149, 30, 20)}
      <svg x="26" y="107.600" width="150" height="137.100">
        <RobotArm sw={4.4} />
      </svg>
      <path d="M4 243h392" {...line} />
      <path d="M18 250h364" {...thin} />
    </svg>
  );
}

const person = (x: number, y: number, k: number, key: string | number, badge = false) => (
  <g key={key} transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-17 23v-5c0-11 8-18 17-18s17 7 17 18v5Z" {...line} strokeWidth={1.7 / k} />
    <circle cx="0" cy="-11" r="9.500" {...line} strokeWidth={1.7 / k} />
    {badge && (
      <>
        <path d="M-6 1.500 0 10l6-8.500" fill="none" stroke={INK} strokeWidth={1.4 / k} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx="0" cy="14" r="3.1" fill={GO} />
      </>
    )}
  </g>
);

const hexD = (x: number, y: number, r: number) => dOf(ring(x, y, r, 6, Math.PI / 6));
const SIX = Array.from({ length: 6 }, (_, i) => Math.PI / 6 + (i * Math.PI) / 3);

/** A chapter: GRAAS in the middle, the things a chapter does around it, all joined. */
function Network({ style }: { style?: CSSProperties }) {
  const R = 93, at = SIX.map((a): Pt => [200 + R * 1.12 * Math.cos(a), 131 + R * 0.92 * Math.sin(a)]);
  const icon = [
    // clockwise from the lower right: workshop gear, people, book, idea, chip, cap
    <g key="g"><path d={dOf(gearPts(0, 0, 10, 9, 3.6))} {...line} strokeWidth="1.5" /><circle r="4" {...line} strokeWidth="1.5" /></g>,
    <g key="p">{person(-7.5, 1, 0.62, "a")}{person(7.5, 3, 0.62, "b")}</g>,
    <g key="b"><path d="M0-8c-5-4-11-4-16-3v19c5-1 11-1 16 3 5-4 11-4 16-3v-19c-5-1-11-1-16 3Z" {...line} strokeWidth="1.5" /><path d="M0-8v19M-11-5h6M-11 0h6M5-5h6M5 0h6" {...thin} /></g>,
    <g key="i"><path d="M-5 8c0-5-6-7-6-14a11 11 0 0 1 22 0c0 7-6 9-6 14Z" {...line} strokeWidth="1.5" /><path d="M-4.500 12h9M-3 16h6M0 7V-1l-4-4M0-1l4-4" {...thin} stroke={INK} strokeWidth="1.3" /></g>,
    <g key="c"><path d="M-9-9H9V9H-9Z" {...line} strokeWidth="1.5" /><path d="M-4-4h8v8h-8Z" {...thin} stroke={INK} /><path d="M-5-9v-5M0-9v-5M5-9v-5M-5 9v5M0 9v5M5 9v5M-9-5h-5M-9 0h-5M-9 5h-5M9-5h5M9 0h5M9 5h5" {...thin} stroke={INK} strokeWidth="1.3" /></g>,
    <g key="h"><path d="M-9-1v9c5 5 13 5 18 0v-9" {...line} strokeWidth="1.5" /><path d="m0-11 18 8L0 5-18-3Z" {...line} strokeWidth="1.5" /><path d="M18-3v11" {...thin} stroke={INK} strokeWidth="1.5" /></g>,
  ];
  return (
    <svg viewBox="0 0 400 262" style={style} aria-hidden="true">
      <path d={`M${at.map(([x, y]) => `${n2(x)} ${n2(y)}`).join("L")}Z`} {...thin} strokeWidth="1.4" />
      {at.map(([x, y]) => (
        <g key={x + y}>
          <path d={`M200 131 ${n2(x)} ${n2(y)}`} {...line} />
          <circle cx={200 + (x - 200) * 0.53} cy={131 + (y - 131) * 0.53} r="3.4" {...line} strokeWidth="1.4" />
        </g>
      ))}
      {at.map(([x, y], i) => (
        <g key={i}>
          <path d={hexD(x, y, 33)} {...line} />
          <path d={hexD(x, y, 28.500)} {...thin} />
          <g transform={`translate(${n2(x)} ${n2(y)})`}>{icon[i]}</g>
        </g>
      ))}
      <path d={hexD(200, 131, 48)} {...line} strokeWidth="2.4" />
      <path d={hexD(200, 131, 42.500)} fill="none" stroke={GO} strokeWidth="1.3" />
      <svg x="175" y="106" width="50" height="45" viewBox="80 38 382 340">
        <LogoShapes />
      </svg>
    </svg>
  );
}

/** A coordinator: one person leading, students joined around. */
function Lead({ style }: { style?: CSSProperties }) {
  const a6 = Array.from({ length: 7 }, (_, i) => Math.PI * (1.02 + (i * 0.96) / 6));
  const at = a6.map((a): Pt => [200 + 142 * Math.cos(a), 176 + 136 * Math.sin(a)]);
  return (
    <svg viewBox="0 0 400 262" style={style} aria-hidden="true">
      <path d={`M${at.map(([x, y]) => `${n2(x)} ${n2(y)}`).join("L")}`} {...thin} strokeWidth="1.4" />
      {at.map(([x, y]) => (
        <path key={x} d={`M200 170 ${n2(x)} ${n2(y)}`} {...line} strokeWidth="1.5" />
      ))}
      {at.map(([x, y], i) => (
        <g key={i}>
          <path d={hexD(x, y, 27)} {...line} />
          {person(x, y + 1.500, 0.66, `s${i}`)}
        </g>
      ))}
      <path d={hexD(200, 172, 62)} {...line} strokeWidth="2.4" />
      <path d={hexD(200, 172, 56)} fill="none" stroke={GO} strokeWidth="1.3" />
      {person(200, 170, 1.42, "lead", true)}
      <path d="M60 248h280" {...line} />
      <path d="M78 255h244" {...thin} />
    </svg>
  );
}

/** A GRAAS event: the screen, the speaker's desk and the first row. */
function Stage({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 400 262" style={style} aria-hidden="true">
      <path d="M96 22h214v128H96Z" {...line} strokeWidth="2.2" />
      <path d="M103 29h200v114H103Z" {...thin} />
      <path d="M88 14h230v9H88Z" {...line} />
      <svg x="216" y="46" width="74" height="66" viewBox="80 38 382 340">
        <LogoShapes />
      </svg>
      <path d="M120 54h70M120 68h56M120 82h64M120 96h40" {...thin} strokeWidth="2.2" />
      <path d="M203 150v18" {...line} />
      {/* desk with microphone */}
      <path d="M40 152h62l-8 64H48Z" {...line} />
      <path d="M34 144h74v9H34Z" {...line} />
      <path d={dOf(gearPts(71, 184, 9, 10, 2.8))} {...line} strokeWidth="1.4" />
      <circle cx="71" cy="184" r="3.4" {...line} strokeWidth="1.4" />
      <path d="M71 144v-14c0-9 8-12 14-14" {...line} fill="none" />
      <circle cx="88" cy="114" r="5.600" fill={GO} stroke={INK} strokeWidth="1.4" />
      <path d="M20 216h360v10H20Z" {...line} />
      {[150, 198, 246, 294, 342].map((x, i) => person(x, 222, 1.02, `r${i}`))}
      <path d="M8 246h384" {...line} />
      <path d="M22 253h356" {...thin} />
    </svg>
  );
}

/** A quiz: the answer sheet, ticks and a pencil. */
function QuizArt({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 400 262" style={style} aria-hidden="true">
      <path d="M112 34h164v210H112Z" {...line} strokeWidth="2.2" />
      <path d="M121 43h146v192H121Z" {...thin} />
      <path d="M164 24h60v20h-60Z" {...line} />
      <circle cx="194" cy="24" r="10" {...line} />
      <circle cx="194" cy="24" r="3.400" fill={GO} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(0 ${i * 42})`}>
          <path d="M134 64h22v22h-22Z" {...line} />
          <path d="m139 75 5 6 9-12" fill="none" stroke={i === 3 ? MID : GO} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d={`M170 70h${[78, 62, 72, 52][i]}M170 80h${[50, 76, 44, 70][i]}`} {...thin} strokeWidth="2" />
        </g>
      ))}
      <g transform="rotate(32 316 160)">
        <path d="M304 66h24v130h-24Z" {...line} />
        <path d="M312 66v130M320 66v130" {...thin} />
        <path d="M304 196l12 30 12-30Z" {...line} />
        <path d="M312 216l4 10 4-10Z" fill={INK} />
        <path d="M304 66v-14h24v14Z" {...line} />
      </g>
      <path d="M52 246h296" {...line} />
      <path d="M68 253h264" {...thin} />
    </svg>
  );
}

/** The Skill Series: five parts, one step each. */
function Steps({ style }: { style?: CSSProperties }) {
  const h = [38, 70, 102, 134, 166];
  return (
    <svg viewBox="0 0 400 262" style={style} aria-hidden="true">
      {h.map((v, i) => {
        const x = 34 + i * 64, y = 243 - v, cy = y + 24;
        return (
          <g key={i}>
            <path d={`M${x} ${y}h64v${v}h-64Z`} {...line} />
            <path d={`M${x} ${y + 8}h64`} {...thin} />
            <circle cx={x + 32} cy={cy} r="9.500" {...line} strokeWidth="1.400" />
            <path d={`m${x + 27.500} ${cy} 3.500 4 6-8`} fill="none" stroke={GO} strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      })}
      <path d="M322 77V20" {...line} />
      <path d="M322 24c12-6 20 6 32 0v20c-12 6-20-6-32 0Z" {...line} />
      <circle cx="322" cy="17" r="5" fill={GO} />
      <path d="M14 243h372" {...line} />
      <path d="M28 250h344" {...thin} />
    </svg>
  );
}

/** The Robo Lab at engineering level: a two-link arm on a bench, and a screen with the curve of a move that settles on its target. */
function Bench({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 400 262" style={style} aria-hidden="true">
      <path d="M222 92h150a8 8 0 0 1 8 8v96a8 8 0 0 1-8 8H222a8 8 0 0 1-8-8v-96a8 8 0 0 1 8-8Z" {...line} />
      <path d="M284 204l-5 26h36l-5-26M264 230h66" {...line} />
      <path d="M232 106v80h130" {...thin} strokeWidth="1.400" />
      <path d="M232 132h130" stroke={GO} strokeWidth="1.500" strokeDasharray="5 4" fill="none" />
      <path d="M232 186c14-2 18-70 32-70s16 24 28 24 13-10 24-10 13 2 46 2" {...line} fill="none" strokeWidth="2.200" />
      <path d="M52 230l9-30h50l9 30Z" {...line} />
      <path d="M78 186 60 104l22-5 18 82Z" {...line} />
      <path d="M66 92 150 64l6 16-84 28Z" {...line} />
      <circle cx="88" cy="192" r="15" {...line} />
      <circle cx="88" cy="192" r="5" {...thin} />
      <circle cx="70" cy="101" r="12.500" {...line} />
      <circle cx="70" cy="101" r="4" {...thin} />
      <path d="M152 66l12-4 4 18-11 4M166 64l14 4M170 78l13-2M180 68v6M183 76v6" {...line} fill="none" />
      <path d="M168 196h30v34h-30Z" {...line} />
      <path d="M168 206h30" {...thin} />
      <circle cx="183" cy="218" r="5" fill={GO} />
      <path d="M14 230h372" {...line} />
      <path d="M14 238h372" {...thin} />
      <path d="M40 238v18M360 238v18" {...line} />
    </svg>
  );
}

/** A trophy cup between two laurel branches, with the same leaves as the border of an award. */
function Laurel({ style }: { style?: CSSProperties }) {
  // One branch on a circle around the cup; the other is its mirror image.
  const R = 100, cx = 200, cy = 128, deg = Math.PI / 180;
  const on = (t: number, r = R): Pt => [cx - r * Math.cos(t), cy + r * Math.sin(t)];
  const leaf = (t: number, lean: number, len: number): Pt[] => {
    const [x, y] = on(t), dir = Math.atan2(-Math.cos(t), -Math.sin(t)) + lean; // along the branch, upwards
    const edge = (w: number) => Array.from({ length: 13 }, (_, i): Pt => { const u = i / 12, o = w * Math.sin(Math.PI * Math.pow(u, 0.85)); return [x + Math.cos(dir) * len * u - Math.sin(dir) * o, y + Math.sin(dir) * len * u + Math.cos(dir) * o]; });
    return [...edge(7.5), ...edge(-7.5).reverse()];
  };
  const steps = Array.from({ length: 7 }, (_, i) => (74 - i * 18.5) * deg);
  const branch = (
    <>
      <path d={`M${Array.from({ length: 24 }, (_, i) => on((84 - i * 5.6) * deg)).map(([x, y]) => `${n2(x)} ${n2(y)}`).join("L")}`} {...line} fill="none" />
      {steps.map((t) => (
        <g key={t}>
          <path d={dOf(leaf(t, 0.62, 33))} {...line} strokeWidth="1.6" />
          <path d={dOf(leaf(t, -0.62, 33))} {...line} strokeWidth="1.6" />
        </g>
      ))}
      <path d={dOf(leaf(-45 * deg, 0, 34))} {...line} strokeWidth="1.6" />
    </>
  );
  return (
    <svg viewBox="50 0 300 262" style={style} aria-hidden="true">
      {branch}
      <g transform="translate(400 0) scale(-1 1)">{branch}</g>
      <path d="M163 76h-19c0 25 8 38 25 40M237 76h19c0 25-8 38-25 40" {...line} strokeWidth="2.2" fill="none" />
      <path d="M161 64h78v34c0 27-17 44-39 44s-39-17-39-44Z" {...line} strokeWidth="2.2" />
      <path d="M156 57h88v8h-88Z" {...line} />
      <path d="M194 142h12v17h-12Z" {...line} />
      <path d="M179 171c0-8 9-12 21-12s21 4 21 12Z" {...line} />
      <path d="M170 171h60v17h-60Z" {...line} />
      <path d="M180 179.500h40" {...thin} />
      <path d={dOf(Array.from({ length: 10 }, (_, i) => -Math.PI / 2 + (i * Math.PI) / 5).map((a, i): Pt => [200 + (i % 2 ? 7 : 17) * Math.cos(a), 99 + (i % 2 ? 7 : 17) * Math.sin(a)]))} fill="none" stroke={GO} strokeWidth="2.200" strokeLinejoin="round" />
    </svg>
  );
}

/** The drawing in the bottom left corner. `u` turns millimetres into the sheet's own units, `k` is the size. */
export function Drawing({ art, u = mu, k = 1, left, bottom }: { art: Art; u?: (n: number) => string; k?: number; left: number; bottom: number }) {
  const st = (w: number, dx = 0, dy = 0): CSSProperties => ({ position: "absolute", left: u(left + dx * k), bottom: u(bottom + dy * k), width: u(w * k), height: "auto" });
  switch (art) {
    case "campus": return <Campus style={st(84, 0.5, -1.2)} />;
    case "factory": return <Factory style={st(82, 0.5, -1.2)} />;
    case "network": return <Network style={st(84, -2, 0)} />;
    case "lead": return <Lead style={st(82, -1, -0.4)} />;
    case "stage": return <Stage style={st(80, 0.5, -1)} />;
    case "quiz": return <QuizArt style={st(76, 0, -1)} />;
    case "steps": return <Steps style={st(76, 1, -1.2)} />;
    case "bench": return <Bench style={st(76, 1, -1.2)} />;
    case "laurel": return <Laurel style={st(66, 5, -1)} />;
    default: return <RobotArm sw={1.9} style={st(62)} />;
  }
}

/* ---------- the shared sheet: A4 landscape, 297 x 210 mm ---------- */

const small = { fontSize: mu(2.35), color: "#5a616b" } as const;
const hair = `${mu(0.25)} solid #e2e4e9`;

/** The record box: one wide fact, then either two short ones beside each other or one more on a line of its own. */
export function Record({ rows }: { rows: [string, string | null | undefined][] }) {
  const [first, ...rest] = rows.filter((r): r is [string, string] => !!r[1]);
  const wide = rest.some(([, v]) => v.length > 13);
  const pad = `${mu(1.6)} ${mu(2.4)}`;
  return (
    <div className="absolute bg-white text-left" style={{ left: mu(25), top: mu(25), width: mu(54), border: `${mu(0.3)} solid ${INK}` }}>
      <div style={{ padding: pad, borderBottom: rest.length ? hair : undefined }}>
        <p style={small}>{first[0]}</p>
        <p className="readout font-medium" style={{ fontSize: mu(first[1].length > 19 ? 3 : 3.4) }}>{first[1]}</p>
      </div>
      {rest.length > 0 && (
        <div className={wide || rest.length === 1 ? "" : "grid grid-cols-2"}>
          {rest.map(([k, v], i) => (
            <div key={k} style={{ padding: pad, borderLeft: !wide && i ? hair : undefined, borderTop: wide && i ? hair : undefined }}>
              <p style={small}>{k}</p>
              <p className="readout font-medium" style={{ fontSize: mu(3.05) }}>{v}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export type SheetProps = {
  id: string;
  family: Family;
  art: Art;
  plate: string;
  seal: string;
  heading: string;
  intro?: string;
  name: string;
  children: ReactNode;
  facts?: (string | null | undefined | false)[];
  record: [string, string | null | undefined][];
  corner?: ReactNode;
  url: string;
  hint: string;
  foot: string;
  /** The sentence is long: slightly smaller letters, so it stays clear of the drawing. */
  dense?: boolean;
};

/** Every formal certificate is this sheet; the family decides how it looks, the caller decides what it says. */
export function Sheet({ id, family, art, plate, seal, heading, intro = "This is to certify that", name, children, facts = [], record, corner, url, hint, foot, dense = false }: SheetProps) {
  const list = facts.filter((x): x is string => !!x);
  const size = name.length > 62 || (dense && name.length > 46) ? 6.4 : name.length > 46 ? 7.4 : name.length > 34 ? 8.8 : 11;
  return (
    <div className="overflow-x-auto pb-2">
      {/* Only while the certificate is on screen: print it on A4 landscape, edge to edge. */}
      <style>{"@media print { @page { size: A4 landscape; margin: 0; } }"}</style>
      <div className="print-area print-cert min-w-[720px]" data-pdf={`GRAAS ${heading} ${name}`}>
        <div style={{ containerType: "inline-size" }}>
          <div className="cert-sheet relative aspect-[297/210] w-full overflow-hidden bg-white text-ink shadow-[var(--shadow-card)] ring-1 ring-line">
            <Frame family={family} plate={plate} />
            <Drawing art={art} left={21} bottom={19.6} />
            <Record rows={record} />
            {corner}

            {/* the Society */}
            <div className="absolute inset-x-0 text-center" style={{ top: mu(24) }}>
              <Lockup u={mu} scale={1.45} />
              <div className="flex items-center justify-center" style={{ gap: mu(2), marginTop: mu(3.6) }}>
                <span style={{ width: mu(24), height: mu(0.25), background: "#b7babf" }} />
                <span className="rounded-full bg-go" style={{ width: mu(1.8), height: mu(1.8) }} />
                <span style={{ width: mu(24), height: mu(0.25), background: "#b7babf" }} />
              </div>
            </div>

            {/* the statement */}
            <div className="absolute inset-x-0 text-center" style={{ top: mu(59), fontFamily: SERIF }}>
              <h2 className="mx-auto font-semibold" style={{ fontSize: mu(heading.length > 40 ? 8.6 : heading.length > 30 ? 10.6 : 12.5), letterSpacing: "-0.01em", lineHeight: 1.04, maxWidth: mu(heading.length > 40 ? 175 : 225), textWrap: "balance" }}>
                {heading}
              </h2>
              <p className="italic text-ink2" style={{ fontSize: mu(4.6), marginTop: mu(6) }}>
                {intro}
              </p>
              <p className="mx-auto font-semibold" style={{ fontSize: mu(size), marginTop: mu(2.8), lineHeight: 1.08, maxWidth: mu(215), textWrap: "balance" }}>
                {name}
              </p>
              <div className="mx-auto bg-ink" style={{ width: mu(150), height: mu(0.3), marginTop: mu(3) }} />
              <p className="mx-auto text-ink2" style={{ fontSize: mu(dense ? 3.9 : 4.4), lineHeight: dense ? 1.42 : 1.48, width: mu(dense ? 208 : 190), marginTop: mu(dense ? 3.4 : 4), textWrap: "balance" }}>
                {children}
              </p>
              {list.length > 0 && (
                <p className="mx-auto flex flex-wrap items-center justify-center font-medium" style={{ fontFamily: "var(--font-sans)", fontSize: mu(list.join("").length > 110 ? 3.1 : 3.5), marginTop: mu(3), columnGap: mu(2.4), maxWidth: mu(222) }}>
                  {list.map((d, i) => (
                    <span key={d} className="contents">
                      {i > 0 && <span className="inline-block rounded-full bg-go" style={{ width: mu(1.3), height: mu(1.3) }} />}
                      <span>{d}</span>
                    </span>
                  ))}
                </p>
              )}
            </div>

            <div className="absolute inset-x-0 text-center" style={{ bottom: mu(20) }}>
              <Seal id={`seal-${id}`} word={seal} style={{ width: mu(36), height: mu(36), display: "block", margin: "0 auto" }} />
              <p className="mx-auto text-slate7" style={{ fontSize: mu(2.5), marginTop: mu(1.2) }}>
                {foot}
              </p>
            </div>

            <div className="absolute flex items-end" style={{ right: mu(25), bottom: mu(24), gap: mu(3) }}>
              <div className="text-right" style={{ paddingBottom: mu(0.6) }}>
                <p className="font-semibold" style={{ fontSize: mu(3) }}>
                  Scan to verify
                </p>
                <p style={{ ...small, marginTop: mu(0.6) }}>
                  or enter the {hint} at
                  <br />
                  graas.org.in/verify
                </p>
              </div>
              <Qr value={url} size={240} style={{ width: mu(25), height: mu(25), display: "block", border: hair }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
