"use client";

import { useState } from "react";

const L = ["A", "B", "C", "D", "E", "F"];
/** A practice question: pick once, see at once whether it was right, and why. `order` is the mixed order of the answers; 0 is the right one. */
export function PracticeQuestion({ q, answers, why, order, onAnswer, children }: { q: string; answers: readonly string[]; why: string; order: number[]; onAnswer: (right: boolean) => void; children?: React.ReactNode }) {
  const [pick, setPick] = useState<number | null>(null);
  const done = pick !== null;
  return (
    <div className="grid gap-4">
      <h3 className="max-w-[46ch] text-[clamp(1.2rem,1.05rem+0.7vw,1.55rem)] font-semibold leading-snug tracking-tight">{q}</h3>
      <div className="grid gap-2.5">
        {order.map((k, i) => {
          const good = done && k === 0, bad = pick === k && !good;
          return (
            <button key={k} type="button" data-opt={k === 0 ? "right" : "other"} disabled={done} onClick={() => { setPick(k); onAnswer(k === 0); }} className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-medium leading-snug transition-colors ${good ? "border-go bg-go-soft" : bad ? "border-[#f0a43a] bg-[#fff4e5]" : done ? "border-line text-ink2" : "border-line bg-white hover:border-ink"}`}>
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${good ? "bg-go text-white" : "bg-mist"}`}>{good ? "✓" : L[i]}</span>
              {answers[k]}
            </button>
          );
        })}
      </div>
      {done && (
        <div className="grid gap-4" role="status">
          <p className={`rounded-2xl px-4 py-3 ${pick === 0 ? "bg-go-soft" : "bg-[#fff4e5]"}`}>
            <b className="font-semibold">{pick === 0 ? "Right." : "Not this one."}</b> {pick !== 0 && <>The answer is <b className="font-semibold">{answers[0]}</b>. </>}
            {why}
          </p>
          {children}
        </div>
      )}
    </div>
  );
}
