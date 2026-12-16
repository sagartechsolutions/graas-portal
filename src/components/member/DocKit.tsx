"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { CSSProperties, ReactNode } from "react";
import { LogoMark, LogoShapes } from "@/components/site/Logo";
import { describe, initials, isIndividual, isSchoolStudent, usePhoto } from "./Details";

/* Parts shared by every printed GRAAS document: units, line art, the seal, the logo lockup, the photo and the
   member's details. MemberDocs.tsx holds the formal set; SchoolDocs.tsx holds the school students' own set. */

export const INK = "#000e21";
export const SERIF = '"IBM Plex Serif", Georgia, serif';
export const TYPE_NAME: Record<string, string> = { student: "Student Member", professional: "Professional Member", institution: "Institution Member", industry: "Industry Member" };

/* ---------- drawing helpers ---------- */

type P = { x: number; y: number };

/** Guilloche ring: phase-shifted wavy circles, like the fine line work on degrees and banknotes. */
export function rosetteD(cx: number, cy: number, R: number, amp: number, waves: number, lines: number, steps = 540) {
  let d = "";
  for (let k = 0; k < lines; k++) {
    const ph = ((k / lines) * Math.PI * 2) / waves;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const r = R + amp * Math.sin(waves * (t + ph));
      d += (i ? "L" : "M") + (cx + r * Math.cos(t)).toFixed(2) + " " + (cy + r * Math.sin(t)).toFixed(2);
    }
    d += "Z";
  }
  return d;
}

/** Guilloche band along a straight line: interlaced sine waves. */
export function bandD(x1: number, y1: number, x2: number, y2: number, half: number, period: number, lines: number) {
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const n = Math.max(1, Math.round(L / period)), per = L / n, steps = Math.ceil(L * 2);
  let d = "";
  for (let k = 0; k < lines; k++) {
    const ph = (k / lines) * Math.PI * 2;
    for (let i = 0; i <= steps; i++) {
      const s = (i / steps) * L, o = half * Math.sin((2 * Math.PI * s) / per + ph);
      d += (i ? "L" : "M") + (x1 + ux * s + nx * o).toFixed(2) + " " + (y1 + uy * s + ny * o).toFixed(2);
    }
  }
  return d;
}

let sealRing: string | null = null;
const sealRingD = () => (sealRing ??= rosetteD(50, 50, 45, 2.4, 36, 6, 720));

/** A six-axis industrial robot arm, side view, in fine line art. */
export function RobotArm({ stroke = INK, fill = "#ffffff", detail = "#8e919a", accent = "#02ae3e", sw = 2, style }: { stroke?: string; fill?: string; detail?: string; accent?: string; sw?: number; style?: CSSProperties }) {
  const arc = (c: P, r: number, a0: number, a1: number, n = 40) => Array.from({ length: n + 1 }, (_, i) => a0 + (a1 - a0) * (i / n)).map((a) => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }));
  const poly = (ps: P[]) => "M" + ps.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("L") + "Z";
  const link = (p1: P, r1: number, p2: P, r2: number) => {
    const dx = p2.x - p1.x, dy = p2.y - p1.y, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx), al = Math.acos((r1 - r2) / d);
    return poly([...arc(p2, r2, th - al, th + al), ...arc(p1, r1, th + al, th - al + 2 * Math.PI)]);
  };
  const off = (p1: P, p2: P, k: number, s: number) => {
    const dx = p2.x - p1.x, dy = p2.y - p1.y, d = Math.hypot(dx, dy);
    return { x: p1.x + dx * k - (dy / d) * s, y: p1.y + dy * k + (dx / d) * s };
  };
  const ln = (a: P, b: P, key: string, c = detail, w = sw * 0.55) => <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} strokeWidth={w} strokeLinecap="round" />;
  const S = { stroke, strokeWidth: sw, strokeLinejoin: "round" as const, fill };
  const J2 = { x: 122, y: 262 }, J3 = { x: 232, y: 118 }, J5 = { x: 352, y: 162 };
  const bolts = (c: P, r: number, n: number, br: number, key: string) =>
    Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2).map((a, i) => <circle key={key + i} cx={c.x + r * Math.cos(a)} cy={c.y + r * Math.sin(a)} r={br} fill={stroke} />);
  return (
    <svg viewBox="30 60 350 320" style={style} aria-hidden="true">
      <rect x="40" y="362" width="168" height="12" rx="3" {...S} />
      <circle cx="54" cy="368" r="2.6" fill={stroke} />
      <circle cx="194" cy="368" r="2.6" fill={stroke} />
      <path d="M64 362 L74 306 Q76 296 86 296 L158 296 Q168 296 170 306 L180 362 Z" {...S} />
      {ln({ x: 70, y: 334 }, { x: 174, y: 334 }, "b1")}
      {ln({ x: 72, y: 322 }, { x: 172, y: 322 }, "b2")}
      <rect x="52" y="240" width="34" height="42" rx="6" {...S} />
      {ln({ x: 60, y: 248 }, { x: 60, y: 274 }, "m1")}
      {ln({ x: 68, y: 248 }, { x: 68, y: 274 }, "m2")}
      <path d="M160 300 C 210 290, 250 210, 252 150" fill="none" stroke={detail} strokeWidth={sw * 1.1} strokeLinecap="round" />
      <path d={link(J2, 30, J3, 21)} {...S} />
      {ln(off(J2, J3, 0.22, -13), off(J2, J3, 0.86, -9), "l1")}
      {ln(off(J2, J3, 0.22, 13), off(J2, J3, 0.86, 9), "l2")}
      <circle cx={J2.x} cy={J2.y} r="44" {...S} />
      <circle cx={J2.x} cy={J2.y} r="30" fill="none" stroke={detail} strokeWidth={sw * 0.55} />
      {bolts(J2, 37, 8, 1.7, "s")}
      <circle cx={J2.x} cy={J2.y} r="11" {...S} />
      <circle cx={J2.x} cy={J2.y} r="3.4" fill={stroke} />
      <path d={link(J3, 24, { x: 196, y: 92 }, 16)} {...S} />
      <path d={link(J3, 22, J5, 13)} {...S} />
      {ln(off(J3, J5, 0.25, -9), off(J3, J5, 0.82, -6), "f1")}
      {ln(off(J3, J5, 0.55, -11), off(J3, J5, 0.55, 11), "f2")}
      <circle cx={J3.x} cy={J3.y} r="27" {...S} />
      <circle cx={J3.x} cy={J3.y} r="17" fill="none" stroke={detail} strokeWidth={sw * 0.55} />
      {bolts(J3, 22, 6, 1.4, "e")}
      <circle cx={J3.x} cy={J3.y} r="7" {...S} />
      <circle cx={J3.x} cy={J3.y} r="2.4" fill={stroke} />
      <circle cx={J5.x} cy={J5.y} r="16" {...S} />
      <circle cx={J5.x} cy={J5.y} r="5" fill={stroke} />
      <rect x={J5.x - 11} y={J5.y + 15} width="22" height="10" rx="2" {...S} />
      <rect x={J5.x - 17} y={J5.y + 25} width="34" height="14" rx="2.5" {...S} />
      {ln({ x: J5.x - 11, y: J5.y + 32 }, { x: J5.x + 11, y: J5.y + 32 }, "g1")}
      <path d={`M${J5.x - 15} ${J5.y + 39} h7 v20 l-3 5 h-4 Z`} {...S} />
      <path d={`M${J5.x + 15} ${J5.y + 39} h-7 v20 l3 5 h4 Z`} {...S} />
      <circle cx={J5.x} cy={J5.y + 55} r="6.5" fill={accent} />
    </svg>
  );
}

/** The round seal: guilloche edge, lettering, and the official GRAAS mark in the centre. */
export function Seal({ id, ring = true, word = "MEMBERSHIP", style }: { id: string; ring?: boolean; word?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" style={style} aria-hidden="true">
      <circle cx="50" cy="50" r="49" fill="#fff" />
      <path d={sealRingD()} fill="none" stroke={INK} strokeWidth={ring ? 0.22 : 0.3} />
      {ring ? (
        <>
          <circle cx="50" cy="50" r="41" fill="#fff" stroke={INK} strokeWidth="0.5" />
          <circle cx="50" cy="50" r="29.5" fill="#fff" stroke={INK} strokeWidth="0.9" />
          <defs>
            <path id={id} d="M50,50 m-35.2,0 a35.2,35.2 0 1,1 70.4,0 a35.2,35.2 0 1,1 -70.4,0" />
          </defs>
          <text fontSize="4.6" fontWeight="600" fill={INK} letterSpacing="0.83" style={{ fontFamily: "var(--font-sans)" }}>
            <textPath href={`#${id}`} startOffset="0" textLength="221" lengthAdjust="spacing">
              GLOBAL ROBOTICS AND AUTOMATION SOCIETY • {word} •
            </textPath>
          </text>
          <svg x="33" y="34" width="34" height="31" viewBox="80 38 382 340">
            <LogoShapes />
          </svg>
        </>
      ) : (
        <>
          <circle cx="50" cy="50" r="38" fill="#fff" stroke={INK} strokeWidth="1" />
          <svg x="28" y="29" width="44" height="40" viewBox="80 38 382 340">
            <LogoShapes />
          </svg>
        </>
      )}
    </svg>
  );
}

/** GRAAS mark and wordmark as on the website; `full` adds the Society's name underneath. */
export function Lockup({ u, scale, tone = "dark", full = true }: { u: (mm: number) => string; scale: number; tone?: "dark" | "light"; full?: boolean }) {
  return (
    <span className="inline-flex items-center" style={{ gap: u(2.5 * scale) }}>
      <LogoMark tone={tone} style={{ width: u(11.5 * scale), height: "auto", display: "block" }} />
      <span className="flex flex-col text-left leading-none">
        <span className="font-bold tracking-[0.04em]" style={{ fontSize: u(6 * scale), color: tone === "dark" ? INK : "#fff" }}>
          GRAAS
        </span>
        {full && (
          <span className="font-medium tracking-[0.025em]" style={{ fontSize: u(1.75 * scale), marginTop: u(1 * scale), color: tone === "dark" ? "#5a616b" : "rgba(255,255,255,.7)" }}>
            Global Robotics And Automation Society
          </span>
        )}
      </span>
    </span>
  );
}

export function Portrait({ url, name, org, style }: { url: string | null; name: string; org: boolean; style: CSSProperties }) {
  return (
    <div className="relative overflow-hidden bg-mist" style={style}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className={`block h-full w-full ${org ? "bg-white object-contain p-[7%]" : "object-cover"}`} />
      ) : (
        <span className="flex h-full w-full items-center justify-center font-semibold text-slate5">{initials(name)}</span>
      )}
    </div>
  );
}

/* ---------- shared data ---------- */

export type DocProps = { a: any; org?: any };

export function useDoc({ a }: DocProps) {
  const m = a.membership, p = a.profile;
  const audience: string = m.plan.audience;
  const isOrg = !isIndividual(audience);
  const title: string = (isOrg ? p.organisation || m.organisation || p.full_name : p.full_name) ?? "";
  const rows = describe(p, audience);
  const origin = typeof window === "undefined" ? "https://graas.org.in" : window.location.origin;
  const photo = usePhoto(p.id, p.photo_updated_at);
  const school = isSchoolStudent(m, p);
  const typeName = school ? "School Student Member" : (TYPE_NAME[audience] ?? `${m.plan.name} Member`);
  return { m, p, audience, isOrg, title, rows, photo, url: `${origin}/m/${m.member_no}`, typeName, school };
}

/* ---------- Member ID card (85.6 x 54 mm, landscape) ---------- */

export const cu = (mm: number) => `${((mm * 100) / 85.6).toFixed(3)}cqw`;

export function CardShell({ children }: { children: ReactNode }) {
  return (
    <div className="id-side w-full" style={{ containerType: "inline-size" }}>
      <div className="relative aspect-[85.6/54] w-full overflow-hidden bg-white text-ink shadow-[0_6px_20px_-8px_rgb(0_14_33/0.35)] ring-1 ring-line" style={{ borderRadius: cu(3) }}>
        {children}
      </div>
    </div>
  );
}

export const mu = (mm: number) => `${((mm * 100) / 297).toFixed(3)}cqw`;
export const pu = (mm: number) => `${((mm * 100) / 210).toFixed(3)}cqw`;
