"use client";

import { useEffect, useRef, useState } from "react";
import { mix, type RobotCfg } from "@/lib/lab";
import Robot from "./Robot";
import { Tip, play, useTop } from "./kit";

/** Series 2. First an experiment (how early must a robot brake?), then choosing the right sensor for five jobs. */

const BRAKE = 12; // cm the robot still rolls after it brakes
type Run = { state: "ready" | "go" | "done"; left: number };

export default function Sense({ cfg, onDone }: { cfg: RobotCfg | null; onDone: () => void }) {
  const [part, setPart] = useState<1 | 2>(1);
  const top = useTop(part);
  return (
    <div ref={top} className="scroll-mt-24">
      {part === 1 ? <Parking cfg={cfg} next={() => setPart(2)} /> : <Jobs cfg={cfg} onDone={onDone} />}
    </div>
  );
}

function Parking({ cfg, next }: { cfg: RobotCfg | null; next: () => void }) {
  const [at, setAt] = useState(5);
  const [run, setRun] = useState<Run>({ state: "ready", left: 80 });
  const [won, setWon] = useState(false);
  const [tries, setTries] = useState(0);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  function go() {
    cancelAnimationFrame(raf.current);
    const end = Math.max(0, at - BRAKE), t0 = performance.now(), full = 1500 * ((80 - at) / 80), brake = 520;
    setRun({ state: "go", left: 80 });
    play("step");
    const tick = (now: number) => {
      const t = now - t0;
      if (t < full) setRun({ state: "go", left: 80 - ((80 - at) * t) / full });
      else if (t < full + brake) {
        const k = (t - full) / brake;
        setRun({ state: "go", left: Math.max(0, at - BRAKE * (1 - (1 - k) ** 2)) });
      } else {
        setRun({ state: "done", left: end });
        setTries((n) => n + 1);
        const good = end >= 5 && end <= 15;
        if (good) setWon(true);
        play(good ? "good" : "oops");
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }
  const x = 8 + (80 - run.left) * 0.78; // percent across the floor
  const bump = run.state === "done" && run.left === 0;
  return (
    <div className="grid gap-4">
      <h3 className="text-xl font-bold">Experiment: stop before the wall</h3>
      <p className="text-ink2">The sensor sends out sound and listens for the echo. You decide how far from the wall the robot should brake. Try to park it 5 to 15 cm from the wall.</p>
      <div className={`relative h-44 overflow-hidden rounded-3xl bg-[linear-gradient(#eaf2ff_0_72%,#d5dbe3_72%)] sm:h-56 ${bump ? "lab-shake" : ""}`}>
        <div className="absolute bottom-[26%] right-0 top-0 w-[8%] min-w-7 border-l-4 border-ink bg-[repeating-linear-gradient(0deg,#e79a6b_0_16px,#c9794b_16px_18px)]" aria-hidden="true" />
        <div className="absolute bottom-[27%] top-3 right-[8%] w-[12%] bg-go/15" aria-hidden="true">
          <span className="absolute inset-x-0 top-1 text-center text-[0.7rem] font-bold text-go-deep">Park here</span>
        </div>
        <div className="absolute bottom-[18%] w-[24%] max-w-36" style={{ left: `${x}%`, transform: "translateX(-40%)" }}>
          <Robot cfg={cfg} alive={run.state !== "done"} className="w-full" />
        </div>
        {run.state === "go" && (
          <svg viewBox="0 0 60 60" className="absolute bottom-[42%] h-14 w-14" style={{ left: `${x + 8}%` }} aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <path key={i} className="lab-ping" style={{ animationDelay: `${i * 160}ms` }} d="M14 14q16 16 0 32" fill="none" stroke="#2b7fff" strokeWidth="4" strokeLinecap="round" />
            ))}
          </svg>
        )}
        <p className="readout absolute bottom-2 left-3 rounded-full bg-white px-3 py-1 text-sm font-semibold">{Math.round(run.left)} cm to the wall</p>
      </div>
      <label className="grid gap-2 font-semibold">
        <span>
          Brake when the wall is <b className="readout text-lg text-go-deep">{at} cm</b> away
        </span>
        <input type="range" min={0} max={60} step={1} value={at} disabled={run.state === "go"} onChange={(e) => (setAt(Number(e.target.value)), setRun({ state: "ready", left: 80 }))} className="lab-range" />
      </label>
      {run.state === "done" && (
        <Tip tone={won && run.left >= 5 && run.left <= 15 ? "good" : "oops"}>
          {run.left === 0
            ? `Bump! After braking, the robot still rolls about ${BRAKE} cm. Brake a little earlier.`
            : run.left < 5
              ? "Very close! One small push and it would touch. Brake slightly earlier."
              : run.left <= 15
                ? `Perfect parking: ${Math.round(run.left)} cm from the wall. Moving things need room to stop, and you planned for it.`
                : `Safe, but ${Math.round(run.left)} cm is far away. Brake a little later.`}
        </Tip>
      )}
      {!won && tries >= 3 && <Tip>Hint: it rolls {BRAKE} cm after braking. So for 10 cm from the wall, brake at {BRAKE + 10} cm.</Tip>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={`btn ${won ? "btn-ghost" : "btn-primary"}`} disabled={run.state === "go"} onClick={go}>
          {tries ? "Drive again" : "Drive"}
        </button>
        {won && (
          <button type="button" className="btn btn-primary" onClick={next}>
            Next: choose the sensors
          </button>
        )}
      </div>
    </div>
  );
}

type SensorId = "distance" | "line" | "light" | "heat" | "sound" | "colour";
const SENSORS: Record<SensorId, { name: string; like: string; icon: React.ReactNode }> = {
  distance: { name: "Ultrasonic", like: "Measures distance by echo", icon: <path d="M10 18h44v26H10ZM24 31a6 6 0 1 0-.01 0M46 31a6 6 0 1 0-.01 0" /> },
  line: { name: "Infrared", like: "Tells black from white", icon: <path d="M12 16h40v14H12ZM22 30v8M32 30v12M42 30v8M8 50h48" /> },
  light: { name: "Light", like: "Feels bright and dark", icon: <path d="M32 22a10 10 0 1 0 .01 0M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4 4M45 45l4 4M49 15l-4 4M19 45l-4 4" /> },
  heat: { name: "Temperature", like: "Feels hot and cold", icon: <path d="M28 12a5 5 0 0 1 10 0v24a11 11 0 1 1-10 0ZM33 24v20" /> },
  sound: { name: "Sound", like: "Hears, like an ear", icon: <path d="M26 12a6 6 0 0 1 12 0v18a6 6 0 0 1-12 0ZM18 28a14 14 0 0 0 28 0M32 42v12M24 54h16" /> },
  colour: { name: "Colour", like: "Sees red, green and blue", icon: <path d="M25 20a11 11 0 1 0 .01 0M39 20a11 11 0 1 0 .01 0M32 32a11 11 0 1 0 .01 0" /> },
};
const JOBS: { want: SensorId; other: SensorId[]; job: string; done: string; scene: (ok: boolean) => React.ReactNode }[] = [
  {
    want: "line",
    other: ["sound", "heat"],
    job: "Follow the black line to the hospital ward with the medicines.",
    done: "The infrared sensor sees that black reflects less than white, so the robot stays on the line.",
    scene: (ok) => (
      <>
        <path d="M20 130C110 130 120 60 200 60S300 120 390 120" fill="none" stroke="#000e21" strokeWidth="12" strokeLinecap="round" />
        <rect x="350" y="62" width="52" height="42" rx="6" fill="#fff" stroke="#000e21" strokeWidth="3" />
        <path d="M376 72v22M365 83h22" stroke="#e23b3b" strokeWidth="6" strokeLinecap="round" />
        <circle r="15" fill="#ffc53d" stroke="#000e21" strokeWidth="4" className={ok ? "lab-path" : ""} style={ok ? { offsetPath: "path('M20 130C110 130 120 60 200 60S300 120 390 120')" } : { transform: "translate(20px,130px)" }} />
      </>
    ),
  },
  {
    want: "light",
    other: ["distance", "colour"],
    job: "Switch on the street lamp by itself when it gets dark.",
    done: "The light sensor notices that it is dark and switches the lamp on. In the morning it switches it off, and energy is saved.",
    scene: (ok) => (
      <>
        <rect width="420" height="150" fill={ok ? "#14213d" : "#26324f"} />
        <path d="M330 30a18 18 0 1 0 14 30 22 22 0 0 1-14-30Z" fill="#ffe9a8" />
        {ok && <path d="M150 48 90 150h140L172 48Z" fill="#ffe08a" opacity="0.75" className="lab-fadein" />}
        <path d="M160 150V40h-2M146 46h30" stroke="#dfe3e8" strokeWidth="7" strokeLinecap="round" />
        <circle cx="160" cy="46" r="10" fill={ok ? "#ffc53d" : "#5a616b"} />
      </>
    ),
  },
  {
    want: "sound",
    other: ["light", "line"],
    job: "Start dancing when somebody claps.",
    done: "The sound sensor is a small microphone. It hears the clap and tells the controller.",
    scene: (ok) => (
      <>
        <g className={ok ? "lab-hop" : ""}>
          <circle cx="280" cy="62" r="26" fill="#fff" stroke="#000e21" strokeWidth="4" />
          <path d="M270 58h.01M290 58h.01M270 70q10 8 20 0" stroke="#000e21" strokeWidth="5" strokeLinecap="round" fill="none" />
          <rect x="258" y="90" width="44" height="36" rx="10" fill="#fff" stroke="#000e21" strokeWidth="4" />
        </g>
        <path d="m92 96 22-34M120 96 98 62" stroke="#e7a77c" strokeWidth="18" strokeLinecap="round" />
        {ok && <path d="M140 60q10 16 0 32M156 50q18 26 0 52" fill="none" stroke="#2b7fff" strokeWidth="5" strokeLinecap="round" className="lab-ping" />}
      </>
    ),
  },
  {
    want: "heat",
    other: ["line", "colour"],
    job: "Warn everybody if the kitchen becomes dangerously hot.",
    done: "The temperature sensor feels the heat rising and sounds the alarm in time.",
    scene: (ok) => (
      <>
        <path d="M150 130c-34-22-10-46-6-70 18 10 22 24 20 34 8-4 10-12 9-20 22 22 20 46-1 56Z" fill="#ff8a3d" stroke="#000e21" strokeWidth="4" className="lab-flame" />
        <rect x="270" y="50" width="60" height="50" rx="12" fill={ok ? "#e23b3b" : "#dfe3e8"} stroke="#000e21" strokeWidth="4" className={ok ? "lab-hop" : ""} />
        <path d="M300 62v16M300 88h.01" stroke={ok ? "#fff" : "#8e919a"} strokeWidth="6" strokeLinecap="round" />
      </>
    ),
  },
  {
    want: "colour",
    other: ["sound", "heat"],
    job: "Sort the ripe red tomatoes from the green ones.",
    done: "The colour sensor measures red, green and blue light, so the robot knows which tomato is ripe.",
    scene: (ok) => (
      <>
        <rect x="20" y="108" width="380" height="12" rx="6" fill="#5a616b" />
        {[
          [70, "#e23b3b"],
          [140, "#3fa34d"],
          [210, "#e23b3b"],
          [280, "#3fa34d"],
          [350, "#e23b3b"],
        ].map(([x, c]) => (
          <g key={x as number} style={{ transform: ok ? `translateY(${c === "#e23b3b" ? -34 : 0}px)` : undefined, transition: "transform 600ms" }}>
            <circle cx={x as number} cy="88" r="18" fill={c as string} stroke="#000e21" strokeWidth="3.5" />
            <path d={`M${(x as number) - 8} 70h16M${x} 70v-6`} stroke="#1c6b2c" strokeWidth="5" strokeLinecap="round" />
          </g>
        ))}
      </>
    ),
  },
];

function Jobs({ cfg, onDone }: { cfg: RobotCfg | null; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [wrong, setWrong] = useState<SensorId[]>([]);
  const [ok, setOk] = useState(false);
  const [order] = useState(() => JOBS.map((j) => mix<SensorId>([j.want, ...j.other])));
  const j = JOBS[i];
  function choose(s: SensorId) {
    if (ok) return;
    if (s === j.want) {
      setOk(true);
      play("good");
    } else {
      setWrong([...wrong, s]);
      play("oops");
    }
  }
  const last = wrong[wrong.length - 1];
  const top = useTop(i);
  return (
    <div ref={top} className="grid scroll-mt-24 gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xl font-bold">Choose the right sensor</h3>
        <p className="readout text-sm text-ink2">
          Job {i + 1} of {JOBS.length}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
        <div className="overflow-hidden rounded-3xl bg-mist">
          <svg viewBox="0 0 420 150" className="block w-full" role="img" aria-label={j.job}>
            {j.scene(ok)}
          </svg>
          <div className="flex items-center gap-3 bg-white p-4 ring-1 ring-inset ring-line">
            <Robot cfg={cfg} alive className="w-14 shrink-0" />
            <p className="text-lg font-semibold leading-snug">{j.job}</p>
          </div>
        </div>
        <div className="grid content-start gap-2.5">
          {order[i].map((s) => {
            const x = SENSORS[s], bad = wrong.includes(s), good = ok && s === j.want;
            return (
              <button key={s} type="button" disabled={bad || ok} onClick={() => choose(s)} className={`flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors ${good ? "border-go bg-go-soft" : bad ? "border-line opacity-45" : "border-line bg-white hover:border-ink"}`}>
                <svg viewBox="0 0 64 64" width="46" height="46" fill="none" stroke="#000e21" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 rounded-xl bg-mist" aria-hidden="true">
                  {x.icon}
                </svg>
                <span>
                  <b className="block">{x.name} sensor</b>
                  <span className="text-sm text-ink2">{x.like}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {ok ? <Tip tone="good">{j.done}</Tip> : last ? <Tip tone="oops">The {SENSORS[last].name.toLowerCase()} sensor: {SENSORS[last].like.toLowerCase()}. That does not help here. Try another one.</Tip> : <Tip>Which sensor does the robot need for this job?</Tip>}
      {ok && (
        <button
          type="button"
          className="btn btn-primary justify-self-start"
          onClick={() => {
            if (i + 1 === JOBS.length) return onDone();
            setI(i + 1);
            setWrong([]);
            setOk(false);
          }}
        >
          {i + 1 === JOBS.length ? "Next: five quick questions" : "Next job"}
        </button>
      )}
    </div>
  );
}
