"use client";

import { useEffect, useId, useRef } from "react";
import Icon from "@/components/ui/Icon";
import type { ProLevel } from "@/lib/prolab";

export type BenchProps = { level: ProLevel; color: string; tasks: [string, string, string]; onDone: (n: number) => void };

const Step = ({ sign, label, go, off }: { sign: string; label: string; go: () => void; off: boolean }) => (
  <button type="button" aria-label={label} disabled={off} onClick={go} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-line bg-white text-xl font-semibold leading-none hover:border-ink disabled:opacity-40">{sign}</button>
);

/** A slider with its name and value. The minus and plus buttons move it by one step, which a finger on a phone cannot. */
export function Slider({ label, value, set, min, max, step = 1, unit = "", color = "#067a2e", off = false, show }: { label: string; value: number; set: (v: number) => void; min: number; max: number; step?: number; unit?: string; color?: string; off?: boolean; show?: string }) {
  const id = useId();
  const to = (v: number) => set(Math.round(Math.min(max, Math.max(min, v)) / step) * step);
  const clean = Number(value.toFixed(2));
  return (
    <div className={off ? "opacity-45" : ""}>
      <label htmlFor={id} className="flex items-baseline justify-between gap-3 text-[0.95rem] font-medium">
        {label}
        <b className="readout font-semibold">{show ?? `${clean}${unit}`}</b>
      </label>
      <div className="mt-1 flex items-center gap-2.5">
        <Step sign="−" label={`${label}: less`} off={off || value <= min} go={() => to(value - step)} />
        <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={off} onChange={(e) => to(Number(e.target.value))} className="h-10 w-full min-w-0 cursor-pointer" style={{ accentColor: color }} />
        <Step sign="+" label={`${label}: more`} off={off || value >= max} go={() => to(value + step)} />
      </div>
    </div>
  );
}

const fit = (t: string) => t.replace(/(\d) (s|mm)\b/g, "$1\u00a0$2");
/** On a phone the list of tasks would come after the controls, so the current task stands above the bench. */
export function Now({ tasks, at }: { tasks: [string, string, string]; at: number }) {
  return (
    <p className={`rounded-2xl border-2 px-4 py-3 font-medium lg:hidden ${at > 2 ? "border-go-soft bg-go-soft" : "border-ink"}`}>
      <span className="block text-sm font-normal text-ink2">{at > 2 ? "Bench complete" : `Task ${at + 1} of 3`}</span>
      {at > 2 ? "All three tasks are done." : fit(tasks[at])}
    </p>
  );
}

/** The three tasks beside the bench. The current one is open, done ones have a tick. */
export function Tasks({ tasks, at, children }: { tasks: [string, string, string]; at: number; children?: React.ReactNode }) {
  return (
    <div className="grid content-start gap-3">
      <ol className="hidden gap-2 lg:grid">
        {tasks.map((t, i) => (
          <li key={t} aria-current={i === at ? "step" : undefined} className={`flex gap-3 rounded-2xl border-2 px-4 py-3 ${i < at ? "border-go-soft bg-go-soft" : i === at ? "border-ink bg-white" : "border-line text-ink2"}`}>
            <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${i < at ? "bg-go text-white" : i === at ? "bg-ink text-white" : "bg-mist"}`}>{i < at ? <Icon name="check" size={14} strokeWidth={3} /> : i + 1}</span>
            <span className={i === at ? "font-medium" : ""}>{fit(t)}</span>
          </li>
        ))}
      </ol>
      {children}
    </div>
  );
}

/** Tells the bench owner once for each finished task. `ok` has to hold for a moment, so a slider that only passes by does not count. */
export function useHold(ok: boolean, key: number, done: () => void, ms = 700) {
  const f = useRef(done);
  useEffect(() => {
    f.current = done;
  });
  useEffect(() => {
    if (!ok) return;
    const t = window.setTimeout(() => f.current(), ms);
    return () => window.clearTimeout(t);
  }, [ok, key, ms]);
}

export function Reading({ label, value, good }: { label: string; value: string; good?: boolean | null }) {
  return (
    <div className={`rounded-xl px-3 py-2 ${good === true ? "bg-go-soft" : good === false ? "bg-[#fff4e5]" : "bg-mist"}`}>
      <p className="text-xs text-ink2">{label}</p>
      <p className="readout text-lg font-semibold">{value}</p>
    </div>
  );
}

export function Hint({ children }: { children: React.ReactNode }) {
  return (
    <details className="rounded-2xl bg-mist px-4 py-3 text-[0.95rem]">
      <summary className="cursor-pointer font-semibold">Show a hint</summary>
      <p className="mt-1.5 text-ink2">{children}</p>
    </details>
  );
}
