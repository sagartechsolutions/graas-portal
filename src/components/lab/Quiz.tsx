"use client";

import { useState } from "react";
import { mix, type Q } from "@/lib/lab";
import { ReadAloud, Tip, play, useTop } from "./kit";
import { useT } from "./lang";

/* Questions and answers are remembered by their number, not their words, so a student can change the language in the
   middle of a question and carry on. */

/** One question with instant feedback. A wrong answer shows the right one and the reason. Answer 0 is the right one. */
export function Question({ q: [q, answers, why], onAnswer, children }: { q: Q; onAnswer: (right: boolean) => void; children?: React.ReactNode }) {
  const { t } = useT();
  const [opts] = useState(() => mix(answers.map((_, k) => k)));
  const [pick, setPick] = useState<number | null>(null);
  const done = pick !== null, right = pick === 0;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="max-w-[34ch] text-[clamp(1.25rem,1.05rem+0.9vw,1.7rem)] font-bold leading-snug tracking-tight">{q}</h3>
        <ReadAloud text={`${q} ${opts.map((k, i) => t.ui.option(t.ui.letters[i], answers[k])).join(" ")}`} />
      </div>
      <div className="grid gap-2.5">
        {opts.map((k, i) => {
          const good = done && k === 0, bad = pick === k && !good;
          return (
            <button
              key={k}
              type="button"
              data-opt={k === 0 ? "right" : "other"}
              disabled={done}
              onClick={() => {
                setPick(k);
                play(k === 0 ? "good" : "oops");
                onAnswer(k === 0);
              }}
              className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-lg font-medium leading-snug transition-colors ${good ? "border-go bg-go-soft" : bad ? "border-[#f0a43a] bg-[#fff4e5]" : done ? "border-line text-ink2" : "border-line bg-white hover:border-ink"}`}
            >
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${good ? "bg-go text-white" : "bg-mist"}`}>{good ? "✓" : t.ui.letters[i]}</span>
              {answers[k]}
            </button>
          );
        })}
      </div>
      {done && (
        <div className="grid gap-3" role="status">
          <Tip tone={right ? "good" : "oops"}>
            <b>{right ? t.ui.right : t.ui.goodTry}</b> {!right && `${t.ui.answerIs(answers[0])} `}
            {why}
          </Tip>
          {children}
        </div>
      )}
    </div>
  );
}

/** Five questions. The ones missed come back once more at the end, so everybody leaves knowing the answers. */
export default function Quiz({ bank, onDone }: { bank: Q[]; onDone: (right: number, asked: number) => void }) {
  const { t } = useT();
  const [list, setList] = useState<number[]>(() => mix(bank.map((_, k) => k)).slice(0, 5));
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(false);
  const again = i >= 5;
  const top = useTop(i);
  return (
    <div ref={top} className="grid scroll-mt-24 gap-5">
      <div>
        <div className="flex gap-1.5" aria-hidden="true">
          {list.map((_, k) => (
            <span key={k} className={`h-2 flex-1 rounded-full ${k < i || (k === i && answered) ? "bg-go" : k === i ? "bg-sun" : "bg-line"}`} />
          ))}
        </div>
        <p className="mt-2 text-sm font-semibold text-ink2">{again ? t.ui.onceMore : t.ui.question(i + 1)}</p>
      </div>
      <Question
        key={i}
        q={bank[list[i]]}
        onAnswer={(ok) => {
          setAnswered(true);
          if (again) return;
          if (ok) setRight(right + 1);
          else setList([...list, list[i]]);
        }}
      >
        <button
          type="button"
          className="btn btn-primary justify-self-start"
          onClick={() => {
            if (i + 1 >= list.length) return onDone(right, 5);
            setI(i + 1);
            setAnswered(false);
          }}
        >
          {i + 1 >= list.length ? t.ui.getBadge : t.ui.next}
        </button>
      </Question>
    </div>
  );
}
