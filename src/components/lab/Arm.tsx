"use client";

import { useRef, useState } from "react";
import type { RobotCfg } from "@/lib/lab";
import type { LabPack } from "@/lib/lab-lang/en";
import Robot from "./Robot";
import { Tip, play } from "./kit";
import { useT } from "./lang";

/** Series 5. A two-joint arm. Move the joints with the sliders, or drag the gripper and the arm follows. */

const BASE = { x: 300, y: 312 }, A = 138, B = 122, FLOOR = 340;
const rad = (d: number) => (d * Math.PI) / 180;
const hand = (s: number, e: number) => ({ x: BASE.x + A * Math.sin(rad(s)) + B * Math.sin(rad(s + e)), y: BASE.y - A * Math.cos(rad(s)) - B * Math.cos(rad(s + e)) });
const elbow = (s: number) => ({ x: BASE.x + A * Math.sin(rad(s)), y: BASE.y - A * Math.cos(rad(s)) });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Inverse kinematics: the joint angles that bring the gripper to (x, y), with the elbow kept up. */
function reach(x: number, y: number) {
  const dx = x - BASE.x, dy = BASE.y - y, d = clamp(Math.hypot(dx, dy), Math.abs(A - B) + 14, A + B - 1);
  const dir = (Math.atan2(dx, dy) * 180) / Math.PI;
  const inA = (Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1)) * 180) / Math.PI;
  const bend = 180 - (Math.acos(clamp((A * A + B * B - d * d) / (2 * A * B), -1, 1)) * 180) / Math.PI;
  const left = dx < 0;
  return { s: clamp(Math.round(left ? dir + inA : dir - inA), -90, 90), e: clamp(Math.round(left ? -bend : bend), -150, 150) };
}
// Medicines, books and seeds, in the order of the words in the language files.
const BOXES = [
  { from: 78, to: 452, color: "#2b7fff" },
  { from: 130, to: 500, color: "#f2559c" },
  { from: 182, to: 548, color: "#02ae3e" },
];
const W = 40;
const TOP = FLOOR - W; // the gripper holds a box at the middle of its top side

export default function Arm({ cfg, onDone }: { cfg: RobotCfg | null; onDone: () => void }) {
  const { t: words } = useT(), w = words.arm;
  const [j, setJ] = useState({ s: -20, e: 70 });
  const [i, setI] = useState(0); // which box is next
  const [held, setHeld] = useState(false);
  const [tip, setTip] = useState<{ tone: "info" | "good" | "oops"; say: (w: LabPack["arm"]) => string }>({ tone: "info", say: (x) => x.intro });
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const h = hand(j.s, j.e), e = elbow(j.s);
  const done = i >= BOXES.length;
  const box = BOXES[i];
  const goal = done ? null : { x: held ? box.to : box.from, y: TOP };
  const dist = goal ? Math.hypot(h.x - goal.x, h.y - goal.y) : 999;
  const near = dist < 22;

  const move = (n: { s: number; e: number }) => {
    const p = hand(n.s, n.e);
    if (p.y > TOP + 8) return; // never through the floor
    setJ(n);
  };
  const follow = (ev: React.PointerEvent) => {
    if (!dragging.current || !svg.current) return;
    const b = svg.current.getBoundingClientRect();
    move(reach(((ev.clientX - b.left) / b.width) * 620, Math.min(TOP, ((ev.clientY - b.top) / b.height) * 372)));
  };
  function grip() {
    if (!goal) return;
    if (!near) {
      play("oops");
      return setTip({ tone: "oops", say: held ? (x) => x.notPlace : (x) => x.notBox });
    }
    play("snap");
    if (!held) {
      setHeld(true);
      setTip({ tone: "good", say: (x) => x.got[i] });
    } else {
      setHeld(false);
      setI(i + 1);
      if (i + 1 === BOXES.length) {
        play("win");
        setTip({ tone: "good", say: (x) => x.done });
      } else setTip({ tone: "good", say: (x) => x.placed[i] });
    }
  }
  const limb = (a: { x: number; y: number }, b: { x: number; y: number }, w: number) => (
    <>
      <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="#000e21" strokeWidth={w + 8} strokeLinecap="round" />
      <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="#fff" strokeWidth={w} strokeLinecap="round" />
    </>
  );
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xl font-bold">{w.title}</h3>
        <p className="readout text-sm text-ink2">
          {w.loaded(Math.min(i, 3), BOXES.length)}
        </p>
      </div>
      <div className="lab-blueprint mx-auto w-full overflow-hidden rounded-3xl" style={{ maxWidth: "min(52rem, 96svh)" }}>
        <svg ref={svg} viewBox="0 0 620 372" className="block w-full touch-none select-none" onPointerMove={follow} onPointerUp={() => (dragging.current = false)} onPointerCancel={() => (dragging.current = false)} role="img" aria-label={w.picture}>
          <rect x="0" y={FLOOR} width="620" height="32" fill="#5a616b" />
          <path d="M0 340H620" stroke="#000e21" strokeWidth="4" />
          <rect x="422" y="332" width="156" height="12" rx="3" fill="#c98a4a" stroke="#000e21" strokeWidth="3" />
          <text x="130" y="363" textAnchor="middle" fontSize="15" fontWeight="600" fill="#fff">{w.boxes}</text>
          <text x="500" y="363" textAnchor="middle" fontSize="15" fontWeight="600" fill="#fff">{w.pallet}</text>
          {BOXES.map((b, k) => {
            const inHand = k === i && held, placed = k < i;
            const x = inHand ? h.x : placed ? b.to : b.from, y = inHand ? h.y : TOP;
            return (
              <g key={k}>
                {k >= i && <rect x={b.to - W / 2} y={TOP} width={W} height={W} rx="5" fill="none" stroke={k === i ? "#000e21" : "#b7babf"} strokeWidth="2.5" strokeDasharray="6 5" />}
                <g transform={`translate(${x - W / 2} ${y})`}>
                  <rect width={W} height={W} rx="5" fill={b.color} stroke="#000e21" strokeWidth="3.5" />
                  <path d={`M${W / 2} 0v13M8 ${W - 10}h${W - 16}`} stroke="#fff" strokeWidth="4" strokeLinecap="round" />
                </g>
              </g>
            );
          })}
          {goal && <circle cx={goal.x} cy={goal.y} r="24" fill={near ? "#02ae3e" : "none"} fillOpacity="0.2" stroke={near ? "#02ae3e" : "#8e919a"} strokeWidth="3" strokeDasharray={near ? undefined : "5 5"} />}
          <path d={`M${BASE.x - 44} ${FLOOR}l14-34h60l14 34Z`} fill="#dfe3e8" stroke="#000e21" strokeWidth="4" strokeLinejoin="round" />
          {limb(BASE, e, 20)}
          {limb(e, h, 15)}
          <circle cx={BASE.x} cy={BASE.y} r="16" fill="#ffc53d" stroke="#000e21" strokeWidth="4" />
          <circle cx={e.x} cy={e.y} r="13" fill="#2b7fff" stroke="#000e21" strokeWidth="4" />
          <g transform={`translate(${h.x} ${h.y})`}>
            <path d={held ? "M-14 -16v18M14 -16v18M-14 -16h28" : "M-20 -14v16M20 -14v16M-20 -14h40"} fill="none" stroke="#000e21" strokeWidth="7" strokeLinecap="round" />
            <circle cy="-16" r="10" fill="#02ae3e" stroke="#000e21" strokeWidth="4" />
            {!done && (
              <circle
                data-hand=""
                cy="-8"
                r="40"
                fill="transparent"
                style={{ cursor: "grab" }}
                onPointerDown={(ev) => {
                  dragging.current = true;
                  svg.current?.setPointerCapture(ev.pointerId);
                }}
              />
            )}
          </g>
        </svg>
      </div>
      {done ? (
        <div className="flex items-center gap-4">
          <Robot cfg={cfg} alive dance className="w-20 shrink-0" />
          <Tip tone="good">{tip.say(w)}</Tip>
        </div>
      ) : (
        // The ring and the words always say the same.
        <Tip tone={near ? "good" : tip.tone}>{near ? (held ? w.nearPlace : w.nearBox) : tip.say(w)}</Tip>
      )}
      {done ? (
        <button type="button" className="btn btn-primary justify-self-start" onClick={onDone}>
          {words.ui.toQuiz}
        </button>
      ) : (
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="grid gap-2 font-semibold">
            <span className="flex items-center gap-2">
              <i className="h-4 w-4 rounded-full border-2 border-ink bg-sun" /> {w.shoulder} <span className="readout text-ink2">{j.s}°</span>
            </span>
            <input type="range" min={-90} max={90} value={j.s} onChange={(x) => move({ ...j, s: Number(x.target.value) })} className="lab-range" />
          </label>
          <label className="grid gap-2 font-semibold">
            <span className="flex items-center gap-2">
              <i className="h-4 w-4 rounded-full border-2 border-ink bg-[#2b7fff]" /> {w.elbow} <span className="readout text-ink2">{j.e}°</span>
            </span>
            <input type="range" min={-150} max={150} value={j.e} onChange={(x) => move({ ...j, e: Number(x.target.value) })} className="lab-range" />
          </label>
          <button type="button" className={`btn btn-primary ${near ? "lab-pulse" : ""}`} onClick={grip}>
            {held ? w.letGo : w.grab}
          </button>
        </div>
      )}
    </div>
  );
}
