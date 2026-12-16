"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useRef, useState } from "react";
import Loader from "@/components/site/Loader";
import Icon from "@/components/ui/Icon";
import { browserClient } from "@/lib/browser";
import { mix } from "@/lib/lab";
import { SKILL_ASK, SKILL_PARTS, type Skill, type SkillId, type SkillPart } from "@/lib/skills";
import { PracticeQuestion } from "./Question";

/** The student's record: which parts are done, and the certificate number after all five. */
export function useSkill(on: boolean) {
  const [skill, setSkill] = useState<Skill | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!on) return;
    let live = true;
    browserClient().rpc("skill_state").then(({ data, error }: any) => {
      if (!live) return;
      if (error || !data?.ok) setFailed(true);
      else setSkill(data.skill);
    });
    return () => {
      live = false;
    };
  }, [on]);
  const finish = useCallback(async (s: SkillId, right: number, asked: number) => {
    const { data, error } = await browserClient().rpc("skill_finish", { p_series: s, p_right: right, p_asked: asked });
    if (error || !data?.ok) return { error: (data?.error as string) ?? "This could not be saved. Check your internet and try again." };
    setSkill(data.skill);
    return { error: null, fresh: !!data.certificate_new };
  }, []);
  return { skill, failed, finish };
}
export type SkillApi = ReturnType<typeof useSkill>;
export const skillDone = (s?: Skill | null) => Object.keys(s?.series ?? {}).length;

export default function SkillSeries({ api, openCertificate }: { api: SkillApi; openCertificate: () => void }) {
  const [open, setOpen] = useState<SkillPart | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const show = (p: SkillPart | null) => {
    setOpen(p);
    window.setTimeout(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };
  if (api.failed) return <p className="card p-6 text-ink2">The skill series could not be opened. Refresh the page to try again.</p>;
  if (!api.skill) return <Loader size="card" label="Skill series" />;
  const n = skillDone(api.skill), next = SKILL_PARTS.find((p) => !api.skill!.series[p.id]);
  return (
    <div ref={top} className="scroll-mt-24">
      {open ? (
        <Part key={open.id} part={open} api={api} onBack={() => show(null)} onNext={() => { const x = SKILL_PARTS.find((p) => p.id !== open.id && !api.skill!.series[p.id]); show(x ?? null); }} openCertificate={openCertificate} />
      ) : (
        <div className="grid gap-5">
          <div className="relative overflow-hidden rounded-[24px] bg-ink p-6 text-white sm:p-8">
            <div className="relative max-w-2xl">
              <p className="text-sm text-white/70">GRAAS Skill Series, for student members</p>
              <h2 className="mt-1 text-[clamp(1.6rem,1.2rem+1.6vw,2.4rem)] font-semibold leading-tight tracking-tight">{n === 5 ? "All five parts are done. Well worked." : "Five short parts. One certificate."}</h2>
              <p className="mt-2 text-white/80">Read four notes, answer six questions, earn the badge. A wrong answer shows you the right one and why. Nobody fails.</p>
              <div className="mt-5 flex items-center gap-3">
                <span className="flex flex-1 gap-1.5" aria-hidden="true">
                  {SKILL_PARTS.map((p) => (
                    <span key={p.id} className={`h-2 flex-1 rounded-full ${api.skill!.series[p.id] ? "bg-go" : "bg-white/20"}`} />
                  ))}
                </span>
                <span className="readout text-sm">{n} of 5</span>
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                {next && (
                  <button type="button" className="btn btn-light" onClick={() => show(next)}>
                    {n === 0 ? "Start with part 1" : `Continue: ${next.title}`}
                  </button>
                )}
                {n === 5 && (
                  <button type="button" className="btn btn-light" onClick={openCertificate}>
                    Open my certificate
                  </button>
                )}
              </div>
            </div>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {SKILL_PARTS.map((p) => {
              const r = api.skill!.series[p.id];
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => show(p)} className="card card-lift flex h-full w-full flex-col gap-3 p-5 text-left">
                    <span className="flex items-center justify-between gap-3">
                      <span className="grid h-12 w-12 place-items-center rounded-2xl border-2" style={{ borderColor: p.color, color: r ? "#fff" : p.color, background: r ? p.color : "#fff" }}>
                        <Icon name={r ? "check" : p.icon} size={24} />
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r ? "bg-go-soft text-go-deep" : "bg-mist text-ink2"}`}>{r ? `${r.first_right} of ${r.asked} right first time` : "About 6 minutes"}</span>
                    </span>
                    <span>
                      <b className="block text-lg font-semibold">{p.n}. {p.title}</b>
                      <span className="text-[0.95rem] text-ink2">{p.short}</span>
                    </span>
                    <span className="mt-auto pt-1 text-[0.95rem] font-semibold">{r ? "Practise again" : "Start"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function Part({ part, api, onBack, onNext, openCertificate }: { part: SkillPart; api: SkillApi; onBack: () => void; onNext: () => void; openCertificate: () => void }) {
  const [step, setStep] = useState<"read" | "ask" | "done">("read");
  const [list, setList] = useState<{ k: number; order: number[] }[]>([]);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const start = () => {
    setList(mix(part.bank.map((_, k) => k)).slice(0, SKILL_ASK).map((k) => ({ k, order: mix([0, 1, 2, 3]) })));
    setI(0);
    setRight(0);
    setStep("ask");
    top.current?.scrollIntoView({ block: "start" });
  };
  async function save() {
    setBusy(true);
    const r = await api.finish(part.id, right, SKILL_ASK);
    setBusy(false);
    if (r.error) return setErr(r.error);
    setErr("");
    setFresh(!!r.fresh);
    setStep("done");
    top.current?.scrollIntoView({ block: "start" });
  }
  const cur = list[i];
  const q = cur ? part.bank[cur.k] : null;
  const last = i + 1 >= list.length;
  return (
    <div ref={top} className="card scroll-mt-24 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5 sm:px-7">
        <p className="flex items-center gap-3 font-semibold">
          <span className="grid h-10 w-10 place-items-center rounded-xl text-white" style={{ background: part.color }}>
            <Icon name={part.icon} size={22} />
          </span>
          {part.n}. {part.title}
        </p>
        <button type="button" className="btn btn-ghost !min-h-10" onClick={onBack}>All parts</button>
      </div>
      <div className="p-5 sm:p-7">
        {step === "read" && (
          <div className="grid gap-5">
            <ol className="grid gap-3 md:grid-cols-2">
              {part.notes.map(([h, t], n) => (
                <li key={h} className="rounded-2xl bg-mist p-5">
                  <b className="flex items-center gap-2.5 text-lg font-semibold"><span className="readout text-sm" style={{ color: part.color }}>{n + 1}</span>{h}</b>
                  <p className="mt-1.5 text-ink2">{t}</p>
                </li>
              ))}
            </ol>
            <button type="button" className="btn btn-primary justify-self-start" onClick={start}>I have read these. Ask me six questions</button>
          </div>
        )}
        {step === "ask" && q && cur && (
          <div className="grid gap-5">
            <div>
              <div className="flex gap-1.5" aria-hidden="true">
                {list.map((_, k) => <span key={k} className={`h-2 flex-1 rounded-full ${k < i ? "bg-go" : k === i ? "bg-ink" : "bg-line"}`} />)}
              </div>
              <p className="mt-2 text-sm font-semibold text-ink2">{i >= SKILL_ASK ? "Once more, one you missed" : `Question ${i + 1} of ${SKILL_ASK}`}</p>
            </div>
            <PracticeQuestion
              key={i}
              q={q[0]}
              answers={q[1]}
              why={q[2]}
              order={cur.order}
              onAnswer={(ok) => {
                if (i >= SKILL_ASK) return;
                if (ok) setRight((x) => x + 1);
                else setList((x) => [...x, { k: cur.k, order: mix([0, 1, 2, 3]) }]);
              }}
            >
              {err && <p role="alert" className="rounded-xl bg-[#fff1ef] px-4 py-3 font-medium text-[#8f1a11]">{err}</p>}
              <button type="button" className="btn btn-primary justify-self-start" disabled={busy} onClick={() => (last ? save() : setI(i + 1))}>
                {busy ? "Saving…" : last ? "Finish and get the badge" : "Next question"}
              </button>
            </PracticeQuestion>
          </div>
        )}
        {step === "done" && (
          <div className="grid justify-items-center gap-4 py-4 text-center">
            <span className="grid h-24 w-24 place-items-center rounded-full border-4" style={{ borderColor: part.color, color: part.color }}>
              <Icon name={part.icon} size={46} />
            </span>
            <h3 className="text-2xl font-semibold tracking-tight">{part.title}: badge earned</h3>
            <p className="max-w-md text-ink2">You got {right} of {SKILL_ASK} right the first time{right < SKILL_ASK ? ", and now you know the rest" : ""}.{fresh ? " That was the last part, so your certificate is ready." : ""}</p>
            <div className="flex flex-wrap justify-center gap-3">
              {api.skill?.certificate_no ? (
                <button type="button" className="btn btn-primary" onClick={openCertificate}>Open my certificate</button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={onNext}>Next part</button>
              )}
              <button type="button" className="btn btn-ghost" onClick={onBack}>All parts</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
