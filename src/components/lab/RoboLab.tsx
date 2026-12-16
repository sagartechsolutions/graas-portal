"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import Loader from "@/components/site/Loader";
import { SERIES, doneCount, isJunior, questionOfDay, type Lab, type Series, type SeriesId } from "@/lib/lab";
import Arm from "./Arm";
import Build from "./Build";
import Code from "./Code";
import Power from "./Power";
import Quiz, { Question } from "./Quiz";
import Robot from "./Robot";
import Sense from "./Sense";
import { Badge, Confetti, ReadAloud, SoundButton, Tip, play } from "./kit";
import { shareRobot } from "./share";
import type { LabApi } from "./useLab";

/*
 * GRAAS Robo Lab, only for school students (16 Dec 2026, Sagar: robot assembly game, questions on basic knowledge, very
 * interactive, right answers shown, a participation certificate after the series, nobody fails).
 * Five series, each: learn (three cards), play (a game), five questions, badge. All five give the certificate.
 */

export default function RoboLab({ a, api, go, openCertificate }: { a: any; api: LabApi; go: (tab: string) => void; openCertificate: () => void }) {
  const [at, setAt] = useState<SeriesId | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const junior = isJunior(a.profile.study_year);
  const { lab } = api;
  const open = (id: SeriesId | null) => {
    setAt(id);
    window.setTimeout(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };
  if (api.failed) return <div className="card p-6 sm:p-8"><Tip tone="oops">The Robo Lab could not open just now. Check your internet and open this page again.</Tip></div>;
  if (!lab) return <Loader size="card" label="Opening the lab" />;
  return (
    <div ref={top} className="scroll-mt-24">
      {at ? <Play key={at} s={SERIES.find((x) => x.id === at)!} lab={lab} api={api} junior={junior} close={() => open(null)} openSeries={open} openCertificate={openCertificate} /> : <Hub a={a} lab={lab} api={api} junior={junior} open={open} go={go} openCertificate={openCertificate} />}
    </div>
  );
}

/* ---------- the lab's front page ---------- */

function Hub({ a, lab, api, junior, open, go, openCertificate }: { a: any; lab: Lab; api: LabApi; junior: boolean; open: (id: SeriesId) => void; go: (tab: string) => void; openCertificate: () => void }) {
  const n = doneCount(lab), next = SERIES.find((s) => !lab.series[s.id]);
  const pic = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState<string | null>(null);
  return (
    <div className="grid gap-5">
      <section className="card lab-blueprint relative overflow-hidden">
        <div className="grid items-center gap-x-8 gap-y-2 p-5 sm:p-8 md:grid-cols-[1fr_15rem]">
          <div>
            <h2 className="text-[clamp(1.7rem,1.2rem+2vw,2.7rem)] font-bold leading-tight tracking-tight">{n === 5 ? "You finished the Robo Lab!" : n ? `Welcome back to the Robo Lab` : "Welcome to the Robo Lab"}</h2>
            <p className="mt-2 max-w-lg text-lg text-ink2">{n === 5 ? "All five badges are yours, and so is the certificate. Play any series again whenever you like." : "Build a robot, give it senses, power it, code it and load boxes with a robot arm. Five series, five badges, one certificate. You cannot fail: a wrong answer simply shows you the right one."}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              {next ? (
                <button type="button" className="btn btn-primary" onClick={() => open(next.id)}>
                  {n ? `Continue: ${next.title}` : "Start building"}
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={openCertificate}>
                  Open my certificate
                </button>
              )}
              <SoundButton />
            </div>
          </div>
          <div className="grid justify-items-center">
            <div ref={pic} className="w-[min(46vw,13rem)]">
              <Robot cfg={lab.robot} alive={!!lab.robot} className={lab.robot ? "" : "opacity-25 grayscale"} title={lab.robot ? `Your robot ${lab.robot.name}` : undefined} />
            </div>
            <p className="font-bold">{lab.robot ? lab.robot.name || "Your robot" : "Your robot is waiting to be built"}</p>
            {lab.robot && (
              <div className="mt-1 grid justify-items-center gap-1">
                <button
                  type="button"
                  className="link text-sm"
                  onClick={async () => {
                    const svg = pic.current?.querySelector("svg");
                    if (!svg) return;
                    const r = await shareRobot(svg as SVGSVGElement, lab.robot!);
                    setSaid(r === "saved" ? "Saved as a picture. Show it to your friends!" : r === "failed" ? "The picture could not be made on this device." : null);
                  }}
                >
                  Show my robot to friends
                </button>
                {said && <p className="text-center text-sm text-ink2" role="status">{said}</p>}
              </div>
            )}
          </div>
        </div>
        <div className="border-t border-line bg-white/80 px-5 py-4 sm:px-8">
          <p className="flex items-center justify-between text-sm font-semibold">
            <span>{n === 5 ? "All five series done" : `${n} of 5 series done`}</span>
            <span className="text-ink2">{n === 5 ? "Certificate ready" : `${5 - n} to the certificate`}</span>
          </p>
          <div className="mt-2 flex gap-1.5" aria-hidden="true">
            {SERIES.map((s) => (
              <span key={s.id} className="h-3 flex-1 rounded-full" style={{ background: lab.series[s.id] ? s.color : "#e2e4e9" }} />
            ))}
          </div>
        </div>
      </section>

      <ol className="grid gap-3.5 sm:grid-cols-2 2xl:grid-cols-3">
        {SERIES.map((s) => {
          const d = lab.series[s.id];
          return (
            <li key={s.id}>
              <button type="button" data-series={s.id} onClick={() => open(s.id)} className={`card card-lift flex h-full w-full items-center gap-4 p-4 text-left sm:p-5 ${next?.id === s.id ? "ring-2 ring-ink" : ""}`}>
                <Badge id={s.id} earned={!!d} size={78} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink2">
                    Series {s.n}: {s.tag}
                  </span>
                  <span className="block text-lg font-bold leading-snug">{s.title}</span>
                  <span className="mt-0.5 block text-[0.95rem] leading-snug text-ink2">{d ? `Badge earned. ${d.first_right} of ${d.asked} right the first time. Play again?` : s.game}</span>
                </span>
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" disabled={!lab.certificate_no} onClick={openCertificate} className={`flex h-full w-full items-center gap-4 rounded-[20px] border-2 p-4 text-left sm:p-5 ${lab.certificate_no ? "border-go bg-go-soft" : "border-dashed border-slate3 bg-white/60"}`}>
            <span className={`grid h-[4.6rem] w-[4.6rem] shrink-0 place-items-center rounded-full ${lab.certificate_no ? "bg-go text-white" : "bg-mist text-slate5"}`}>
              <Icon name={lab.certificate_no ? "certificate" : "lock"} size={30} />
            </span>
            <span>
              <span className="block text-lg font-bold">Robo Lab certificate</span>
              <span className="block text-[0.95rem] leading-snug text-ink2">{lab.certificate_no ? "Open, print or save it as PDF." : "Opens when all five series are done."}</span>
            </span>
          </button>
        </li>
      </ol>

      <Daily today={a.today} junior={junior} lab={lab} api={api} />
      {!a.profile.photo_updated_at && n > 2 && (
        <p className="card p-5 text-ink2">
          Your certificate carries your photo.{" "}
          <button type="button" className="link" onClick={() => go("profile")}>
            Add your photo now
          </button>{" "}
          so that it is ready in time.
        </p>
      )}
    </div>
  );
}

function Daily({ today, junior, lab, api }: { today: string; junior: boolean; lab: Lab; api: LabApi }) {
  const [{ q, fact }] = useState(() => questionOfDay(today, junior));
  const [was] = useState(lab.today_done); // already answered today when the page opened
  const [done, setDone] = useState(false);
  return (
    <section className="card grid gap-5 p-5 sm:p-8 lg:grid-cols-[1.5fr_1fr]">
      <div>
        <p className="mb-3 flex flex-wrap items-center gap-2 font-semibold">
          <Icon name="calendar" size={20} /> Question of the day
          {lab.days > 0 && (
            <span className="rounded-full bg-[#fff1cc] px-3 py-0.5 text-sm text-[#6b4a00]">
              {lab.streak > 1 ? `${lab.streak} days in a row` : `${lab.days} ${lab.days === 1 ? "day" : "days"} of learning`}
            </span>
          )}
        </p>
        {was ? (
          <div className="grid gap-3">
            <p className="text-lg font-bold">{q.q}</p>
            <Tip tone="good">
              <b>{q.a[0]}.</b> {q.why}
            </Tip>
            <p className="text-ink2">You have answered today. A new question comes tomorrow.</p>
          </div>
        ) : (
          <Question
            q={q}
            onAnswer={() => {
              setDone(true);
              void api.day();
            }}
          >
            {done ? <p className="text-ink2">A new question comes tomorrow.</p> : null}
          </Question>
        )}
      </div>
      <div className="grid content-start gap-2 rounded-3xl bg-mist p-5">
        <p className="flex items-center gap-2 font-semibold">
          <Icon name="sparkle" size={20} /> Did you know?
        </p>
        <p className="text-lg leading-relaxed">{fact}</p>
        <div>
          <ReadAloud text={fact} />
        </div>
      </div>
    </section>
  );
}

/* ---------- one series ---------- */

const STEPS = ["Learn", "Play", "Questions", "Badge"] as const;

function Play({ s, lab, api, junior, close, openSeries, openCertificate }: { s: Series; lab: Lab; api: LabApi; junior: boolean; close: () => void; openSeries: (id: SeriesId) => void; openCertificate: () => void }) {
  const [step, setStep] = useState(0);
  const [card, setCard] = useState(0);
  const [res, setRes] = useState<{ right: number; asked: number } | null>(null);
  const [save, setSave] = useState<{ busy: boolean; error: string | null; fresh?: boolean }>({ busy: false, error: null });
  const box = useRef<HTMLDivElement>(null);
  const to = (n: number) => {
    setStep(n);
    window.setTimeout(() => box.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };
  async function finish(right: number, asked: number) {
    setRes({ right, asked });
    setSave({ busy: true, error: null });
    to(3);
    const r = await api.finish(s.id, right, asked);
    setSave({ busy: false, error: r.error, fresh: r.fresh });
    if (!r.error) play("win");
  }
  const next = SERIES.find((x) => x.id !== s.id && !lab.series[x.id]);
  const game = () => to(2);
  return (
    <section ref={box} className="card relative scroll-mt-24 overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line px-4 py-4 sm:px-7">
        <button type="button" onClick={close} className="inline-flex min-h-11 items-center gap-1.5 font-semibold" aria-label="Back to the lab">
          <span className="rotate-180">
            <Icon name="arrow" size={20} />
          </span>
          Lab
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink2">Series {s.n} of 5</p>
          <h2 className="text-lg font-bold leading-tight tracking-tight sm:text-xl">{s.title}</h2>
        </div>
        <SoundButton />
        <ol className="grid w-full grid-cols-4 gap-1.5 text-center text-[0.8rem] font-semibold sm:text-sm">
          {STEPS.map((x, i) => (
            <li key={x} aria-current={i === step ? "step" : undefined} className={`border-t-4 pt-1.5 ${i < step ? "border-go text-go-deep" : i === step ? "border-sun" : "border-line text-slate5"}`}>
              {x}
            </li>
          ))}
        </ol>
      </header>
      <div className="p-4 sm:p-7">
        {step === 0 && (
          <div className="grid gap-6 md:grid-cols-[14rem_1fr] md:items-center">
            <Robot cfg={lab.robot} alive className="mx-auto w-[min(30vw,12rem)] md:w-48" />
            <div className="grid gap-4">
              <div className="relative rounded-3xl bg-mist p-5 sm:p-7" key={card}>
                <p className="readout text-sm text-ink2">
                  {card + 1} / {s.learn.length}
                </p>
                <h3 className="mt-1 text-[clamp(1.3rem,1.1rem+1vw,1.8rem)] font-bold tracking-tight">{s.learn[card].t}</h3>
                <p className="mt-2 text-lg leading-relaxed text-ink2">{s.learn[card].d}</p>
                <div className="mt-4">
                  <ReadAloud text={`${s.learn[card].t}. ${s.learn[card].d}`} />
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {card > 0 && (
                  <button type="button" className="btn btn-ghost" onClick={() => setCard(card - 1)}>
                    Back
                  </button>
                )}
                <button type="button" className="btn btn-primary" onClick={() => (play("tap"), card + 1 < s.learn.length ? setCard(card + 1) : to(1))}>
                  {card + 1 < s.learn.length ? "Next" : "Play"}
                </button>
              </div>
            </div>
          </div>
        )}
        {step === 1 &&
          (s.id === "build" ? (
            <Build cfg={lab.robot} onDesign={api.saveRobot} onDone={game} />
          ) : s.id === "sense" ? (
            <Sense cfg={lab.robot} onDone={game} />
          ) : s.id === "power" ? (
            <Power cfg={lab.robot} onDone={game} />
          ) : s.id === "code" ? (
            <Code cfg={lab.robot} onDone={game} />
          ) : (
            <Arm cfg={lab.robot} onDone={game} />
          ))}
        {step === 2 && <Quiz bank={junior ? s.junior : s.senior} onDone={finish} />}
        {step === 3 && res && (
          <div className="grid justify-items-center gap-4 py-4 text-center">
            {save.busy ? (
              <Loader size="card" label="Saving your badge" className="w-full !shadow-none" />
            ) : save.error ? (
              <>
                <Tip tone="oops">{save.error} Your answers are still here.</Tip>
                <button type="button" className="btn btn-primary" onClick={() => finish(res.right, res.asked)}>
                  Save my badge again
                </button>
              </>
            ) : (
              <>
                <Confetti />
                <Badge id={s.id} earned size={150} className="lab-pop" />
                <h3 className="text-3xl font-bold tracking-tight">{s.badge}</h3>
                <p className="max-w-md text-lg text-ink2">
                  {res.right === res.asked ? "All five right the first time. Excellent!" : `${res.right} of ${res.asked} right the first time, and ${res.asked - res.right} new ${res.asked - res.right === 1 ? "thing" : "things"} learnt.`} {lab.certificate_no ? "All five series are done." : `${doneCount(lab)} of 5 series done.`}
                </p>
                {lab.certificate_no && (save.fresh || !next) ? (
                  <button type="button" className="btn btn-primary" onClick={openCertificate}>
                    {save.fresh ? "Open my certificate" : "See my certificate"}
                  </button>
                ) : (
                  next && (
                    <button type="button" className="btn btn-primary" onClick={() => openSeries(next.id)}>
                      Next series: {next.title}
                    </button>
                  )
                )}
                <button type="button" className="link" onClick={close}>
                  Back to the lab
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
