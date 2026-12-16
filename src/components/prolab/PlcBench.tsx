"use client";

import { useEffect, useRef, useState } from "react";
import { Hint, Now, Tasks, type BenchProps } from "./kit";

type Sig = "start" | "stop" | "door" | "reverse" | "motor";
type In = Record<Exclude<Sig, "motor">, 0 | 1>;
type Slot = "" | `${Sig}:${"no" | "nc"}`;
type Rung = { a: Slot; b: Slot; c: Slot; d: Slot; e: Slot };
type Step = [say: string, set: Partial<In>, want: 0 | 1, why: string];

const pass = (s: Slot, v: In & { motor: 0 | 1 }, empty: boolean) => (s ? (v[s.split(":")[0] as Sig] === 1) === (s.split(":")[1] === "no") : empty);
/** One rung, scanned a few times until it is calm. */
function scan(r: Rung, v: In, motor: 0 | 1): 0 | 1 {
  let m = motor;
  for (let i = 0; i < 4; i++) {
    const x = { ...v, motor: m };
    m = (pass(r.a, x, false) || pass(r.b, x, false)) && pass(r.c, x, true) && pass(r.d, x, true) && pass(r.e, x, true) ? 1 : 0;
  }
  return m;
}

const PRO_REST: In = { start: 0, stop: 1, door: 1, reverse: 0 }, REST: In = { start: 0, stop: 0, door: 0, reverse: 0 };
const TESTS: Record<BenchProps["level"], [Step[], Step[], Step[]]> = {
  college: [
    [["Nothing is pressed", {}, 0, "Without Start the motor has to be off."], ["Start is pressed", { start: 1 }, 1, "Start has to switch the motor on."], ["Start is released", { start: 0 }, 0, "In this task the motor runs only while Start is pressed."], ["Start and Stop together", { start: 1, stop: 1 }, 0, "Stop has to win."]],
    [["Start is pressed", { start: 1 }, 1, "Start has to switch the motor on."], ["Start is released", { start: 0 }, 1, "The motor has to hold itself in. Place a motor contact beside Start."], ["Stop is pressed", { stop: 1 }, 0, "Stop has to open the row."], ["Stop is released", { stop: 0 }, 0, "The motor must not start by itself."], ["Start and Stop together", { start: 1, stop: 1 }, 0, "Stop has to win."]],
    [["Start is pressed", { start: 1 }, 1, "With the door closed, Start has to switch the motor on."], ["Start is released", { start: 0 }, 1, "The motor has to hold itself in."], ["The door opens", { door: 1 }, 0, "An open door has to stop the motor."], ["The door closes", { door: 0 }, 0, "Closing the door must not start the motor."], ["Door open, Start is pressed", { door: 1, start: 1 }, 0, "With an open door, Start must do nothing."], ["Door closed, Start, then Stop", { door: 0, stop: 1 }, 0, "Stop has to work as before."]],
  ],
  professional: [
    [["Start is pressed", { start: 1 }, 1, "Start has to switch the motor on while the Stop input is 1."], ["Start is released", { start: 0 }, 1, "The motor has to hold itself in."], ["Stop is pressed, its input goes to 0", { stop: 0 }, 0, "The row must pass only while the Stop input is 1."], ["Stop is released, its input is 1 again", { stop: 1 }, 0, "The motor must not start by itself."], ["Start is held and the Stop wire breaks", { start: 1, stop: 0 }, 0, "A broken wire has to stop the motor too."]],
    [["Start is pressed", { start: 1 }, 1, "With the door closed, Start has to switch the motor on."], ["Start is released", { start: 0 }, 1, "The motor has to hold itself in."], ["The door opens, its input goes to 0", { door: 0 }, 0, "The row must pass only while the door input is 1."], ["The door closes", { door: 1 }, 0, "Closing the door must not start the motor."], ["Stop is pressed while Start is held", { start: 1, stop: 0 }, 0, "Stop has to win."]],
    [["Start is pressed", { start: 1 }, 1, "Without reverse, Start has to switch forward on."], ["Start is released", { start: 0 }, 1, "Forward has to hold itself in."], ["Reverse switches on", { reverse: 1 }, 0, "Forward must never run while reverse is on."], ["Reverse switches off", { reverse: 0 }, 0, "Forward must not start again by itself."], ["Start while reverse is on", { start: 1, reverse: 1 }, 0, "Start must do nothing while reverse is on."], ["Reverse off, door open, Start", { reverse: 0, door: 0 }, 0, "The guard door has to work as before."]],
  ],
};
const NAME: Record<BenchProps["level"], Record<Sig, string>> = {
  college: { start: "Start", stop: "Stop", door: "Door open", reverse: "Reverse", motor: "Motor" },
  professional: { start: "Start", stop: "Stop input", door: "Door closed", reverse: "Reverse on", motor: "Forward" },
};

export default function PlcBench({ level, color, tasks, onDone }: BenchProps) {
  const pro = level === "professional", rest = pro ? PRO_REST : REST, names = NAME[level];
  const [r, setR] = useState<Rung>({ a: "", b: "", c: "", d: "", e: "" });
  const [at, setAt] = useState(0);
  const [inp, setInp] = useState<In>(rest);
  const [motor, setMotor] = useState<0 | 1>(0);
  const [log, setLog] = useState<{ n: number; bad: number } | null>(null);
  const run = useRef(0);
  useEffect(() => () => window.clearTimeout(run.current), []);
  const testing = log !== null && log.bad < 0 && log.n < TESTS[level][Math.min(at, 2)].length;
  const sigs: Sig[] = pro ? (["start", "stop", ...(at > 0 ? ["door"] : []), ...(at > 1 ? ["reverse"] : []), "motor"] as Sig[]) : (["start", "stop", ...(at > 1 ? ["door"] : []), "motor"] as Sig[]);
  const now = { ...inp, motor };
  const live = (v: Partial<In>) => {
    const next = { ...inp, ...v };
    setInp(next);
    setMotor(scan(r, next, motor));
  };
  const put = (k: keyof Rung, v: Slot) => {
    window.clearTimeout(run.current);
    const next = { ...r, [k]: v };
    setR(next);
    setInp(rest);
    setMotor(scan(next, rest, 0));
    setLog(null);
  };
  function test() {
    const steps = TESTS[level][at];
    let v = { ...rest }, m: 0 | 1 = scan(r, rest, 0);
    const go = (n: number) => {
      if (n === steps.length) {
        setAt(at + 1);
        setLog(null);
        setInp(rest);
        setMotor(0);
        onDone(at + 1);
        return;
      }
      v = { ...v, ...steps[n][1] };
      m = scan(r, v, m);
      setInp(v);
      setMotor(m);
      const good = m === steps[n][2];
      setLog({ n: n + 1, bad: good ? -1 : n });
      if (good) run.current = window.setTimeout(() => go(n + 1), 750);
    };
    setInp(rest);
    setMotor(m);
    setLog({ n: 0, bad: -1 });
    run.current = window.setTimeout(() => go(0), 400);
  }
  const p = { a: pass(r.a, now, false), b: pass(r.b, now, false), c: pass(r.c, now, true), d: pass(r.d, now, true), e: pass(r.e, now, true) };
  const left = p.a || p.b, G = "#02ae3e", N = "#8e919a";
  const wire = (on: boolean) => ({ stroke: on ? G : N, strokeWidth: on ? 5 : 3.5, fill: "none", strokeLinecap: "round" as const });
  const slots: [keyof Rung, number, number, boolean, boolean][] = [["a", 120, 92, true, p.a], ["b", 120, 222, true, p.b], ["c", 300, 92, left, left && p.c], ["d", 440, 92, left && p.c, left && p.c && p.d], ...(pro ? ([["e", 580, 92, left && p.c && p.d, left && p.c && p.d && p.e]] as [keyof Rung, number, number, boolean, boolean][]) : [])];
  const allOn = left && p.c && p.d && p.e;
  const label: Record<keyof Rung, string> = { a: "First contact", b: "Beside it (parallel)", c: "In the row, 1", d: "In the row, 2", e: "In the row, 3" };
  const steps = at < 3 ? TESTS[level][at] : [];
  const hold = (k: "start" | "stop", on: 0 | 1, off: 0 | 1) => ({
    onPointerDown: () => live({ [k]: on }),
    onPointerUp: () => live({ [k]: off }),
    onPointerLeave: () => inp[k] === on && live({ [k]: off }),
    onKeyDown: (e: React.KeyboardEvent) => (e.key === " " || e.key === "Enter") && !e.repeat && live({ [k]: on }),
    onKeyUp: (e: React.KeyboardEvent) => (e.key === " " || e.key === "Enter") && live({ [k]: off }),
  });
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
      <div className="grid min-w-0 content-start gap-4">
        <Now tasks={tasks} at={at} />
        <div className="rounded-2xl bg-mist">
          <svg viewBox="0 0 800 280" className="w-full " role="img" aria-label={`Ladder rung. The ${names.motor.toLowerCase()} output is ${motor ? "on" : "off"}.`}>
            <path d="M30 24V262M770 24V262" stroke="#000e21" strokeWidth="6" strokeLinecap="round" />
            <path d="M30 92H82" {...wire(true)} />
            <path d="M56 92V222H82" {...wire(true)} />
            <path d="M158 92H262" {...wire(left)} />
            <path d="M158 222H210V92" {...wire(left)} />
            <path d="M338 92H402" {...wire(left && p.c)} />
            <path d={`M478 92H${pro ? 542 : 660}`} {...wire(left && p.c && p.d)} />
            {pro && <path d={`M618 92H660`} {...wire(allOn)} />}
            {slots.map(([k, x, y, , out]) => {
              const s = r[k], par = k === "a" || k === "b";
              const c = out ? G : "#000e21";
              return (
                <g key={k}>
                  <rect x={x - 46} y={y - 42} width="92" height="84" rx="14" fill="#fff" stroke={s ? "#d8dbe1" : "#b7babf"} strokeWidth="2" strokeDasharray={s ? undefined : "6 6"} />
                  {s ? (
                    <g stroke={c} strokeWidth="5" strokeLinecap="round">
                      <path d={`M${x - 46} ${y}H${x - 13}M${x + 13} ${y}H${x + 46}M${x - 13} ${y - 22}V${y + 22}M${x + 13} ${y - 22}V${y + 22}`} />
                      {s.endsWith("nc") && <path d={`M${x - 22} ${y + 24}L${x + 22} ${y - 24}`} />}
                    </g>
                  ) : par ? (
                    <text x={x} y={y + 6} fontSize="22" textAnchor="middle" fill="#5a616b">open</text>
                  ) : (
                    <path d={`M${x - 46} ${y}H${x + 46}`} {...wire(out)} />
                  )}
                  <text x={x} y={y - 50} fontSize="22" fontWeight="600" textAnchor="middle" fill="#000e21">{s ? names[s.split(":")[0] as Sig] : ""}</text>
                </g>
              );
            })}
            <g stroke={motor ? G : "#000e21"} strokeWidth="5" fill={motor ? "#e7f6ec" : "#fff"}>
              <path d="M660 92H674M744 92H770" stroke={motor ? G : N} />
              <circle cx="709" cy="92" r="34" />
            </g>
            <text x="709" y="98" fontSize="18" fontWeight="600" textAnchor="middle" fill="#000e21">{motor ? "ON" : "OFF"}</text>
            <text x="709" y="42" fontSize="22" fontWeight="600" textAnchor="middle" fill="#000e21">{names.motor}</text>
          </svg>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {slots.map(([k]) => (
            <label key={k} className="grid gap-1 text-sm font-medium">
              {label[k]}
              <select className="field !min-h-11 !py-2" value={r[k]} disabled={testing || at >= 3} onChange={(e) => put(k, e.target.value as Slot)}>
                <option value="">{k === "a" || k === "b" ? "Nothing (open)" : "Plain wire"}</option>
                {sigs.flatMap((s) => [
                  <option key={`${s}:no`} value={`${s}:no`}>NO, {names[s]}</option>,
                  <option key={`${s}:nc`} value={`${s}:nc`}>NC, {names[s]}</option>,
                ])}
              </select>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="w-full text-sm text-ink2">Try it by hand. Green in the drawing means that power passes.</span>
          <button type="button" disabled={testing || at >= 3} className={`min-h-11 touch-none select-none rounded-full px-5 font-semibold text-white disabled:opacity-50 ${inp.start ? "bg-go-deep" : "bg-go"}`} {...hold("start", 1, 0)}>Hold Start</button>
          <button type="button" disabled={testing || at >= 3} className="min-h-11 touch-none select-none rounded-full bg-[#b4231a] px-5 font-semibold text-white disabled:opacity-50" {...(pro ? hold("stop", 0, 1) : hold("stop", 1, 0))}>Hold Stop</button>
          {sigs.includes("door") && <button type="button" disabled={testing || at >= 3} aria-pressed={pro ? !inp.door : !!inp.door} className="btn btn-ghost !min-h-11" onClick={() => live({ door: inp.door ? 0 : 1 })}>{(pro ? !inp.door : inp.door) ? "Close the door" : "Open the door"}</button>}
          {sigs.includes("reverse") && <button type="button" disabled={testing || at >= 3} aria-pressed={!!inp.reverse} className="btn btn-ghost !min-h-11" onClick={() => live({ reverse: inp.reverse ? 0 : 1 })}>{inp.reverse ? "Reverse off" : "Reverse on"}</button>}
        </div>
      </div>
      <Tasks tasks={tasks} at={at}>
        {at < 3 ? (
          <>
            <button type="button" className="btn btn-primary justify-self-start" disabled={testing || !r.a} onClick={test} style={{ background: color }}>{testing ? "Testing…" : "Run the test"}</button>
            {log && (
              <ol className="grid gap-1.5" role="status">
                {steps.slice(0, Math.max(1, log.n)).map(([say, , want, why], n) => (
                  <li key={say} className={`rounded-xl px-3 py-2 text-[0.95rem] ${n === log.bad ? "bg-[#fff4e5]" : n < log.n ? "bg-go-soft" : "bg-mist"}`}>
                    <b className="font-semibold">{say}.</b> {n === log.bad ? <>The output is {want ? "off" : "on"}, it should be {want ? "on" : "off"}. {why}</> : n < log.n ? `The output is ${want ? "on" : "off"}, as it should be.` : ""}
                  </li>
                ))}
              </ol>
            )}
            <Hint>{pro ? (at === 0 ? "Start NO as the first contact, a contact of the output beside it. The Stop input is 1 while all is well, so which contact passes then?" : at === 1 ? "The door input is 1 while the door is closed. Give it its own place in the row." : "One more contact in the row: it has to pass while reverse is 0.") : at === 0 ? "Start has to pass when it is pressed. Stop has to pass when it is not pressed. Both sit in the same row." : at === 1 ? "Keep the rung and place Motor, NO beside Start." : "The door signal is 1 when the door is open. The row has to pass while it is 0."}</Hint>
          </>
        ) : (
          <p role="status" className="rounded-xl bg-go-soft px-4 py-3 font-medium">All three tests are passed.</p>
        )}
      </Tasks>
    </div>
  );
}
