"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Hint, Now, Reading, Slider, Tasks, useHold, type BenchProps } from "./kit";

const T = 4, DT = 0.002, GOAL = 90, LIMIT = 400;
/** One move of the joint from 0° to 90° with a PID controller, a motor that has a limit, friction, and a constant load. */
function move(kp: number, ki: number, kd: number, load: number) {
  let th = 0, w = 0, I = 0, top = 0, rise = NaN, last = 0;
  const pts: number[] = [], n = Math.round(T / DT);
  let tail = 0, count = 0;
  for (let i = 0; i < n; i++) {
    const e = GOAL - th, u = kp * e + ki * I - kd * w, us = Math.max(-LIMIT, Math.min(LIMIT, u));
    if (us === u) I += e * DT;
    w += (14 * us - 3.5 * w - load) * DT;
    th += w * DT;
    if (th > top) top = th;
    if (Number.isNaN(rise) && th >= GOAL * 0.9) rise = (i + 1) * DT;
    if (Math.abs(th - GOAL) > GOAL * 0.02) last = (i + 1) * DT;
    if (i % 10 === 0) pts.push(th);
    if (i >= n - 100) {
      tail += th;
      count++;
    }
  }
  return { pts, over: Math.max(0, ((top - GOAL) / GOAL) * 100), rise, settle: last >= T - DT * 2 ? NaN : last, error: GOAL - tail / count };
}
const RULE = {
  college: { rise: 0.4, a: [10, 1.5], b: [15, 2.5, 0.5] },
  professional: { rise: 0.3, a: [3, 0.9], b: [8, 1.6, 0.3] },
} as const;

export default function ControlBench({ level, color, tasks, onDone }: BenchProps) {
  const R = RULE[level];
  const [kp, setKp] = useState(0.5);
  const [ki, setKi] = useState(0);
  const [kd, setKd] = useState(0);
  const [at, setAt] = useState(0);
  const load = at >= 2 ? 900 : 0;
  const r = useMemo(() => move(kp, ki, kd, load), [kp, ki, kd, load]);
  const g = {
    rise: at === 0 ? r.rise <= R.rise : null,
    over: at === 1 ? r.over < R.a[0] : at === 2 ? r.over < R.b[0] : null,
    settle: at === 1 ? r.settle <= R.a[1] : at === 2 ? r.settle <= R.b[1] : null,
    error: at === 2 ? Math.abs(r.error) <= R.b[2] : null,
  };
  const ok = at < 3 && Object.values(g).every((x) => x !== false);
  useHold(ok, at, () => {
    setAt(at + 1);
    onDone(at + 1);
  }, 1100);

  /* The small joint on the left plays the move that the curve shows, each time a setting changes. */
  const hand = useRef<SVGGElement>(null), dot = useRef<SVGCircleElement>(null);
  const X = (t: number) => 70 + (t / T) * 640, Y = (d: number) => 330 - d * 1.95;
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      hand.current?.setAttribute("transform", `rotate(${-(GOAL - r.error)})`);
      return;
    }
    let f = 0;
    const t0 = performance.now();
    const go = (now: number) => {
      const t = Math.min(T, (now - t0) / 1000), v = r.pts[Math.min(r.pts.length - 1, Math.floor((t / T) * r.pts.length))];
      hand.current?.setAttribute("transform", `rotate(${-v})`);
      dot.current?.setAttribute("cx", String(X(t)));
      dot.current?.setAttribute("cy", String(Y(v)));
      if (t < T) f = requestAnimationFrame(go);
    };
    f = requestAnimationFrame(go);
    return () => cancelAnimationFrame(f);
  }, [r]);
  const line = r.pts.map((v, i) => `${i ? "L" : "M"}${X((i / (r.pts.length - 1)) * T).toFixed(1)} ${Y(v).toFixed(1)}`).join("");
  const sec = (v: number) => (Number.isNaN(v) ? "not yet" : `${v.toFixed(2)} s`);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
      <div className="grid min-w-0 content-start gap-4">
        <Now tasks={tasks} at={at} />
        <svg viewBox="0 0 730 380" className="w-full rounded-2xl bg-mist" role="img" aria-label={`Angle of the joint over four seconds. Overshoot ${r.over.toFixed(0)} percent, settled after ${sec(r.settle)}.`}>
          <rect x={X(0)} y={Y(GOAL * 1.02)} width="640" height={Y(GOAL * 0.98) - Y(GOAL * 1.02)} fill="#02ae3e" fillOpacity=".18" />
          {[0, 45, 90, 135].map((d) => (
            <g key={d}>
              <path d={`M${X(0)} ${Y(d)}H${X(T)}`} stroke={d === 90 ? "#02ae3e" : "#d8dbe1"} strokeWidth={d === 90 ? 2.5 : 1.5} strokeDasharray={d === 90 ? "9 7" : undefined} />
              <text x="58" y={Y(d) + 6} fontSize="22" textAnchor="end" fill="#4a515c">{d}°</text>
            </g>
          ))}
          {[1, 2, 3, 4].map((t) => <text key={t} x={X(t) - (t === 4 ? 14 : 0)} y="362" fontSize="22" textAnchor="middle" fill="#4a515c">{t} s</text>)}
          <text x={X(T) - 6} y={Y(GOAL) - 14} fontSize="22" textAnchor="end" fill="#067a2e" fontWeight="600">Target 90°</text>
          <path d={line} fill="none" stroke={color} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
          <circle ref={dot} r="8" cx={X(0)} cy={Y(0)} fill="#000e21" stroke="#fff" strokeWidth="3" />
          <g transform="translate(610 296)">
            <path d="M-34 0A34 34 0 0 1 34 0" fill="none" stroke="#b7babf" strokeWidth="3" strokeDasharray="4 5" />
            <g ref={hand}><path d="M0 0H56" stroke="#000e21" strokeWidth="13" strokeLinecap="round" />{load > 0 && <circle cx="60" cy="0" r="13" fill="#8a4b00" />}</g>
            <circle r="9" fill="#fff" stroke="#000e21" strokeWidth="4" />
          </g>
        </svg>
        <Slider label="P, the push" value={kp} set={setKp} min={0.5} max={10} step={0.5} color={color} off={at >= 3} />
        <Slider label="D, the brake" value={kd} set={setKd} min={0} max={2} step={0.1} color={color} off={at < 1 || at >= 3} show={at < 1 ? "from task 2" : kd.toFixed(1)} />
        <Slider label="I, the patience" value={ki} set={setKi} min={0} max={12} step={1} color={color} off={at < 2 || at >= 3} show={at < 2 ? "from task 3" : String(ki)} />
      </div>
      <Tasks tasks={tasks} at={at}>
        <div className="grid grid-cols-2 gap-2">
          <Reading label="90% of target after" value={sec(r.rise)} good={g.rise} />
          <Reading label="Overshoot" value={`${r.over.toFixed(1)}%`} good={g.over} />
          <Reading label="Settled after" value={sec(r.settle)} good={g.settle} />
          <Reading label="Error at the end" value={`${Math.abs(r.error) < 0.05 ? "0.0" : r.error.toFixed(1)}°`} good={g.error} />
        </div>
        {at < 3 && <Hint>{at === 0 ? "Raise P step by step. The joint arrives sooner each time, and swings more." : at === 1 ? "Keep P where it is and raise D slowly. With too little D it swings, with too much it creeps." : "First see where the joint stops without I. Then raise I until the error is gone. If the swing comes back, add some D."}</Hint>}
      </Tasks>
    </div>
  );
}
