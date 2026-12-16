"use client";

import { useRef, useState } from "react";
import Loader from "@/components/site/Loader";
import { PracticeQuestion } from "@/components/engage/Question";
import Icon from "@/components/ui/Icon";
import { mix } from "@/lib/lab";
import { PRO_ASK, PRO_PARTS, proBank, proDone, type ProLevel, type ProPart } from "@/lib/prolab";
import { BenchArt } from "./BenchArt";
import ArmBench from "./ArmBench";
import CellBench from "./CellBench";
import ControlBench from "./ControlBench";
import PlcBench from "./PlcBench";
import VisionBench from "./VisionBench";
import type { ProLabApi } from "./useProLab";

const BENCH = { arm: ArmBench, control: ControlBench, plc: PlcBench, vision: VisionBench, cell: CellBench };

export default function ProLab({ api, level, openCertificate }: { api: ProLabApi; level: ProLevel; openCertificate: () => void }) {
  const [open, setOpen] = useState<ProPart | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const show = (p: ProPart | null) => {
    setOpen(p);
    window.setTimeout(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };
  if (api.failed) return <p className="card p-6 text-ink2">The Robo Lab could not be opened. Refresh the page to try again.</p>;
  if (!api.lab) return <Loader size="card" label="Robo Lab" />;
  const done = api.lab.parts, n = proDone(api.lab), next = PRO_PARTS.find((p) => !done[p.id]);
  return (
    <div ref={top} className="scroll-mt-24">
      {open ? (
        <Part key={open.id} part={open} level={level} api={api} onBack={() => show(null)} onNext={() => show(PRO_PARTS.find((p) => p.id !== open.id && !done[p.id]) ?? null)} openCertificate={openCertificate} />
      ) : (
        <div className="grid gap-5">
          <div className="rounded-[24px] bg-ink p-6 text-white sm:p-8">
            <div className="max-w-2xl">
              <p className="text-sm text-white/70">GRAAS Robo Lab, {level === "college" ? "for engineering students" : "for professionals"}</p>
              <h2 className="mt-1 text-[clamp(1.6rem,1.2rem+1.6vw,2.4rem)] font-semibold leading-tight tracking-tight">{n === 5 ? "All five benches are done. Well worked." : "Five working benches. One certificate."}</h2>
              <p className="mt-2 text-white/80">Read four short notes, solve three tasks on the bench, answer five questions. The bench reacts to everything you change, and there is a hint for each task. Nobody fails.</p>
              <div className="mt-5 flex items-center gap-3">
                <span className="flex flex-1 gap-1.5" aria-hidden="true">{PRO_PARTS.map((p) => <span key={p.id} className={`h-2 flex-1 rounded-full ${done[p.id] ? "bg-go" : "bg-white/20"}`} />)}</span>
                <span className="readout text-sm">{n} of 5</span>
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                {next && <button type="button" className="btn btn-light" onClick={() => show(next)}>{n === 0 ? "Start with the robot arm" : `Continue: ${next.title}`}</button>}
                {n === 5 && <button type="button" className="btn btn-light" onClick={openCertificate}>Open my certificate</button>}
              </div>
            </div>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {PRO_PARTS.map((p) => {
              const r = done[p.id];
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => show(p)} className="card card-lift flex h-full w-full flex-col gap-3 p-5 text-left">
                    <span className="rounded-2xl bg-mist px-3 py-2"><BenchArt id={p.id} color={p.color} /></span>
                    <span>
                      <b className="block text-lg font-semibold">{p.n}. {p.title}</b>
                      <span className="text-[0.95rem] text-ink2">{p.short}</span>
                    </span>
                    <span className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[0.95rem] font-semibold">{r ? "Practise again" : "Start"}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r ? "bg-go-soft text-go-deep" : "bg-mist text-ink2"}`}>{r ? `Done, ${r.first_right} of ${r.asked} right first time` : "About 12 minutes"}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            <li className="flex flex-col gap-3 rounded-[22px] border-2 border-dashed border-slate3 p-5">
              <span className="grid h-28 place-items-center text-go-deep"><Icon name="certificate" size={58} strokeWidth={1.3} /></span>
              <span>
                <b className="block text-lg font-semibold">Your certificate</b>
                <span className="text-[0.95rem] text-ink2">{n === 5 ? "Ready in ID and certificates. Anyone can check it by its number or QR code." : `Opens after all five benches. ${5 - n} to go.`}</span>
              </span>
              {n === 5 && <button type="button" className="mt-auto justify-self-start text-left text-[0.95rem] font-semibold underline decoration-go decoration-2 underline-offset-4" onClick={openCertificate}>Open it</button>}
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}

const STEPS = [["read", "Notes"], ["bench", "Bench"], ["ask", "Questions"]] as const;

function Part({ part, level, api, onBack, onNext, openCertificate }: { part: ProPart; level: ProLevel; api: ProLabApi; onBack: () => void; onNext: () => void; openCertificate: () => void }) {
  const [step, setStep] = useState<"read" | "bench" | "ask" | "done">("read");
  const [tasks, setTasks] = useState(0);
  const [list, setList] = useState<{ k: number; order: number[] }[]>([]);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const Bench = BENCH[part.id];
  const go = (s: typeof step) => {
    setStep(s);
    window.setTimeout(() => top.current?.scrollIntoView({ block: "start" }), 20);
  };
  const ask = () => {
    setList(mix(proBank(part, level)).slice(0, PRO_ASK).map((k) => ({ k, order: mix([0, 1, 2, 3]) })));
    setI(0);
    setRight(0);
    setErr("");
    go("ask");
  };
  async function save() {
    setBusy(true);
    const r = await api.finish(part.id, right);
    setBusy(false);
    if (r.error) return setErr(r.error);
    setErr("");
    setFresh(!!r.fresh);
    go("done");
  }
  const cur = list[i], q = cur ? part.bank[cur.k] : null, last = i + 1 >= list.length;
  const notes = [...part.notes, part.more[level]];
  const at = STEPS.findIndex(([s]) => s === step);
  return (
    <div ref={top} className="card scroll-mt-24 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5 sm:px-7">
        <p className="flex items-center gap-3 font-semibold">
          <span className="grid h-10 w-10 place-items-center rounded-xl text-white" style={{ background: part.color }}><Icon name={part.icon} size={22} /></span>
          {part.n}. {part.title}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {step !== "done" && (
            <ol className="flex gap-1.5 text-sm font-semibold">
              {STEPS.map(([s, t], k) => <li key={s} aria-current={k === at ? "step" : undefined} className={`rounded-full px-3 py-1 ${k === at ? "bg-ink text-white" : k < at ? "bg-go-soft text-go-deep" : "bg-mist text-ink2"}`}>{t}</li>)}
            </ol>
          )}
          <button type="button" className="btn btn-ghost !min-h-10" onClick={onBack}>All benches</button>
        </div>
      </div>
      <div className="p-5 sm:p-7">
        {step === "read" && (
          <div className="grid gap-5">
            <ol className="grid gap-3 md:grid-cols-2">
              {notes.map(([h, t], n) => (
                <li key={h} className="rounded-2xl bg-mist p-5">
                  <b className="flex items-center gap-2.5 text-lg font-semibold"><span className="readout text-sm" style={{ color: part.color }}>{n + 1}</span>{h}</b>
                  <p className="mt-1.5 text-ink2">{t}</p>
                </li>
              ))}
            </ol>
            <button type="button" className="btn btn-primary justify-self-start" onClick={() => go("bench")}>Go to the bench</button>
          </div>
        )}
        {step === "bench" && (
          <div className="grid gap-5">
            <Bench level={level} color={part.color} tasks={part.tasks[level]} onDone={setTasks} />
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
              <button type="button" className="btn btn-primary" disabled={tasks < 3} onClick={ask}>Answer five questions</button>
              <button type="button" className="btn btn-ghost" onClick={() => { setTasks(0); go("read"); }}>Back to the notes</button>
              {tasks < 3 && <p className="text-sm text-ink2">{tasks} of 3 tasks done. The questions open after the third.</p>}
            </div>
          </div>
        )}
        {step === "ask" && q && cur && (
          <div className="grid gap-5">
            <div>
              <div className="flex gap-1.5" aria-hidden="true">{list.map((_, k) => <span key={k} className={`h-2 flex-1 rounded-full ${k < i ? "bg-go" : k === i ? "bg-ink" : "bg-line"}`} />)}</div>
              <p className="mt-2 text-sm font-semibold text-ink2">{i >= PRO_ASK ? "Once more, one you missed" : `Question ${i + 1} of ${PRO_ASK}`}</p>
            </div>
            <PracticeQuestion
              key={i}
              q={q[1]}
              answers={q[2]}
              why={q[3]}
              order={cur.order}
              onAnswer={(ok) => {
                if (i >= PRO_ASK) return;
                if (ok) setRight((x) => x + 1);
                else setList((x) => [...x, { k: cur.k, order: mix([0, 1, 2, 3]) }]);
              }}
            >
              {err && <p role="alert" className="rounded-xl bg-[#fff1ef] px-4 py-3 font-medium text-[#8f1a11]">{err}</p>}
              <button type="button" className="btn btn-primary justify-self-start" disabled={busy} onClick={() => (last ? save() : setI(i + 1))}>{busy ? "Saving…" : last ? "Finish this bench" : "Next question"}</button>
            </PracticeQuestion>
          </div>
        )}
        {step === "done" && (
          <div className="grid justify-items-center gap-4 py-4 text-center">
            <span className="grid h-24 w-24 place-items-center rounded-full border-4" style={{ borderColor: part.color, color: part.color }}><Icon name={part.icon} size={46} /></span>
            <h3 className="text-2xl font-semibold tracking-tight">{part.title}: done</h3>
            <p className="max-w-md text-ink2">Three tasks solved on the bench, and {right} of {PRO_ASK} answers right the first time{right < PRO_ASK ? ". You now know the rest too" : ""}.{fresh ? " That was the last bench, so your certificate is ready." : ""}</p>
            <div className="flex flex-wrap justify-center gap-3">
              {api.lab?.certificate_no ? <button type="button" className="btn btn-primary" onClick={openCertificate}>Open my certificate</button> : <button type="button" className="btn btn-primary" onClick={onNext}>Next bench</button>}
              <button type="button" className="btn btn-ghost" onClick={onBack}>All benches</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
