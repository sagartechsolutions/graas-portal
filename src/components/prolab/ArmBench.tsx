"use client";

import { useState } from "react";
import { Hint, Now, Reading, Slider, Tasks, useHold, type BenchProps } from "./kit";

const L1 = 300, L2 = 250, rad = Math.PI / 180;
const fk = (a: number, b: number) => {
  const ex = L1 * Math.cos(a * rad), ey = L1 * Math.sin(a * rad);
  return { ex, ey, x: ex + L2 * Math.cos((a + b) * rad), y: ey + L2 * Math.sin((a + b) * rad) };
};
const toSeg = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay));
};
const SET = {
  college: { tol: 12, first: [340, 280], last: [300, 330], post: [250, 120], clear: 55 },
  professional: { tol: 6, first: [-260, 360], last: [-180, 330], post: [-40, 300], clear: 60 },
} as const;
const AX = 480, AY = 480;

export default function ArmBench({ level, color, tasks, onDone }: BenchProps) {
  const S = SET[level];
  const [a, setA] = useState(120);
  const [b, setB] = useState(-60);
  const [at, setAt] = useState(0);
  const [side, setSide] = useState(0);
  const p = fk(a, b);
  const [tx, ty] = at < 2 ? S.first : S.last;
  const dist = Math.hypot(p.x - tx, p.y - ty);
  const mySide = b > 0 ? 1 : -1;
  const hit = at === 2 && (toSeg(S.post[0], S.post[1], 0, 0, p.ex, p.ey) < S.clear || toSeg(S.post[0], S.post[1], p.ex, p.ey, p.x, p.y) < S.clear);
  const floor = p.ey < 0 || p.y < 0;
  const near = dist <= S.tol;
  const ok = at < 3 && near && !floor && !hit && (at !== 1 || mySide !== side);
  useHold(ok, at, () => {
    if (at === 0) setSide(mySide);
    setAt(at + 1);
    onDone(at + 1);
  });
  const X = (x: number) => AX + x * 0.8, Y = (y: number) => AY - y * 0.8;
  const tell = at >= 3 ? "All three tasks are done." : hit ? "The arm touches the post. Try the other elbow side, or come from above." : floor ? "The arm is below the floor." : near && at === 1 && mySide === side ? "That is the part, but with the same elbow side as before." : near ? "On the part. Hold it there." : `${Math.round(dist)} mm away from the part.`;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
      <div className="grid min-w-0 content-start gap-4">
        <Now tasks={tasks} at={at} />
        <svg viewBox="0 0 960 540" className="w-full rounded-2xl bg-mist" role="img" aria-label={`Robot arm. ${tell}`}>
          <defs>
            <pattern id="ab-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#e2e4e9" strokeWidth="1.5" /></pattern>
          </defs>
          <rect width="960" height="540" fill="url(#ab-grid)" />
          <path d={`M${X(-550)} ${Y(0)}A440 440 0 0 1 ${X(550)} ${Y(0)}`} fill="#fff" fillOpacity=".75" stroke={color} strokeWidth="2.5" strokeDasharray="10 9" />
          <path d={`M${X(-50)} ${Y(0)}A40 40 0 0 1 ${X(50)} ${Y(0)}`} fill="#f5f6f8" stroke={color} strokeWidth="2.5" strokeDasharray="10 9" />
          <text x="18" y="38" fontSize="24" fill="#4a515c">Dashed: longest reach</text>
          <rect x="0" y={AY} width="960" height="60" fill="#e2e4e9" />
          {at >= 2 && (
            <g>
              <circle cx={X(S.post[0])} cy={Y(S.post[1])} r={(S.clear - 18) * 0.8} fill="#b4231a" fillOpacity={hit ? 0.95 : 0.8} />
              <text x={X(S.post[0])} y={Y(S.post[1]) + 7} fontSize="27" fill="#fff" textAnchor="middle" fontWeight="600">Post</text>
            </g>
          )}
          <g>
            <circle cx={X(tx)} cy={Y(ty)} r="26" fill={near ? "#02ae3e" : "#ffc53d"} fillOpacity=".28" />
            <rect x={X(tx) - 13} y={Y(ty) - 13} width="26" height="26" rx="5" fill={near ? "#02ae3e" : "#ffc53d"} stroke="#000e21" strokeWidth="2.5" />
            <text x={X(tx)} y={Y(ty) - 34} fontSize="27" fill="#000e21" textAnchor="middle" fontWeight="600">Part</text>
          </g>
          <g strokeLinecap="round">
            <path d={`M${X(0)} ${Y(0)}L${X(p.ex)} ${Y(p.ey)}`} stroke="#000e21" strokeWidth="29" />
            <path d={`M${X(p.ex)} ${Y(p.ey)}L${X(p.x)} ${Y(p.y)}`} stroke={color} strokeWidth="23" />
          </g>
          <path d={`M${X(-70)} ${AY}h112l-18 -26h-76z`} fill="#000e21" />
          <circle cx={X(0)} cy={Y(0)} r="17" fill="#fff" stroke="#000e21" strokeWidth="5" />
          <circle cx={X(p.ex)} cy={Y(p.ey)} r="13" fill="#fff" stroke="#000e21" strokeWidth="5" />
          <g transform={`translate(${X(p.x)} ${Y(p.y)}) rotate(${-(a + b)})`} stroke="#000e21" strokeWidth="6" strokeLinecap="round" fill="none">
            <path d="M0 -15V15M0 -15H20M0 15H20" />
          </g>
        </svg>
        <p role="status" className={`rounded-xl px-4 py-3 font-medium ${at >= 3 || (near && !hit && !floor) ? "bg-go-soft" : hit || floor ? "bg-[#fff1ef] text-[#8f1a11]" : "bg-mist"}`}>{tell}</p>
        <Slider label="Base angle" value={a} set={setA} min={0} max={180} step={level === "college" ? 1 : 0.5} unit="°" color={color} off={at >= 3} />
        <Slider label="Elbow angle" value={b} set={setB} min={-150} max={150} step={level === "college" ? 1 : 0.5} unit="°" color={color} off={at >= 3} />
      </div>
      <Tasks tasks={tasks} at={at}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Reading label="Gripper x" value={`${Math.round(p.x)} mm`} />
          <Reading label="Gripper y" value={`${Math.round(p.y)} mm`} />
          {at < 3 && <Reading label="Part x, y" value={`${tx}, ${ty}`} />}
        </div>
        {at < 3 && <Hint>{at === 0 ? "First turn the elbow until the gripper is as far from the base as the part is. Then turn the base. The distance changes only with the elbow." : at === 1 ? "The distance to the base depends only on the size of the elbow angle. Use the same angle with the opposite sign, then turn the base again." : "Work out on which side of the arm the post stands. The elbow has to bend away from it."}</Hint>}
      </Tasks>
    </div>
  );
}
