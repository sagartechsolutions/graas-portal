"use client";

import { useState } from "react";
import { Hint, Now, Reading, Slider, Tasks, useHold, type BenchProps } from "./kit";

const RULE = { college: { takt: 56, near: 1000, hall: 650 }, professional: { takt: 43, near: 900, hall: 750 } } as const;
const WELD = 72;

function Choice({ on, set, a, b, label, off, done }: { on: boolean; set: (x: boolean) => void; a: string; b: string; label: string; off?: string; done: boolean }) {
  return (
    <div className={off ? "opacity-45" : ""}>
      <p className="flex justify-between text-[0.95rem] font-medium">{label}{off && <span className="text-ink2">{off}</span>}</p>
      <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-full bg-mist p-1" role="group" aria-label={label}>
        {[a, b].map((t, i) => <button key={t} type="button" disabled={!!off || done} aria-pressed={on === (i === 1)} onClick={() => set(i === 1)} className={`min-h-10 rounded-full px-3 font-semibold ${on === (i === 1) ? "bg-white shadow-[var(--shadow-card)]" : "text-ink2"}`}>{t}</button>)}
      </div>
    </div>
    );
}

export default function CellBench({ level, color, tasks, onDone }: BenchProps) {
  const R = RULE[level];
  const [speed, setSpeed] = useState(50);
  const [two, setTwo] = useState(false);
  const [dbl, setDbl] = useState(false);
  const [far, setFar] = useState(400);
  const [at, setAt] = useState(0);
  const v = speed / 100;
  const robot = 4 + (dbl ? 25 : 38) / v, weld = WELD / (two ? 2 : 1), cycle = Math.max(robot, weld);
  const stop = 0.12 + 0.36 * v, need = Math.ceil(1600 * stop + 128);
  const fast = cycle <= R.takt, safe = far >= need, max = at >= 2 ? R.hall : R.near;
  const ok = at === 0 ? fast : at === 1 ? fast && safe && far <= max : at === 2 ? fast && safe && far <= max : false;
  useHold(ok, at, () => {
    setAt(at + 1);
    onDone(at + 1);
  }, 1100);
  const bar = (t: number) => Math.min(100, (t / 90) * 100);
  const X = 250 + (Math.min(far, 1200) / 1200) * 420, NX = 250 + (Math.min(need, 1200) / 1200) * 420, HX = 250 + (max / 1200) * 420;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
      <div className="grid min-w-0 content-start gap-4">
        <Now tasks={tasks} at={at} />
        <svg viewBox="0 0 720 320" className="w-full rounded-2xl bg-mist" role="img" aria-label={`Robot cell from above. The light curtain stands ${far} millimetres away, ${need} are needed.`}>
          <rect x="24" y="24" width="226" height="272" rx="14" fill="#fff" stroke="#000e21" strokeWidth="5" />
          <rect x="250" y="40" width={Math.max(0, NX - 250)} height="240" fill={safe ? "#02ae3e" : "#b4231a"} fillOpacity=".13" />
          <rect x="60" y="50" width="84" height="58" rx="8" fill={color} fillOpacity=".85" />
          <text x="98" y="76" fontSize="20" fill="#fff" textAnchor="middle" fontWeight="600">Weld 1</text>
          <rect x="60" y="212" width="84" height="58" rx="8" fill={two ? color : "#f5f6f8"} fillOpacity={two ? 0.85 : 1} stroke={two ? "none" : "#b7babf"} strokeWidth="2.5" strokeDasharray="7 6" />
          <text x="102" y="248" fontSize="22" fill={two ? "#fff" : "#5a616b"} textAnchor="middle" fontWeight="600">{two ? "Weld 2" : "free"}</text>
          <g>
            <circle cx="182" cy="160" r="30" fill="#000e21" />
            <path d="M182 160L130 108" stroke="#000e21" strokeWidth="15" strokeLinecap="round" />
            <circle cx="182" cy="160" r="11" fill="#fff" />
            {dbl ? <path d="M112 106l14 -14M134 86l14 14" stroke="#000e21" strokeWidth="6" strokeLinecap="round" /> : <path d="M117 101l14 -14" stroke="#000e21" strokeWidth="6" strokeLinecap="round" />}
          </g>
          <path d="M250 60V260" stroke="#f5f6f8" strokeWidth="8" />
          {at >= 1 && <g><path d={`M${HX} 24V296`} stroke="#8e919a" strokeWidth="3" strokeDasharray="5 7" /><text x={HX + 8} y="292" fontSize="21" fill="#4a515c">{at >= 2 ? "wall" : "limit"}</text></g>}
          <path d={`M${X} 44V276`} stroke={safe ? "#02ae3e" : "#b4231a"} strokeWidth="5" strokeDasharray="3 9" strokeLinecap="round" />
          <circle cx={X} cy="40" r="8" fill="#000e21" /><circle cx={X} cy="280" r="8" fill="#000e21" />
          <g transform={`translate(${Math.min(X + 34, 690)} 160)`}><ellipse rx="13" ry="25" fill="#4a515c" /><circle r="11" fill="#ffc53d" stroke="#000e21" strokeWidth="3" /></g>
          <path d={`M258 160H${X - 8}`} stroke="#000e21" strokeWidth="2.5" markerStart="url(#cb-a)" markerEnd="url(#cb-a)" />
          <defs><marker id="cb-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#000e21" /></marker></defs>
          <text x={(258 + X) / 2} y="148" fontSize="23" fontWeight="600" textAnchor="middle" fill="#000e21">{far} mm</text>
        </svg>
        <div className="grid gap-2 rounded-2xl border border-line p-4" role="img" aria-label={`Robot ${robot.toFixed(0)} seconds, welding ${weld} seconds per part, takt ${R.takt} seconds`}>
          {([["Robot", robot], ["Welding", weld]] as const).map(([n, t]) => (
            <div key={n} className="grid grid-cols-[70px_1fr_58px] items-center gap-3 text-sm">
              <span>{n}</span>
              <span className="relative h-5 rounded-full bg-mist">
                <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300" style={{ width: `${bar(t)}%`, background: t > R.takt ? "#b4231a" : "#02ae3e" }} />
                <span className="absolute -inset-y-1.5 w-[3px] rounded bg-ink" style={{ left: `${bar(R.takt)}%` }} />
              </span>
              <b className="readout text-right font-semibold">{t.toFixed(1)} s</b>
            </div>
          ))}
          <p className="text-sm text-ink2">The dark line is the limit of {R.takt} s. The longer bar is the bottleneck.</p>
        </div>
        <Slider label="Robot speed" value={speed} set={setSpeed} min={30} max={100} step={5} unit="%" color={color} off={at > 2} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice on={two} set={setTwo} a="One" b="Two" label="Welding fixtures" done={at > 2} />
          <Choice on={dbl} set={setDbl} a="Single" b="Double" label="Gripper" done={at > 2} off={at < 2 ? "from task 3" : undefined} />
        </div>
        <Slider label="Distance of the light curtain" value={far} set={setFar} min={300} max={1200} step={10} unit=" mm" color={color} off={at < 1 || at > 2} show={at < 1 ? "from task 2" : undefined} />
      </div>
      <Tasks tasks={tasks} at={at}>
        <div className="grid grid-cols-2 gap-2">
          <Reading label="Cycle time" value={`${cycle.toFixed(1)} s`} good={at < 3 ? fast : null} />
          <Reading label="Robot stops within" value={`${stop.toFixed(2)} s`} />
          <Reading label="Distance needed" value={`${need} mm`} good={at >= 1 && at < 3 ? safe : null} />
          <Reading label={at >= 2 ? "Space in the hall" : "Curtain at most"} value={`${max} mm`} good={at >= 1 && at < 3 ? far <= max : null} />
        </div>
        {at < 3 && <Hint>{at === 0 ? "Look at the two bars. Shorten the longer one first, then the other, until both end before the dark line." : at === 1 ? "The distance needed follows from the stopping time: 1,600 × time + 128. Place the curtain just beyond it." : "The distance needed is too large for this hall, so the robot has to be slower. The double gripper wins back the time."}</Hint>}
        <p className="text-sm text-ink2">Simplified for learning. A real cell needs a risk assessment and the full safety standard.</p>
      </Tasks>
    </div>
  );
}
