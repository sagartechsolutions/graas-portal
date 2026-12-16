"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import Loader from "@/components/site/Loader";
import { SERIES, doneCount, isJunior, questionOfDay, type Lab, type SeriesId } from "@/lib/lab";
import { LANGS } from "@/lib/lab-lang/card";
import Arm from "./Arm";
import Build from "./Build";
import Code from "./Code";
import Power from "./Power";
import Quiz, { Question } from "./Quiz";
import Robot from "./Robot";
import Sense from "./Sense";
import { Badge, Confetti, ReadAloud, SoundButton, Tip, play } from "./kit";
import { LangChips, LangProvider, LangSelect, useT } from "./lang";
import { shareRobot } from "./share";
import { saveError, type LabApi } from "./useLab";

/*
 * GRAAS Robo Lab, only for school students (16 Dec 2026, Sagar: robot assembly game, questions on basic knowledge, very
 * interactive, right answers shown, a participation certificate after the series, nobody fails).
 * Five series, each: learn (three cards), play (a game), five questions, badge. All five give the certificate.
 * All words come from src/lib/lab-lang (English, Marathi, Hindi); the certificate itself stays in English.
 */

type LabProps = { a: any; api: LabApi; go: (tab: string) => void; openCertificate: () => void };

export default function RoboLab(p: LabProps) {
  return (
    <LangProvider uid={p.a.profile.id}>
      <TheLab {...p} />
    </LangProvider>
  );
}

function TheLab({ a, api, go, openCertificate }: LabProps) {
  const { lang } = useT();
  const [at, setAt] = useState<SeriesId | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const junior = isJunior(a.profile.study_year);
  const { lab } = api;
  const open = (id: SeriesId | null) => {
    setAt(id);
    window.setTimeout(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };
  if (api.failed) return <div className="card p-6 sm:p-8"><Tip tone="oops">{LANGS[lang].down}</Tip></div>;
  if (!lab) return <Loader size="card" label={LANGS[lang].opening} />;
  return (
    <div ref={top} className="scroll-mt-24">
      {at ? <Play key={at} s={SERIES.find((x) => x.id === at)!} lab={lab} api={api} junior={junior} close={() => open(null)} openSeries={open} openCertificate={openCertificate} /> : <Hub a={a} lab={lab} api={api} junior={junior} open={open} go={go} openCertificate={openCertificate} />}
    </div>
  );
}

/* ---------- the lab's front page ---------- */

function Hub({ a, lab, api, junior, open, go, openCertificate }: { a: any; lab: Lab; api: LabApi; junior: boolean; open: (id: SeriesId) => void; go: (tab: string) => void; openCertificate: () => void }) {
  const { t, lang, setLang } = useT(), w = t.ui, title = LANGS[lang].titles;
  const n = doneCount(lab), next = SERIES.find((s) => !lab.series[s.id]);
  const pic = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState<"saved" | "failed" | null>(null);
  return (
    <div className="grid gap-5">
      <section className="card lab-blueprint relative overflow-hidden">
        <div className="grid items-center gap-x-8 gap-y-2 p-5 sm:p-8 md:grid-cols-[1fr_15rem]">
          <div>
            <LangChips lang={lang} setLang={setLang} label={w.chooseLang} className="mb-4" />
            <h2 className="text-[clamp(1.7rem,1.2rem+2vw,2.7rem)] font-bold leading-tight tracking-tight">{n === 5 ? w.titleDone : n ? w.titleBack : w.titleNew}</h2>
            <p className="mt-2 max-w-lg text-lg text-ink2">{n === 5 ? w.textDone : w.textNew}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              {next ? (
                <button type="button" className="btn btn-primary" onClick={() => open(next.id)}>
                  {n ? w.goOn(title[next.id]) : w.start}
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={openCertificate}>
                  {w.openCertificate}
                </button>
              )}
              <SoundButton />
            </div>
          </div>
          <div className="grid justify-items-center">
            <div ref={pic} className="w-[min(46vw,13rem)]">
              <Robot cfg={lab.robot} alive={!!lab.robot} className={lab.robot ? "" : "opacity-25 grayscale"} title={lab.robot ? `${w.yourRobot} ${lab.robot.name}`.trim() : undefined} />
            </div>
            <p className="text-center font-bold">{lab.robot ? lab.robot.name || w.yourRobot : w.robotWaiting}</p>
            {lab.robot && (
              <div className="mt-1 grid justify-items-center gap-1">
                <button
                  type="button"
                  className="link text-sm"
                  onClick={async () => {
                    const svg = pic.current?.querySelector("svg");
                    if (!svg) return;
                    const r = await shareRobot(svg as SVGSVGElement, lab.robot!, w);
                    setSaid(r === "shared" ? null : r);
                  }}
                >
                  {w.share}
                </button>
                {said && <p className="text-center text-sm text-ink2" role="status">{said === "saved" ? w.shareSaved : w.shareFailed}</p>}
              </div>
            )}
          </div>
        </div>
        <div className="border-t border-line bg-white/80 px-5 py-4 sm:px-8">
          <p className="flex items-center justify-between text-sm font-semibold">
            <span>{w.done(n)}</span>
            <span className="text-ink2">{w.toCertificate(n)}</span>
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
                <Badge id={s.id} lang={lang} earned={!!d} size={78} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink2">{w.seriesTag(s.n, t.series[s.id].tag)}</span>
                  <span className="block text-lg font-bold leading-snug">{title[s.id]}</span>
                  <span className="mt-0.5 block text-[0.95rem] leading-snug text-ink2">{d ? w.earned(d.first_right, d.asked) : t.series[s.id].game}</span>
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
              <span className="block text-lg font-bold">{w.certificate}</span>
              <span className="block text-[0.95rem] leading-snug text-ink2">{lab.certificate_no ? w.certificateOpen : w.certificateLocked}</span>
            </span>
          </button>
        </li>
      </ol>

      <Daily today={a.today} junior={junior} lab={lab} api={api} />
      {!a.profile.photo_updated_at && n > 2 && (
        <p className="card p-5 text-ink2">
          {w.photoNeeded}{" "}
          <button type="button" className="link" onClick={() => go("profile")}>
            {w.photoAdd}
          </button>
        </p>
      )}
    </div>
  );
}

function Daily({ today, junior, lab, api }: { today: string; junior: boolean; lab: Lab; api: LabApi }) {
  const { t } = useT(), w = t.ui;
  const { q, fact } = questionOfDay(t, today, junior);
  const [was] = useState(lab.today_done); // already answered today when the page opened
  const [done, setDone] = useState(false);
  return (
    <section className="card grid gap-5 p-5 sm:p-8 lg:grid-cols-[1.5fr_1fr]">
      <div>
        <p className="mb-3 flex flex-wrap items-center gap-2 font-semibold">
          <Icon name="calendar" size={20} /> {w.daily}
          {lab.days > 0 && (
            <span className="rounded-full bg-[#fff1cc] px-3 py-0.5 text-sm text-[#6b4a00]">
              {lab.streak > 1 ? w.inARow(lab.streak) : w.days(lab.days)}
            </span>
          )}
        </p>
        {was ? (
          <div className="grid gap-3">
            <p className="text-lg font-bold">{q[0]}</p>
            <Tip tone="good">
              <b>{q[1][0]}.</b> {q[2]}
            </Tip>
            <p className="text-ink2">{w.answered}</p>
          </div>
        ) : (
          <Question
            q={q}
            onAnswer={() => {
              setDone(true);
              void api.day();
            }}
          >
            {done ? <p className="text-ink2">{w.tomorrow}</p> : null}
          </Question>
        )}
      </div>
      <div className="grid content-start gap-2 rounded-3xl bg-mist p-5">
        <p className="flex items-center gap-2 font-semibold">
          <Icon name="sparkle" size={20} /> {w.didYouKnow}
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

function Play({ s, lab, api, junior, close, openSeries, openCertificate }: { s: (typeof SERIES)[number]; lab: Lab; api: LabApi; junior: boolean; close: () => void; openSeries: (id: SeriesId) => void; openCertificate: () => void }) {
  const { t, lang } = useT(), w = t.ui, x = t.series[s.id], card = LANGS[lang];
  const [step, setStep] = useState(0);
  const [page, setPage] = useState(0);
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
      <header className="flex flex-wrap items-center gap-x-2.5 gap-y-3 border-b border-line px-4 py-4 sm:gap-x-4 sm:px-7">
        <button type="button" onClick={close} className="inline-flex min-h-11 items-center gap-1.5 font-semibold" aria-label={w.backToLab}>
          <span className="rotate-180">
            <Icon name="arrow" size={20} />
          </span>
          <span className="max-[379px]:hidden">{w.lab}</span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink2">{w.seriesOf(s.n)}</p>
          <h2 className="text-lg font-bold leading-tight tracking-tight sm:text-xl">{card.titles[s.id]}</h2>
        </div>
        <span className="flex gap-1.5 sm:gap-2">
          <LangSelect />
          <SoundButton />
        </span>
        <ol className="grid w-full grid-cols-4 gap-1.5 text-center text-[0.8rem] font-semibold sm:text-sm">
          {w.steps.map((name, i) => (
            <li key={i} aria-current={i === step ? "step" : undefined} className={`border-t-4 pt-1.5 ${i < step ? "border-go text-go-deep" : i === step ? "border-sun" : "border-line text-slate5"}`}>
              {name}
            </li>
          ))}
        </ol>
      </header>
      <div className="p-4 sm:p-7">
        {step === 0 && (
          <div className="grid gap-6 md:grid-cols-[14rem_1fr] md:items-center">
            <Robot cfg={lab.robot} alive className="mx-auto w-[min(30vw,12rem)] md:w-48" />
            <div className="grid gap-4">
              <div className="relative rounded-3xl bg-mist p-5 sm:p-7" key={page}>
                <p className="readout text-sm text-ink2">
                  {page + 1} / {x.learn.length}
                </p>
                <h3 className="mt-1 text-[clamp(1.3rem,1.1rem+1vw,1.8rem)] font-bold tracking-tight">{x.learn[page][0]}</h3>
                <p className="mt-2 text-lg leading-relaxed text-ink2">{x.learn[page][1]}</p>
                <div className="mt-4">
                  <ReadAloud text={x.learn[page].join(". ")} />
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {page > 0 && (
                  <button type="button" className="btn btn-ghost" onClick={() => setPage(page - 1)}>
                    {w.back}
                  </button>
                )}
                <button type="button" className="btn btn-primary" onClick={() => (play("tap"), page + 1 < x.learn.length ? setPage(page + 1) : to(1))}>
                  {page + 1 < x.learn.length ? w.next : w.play}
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
        {step === 2 && <Quiz bank={junior ? x.junior : x.senior} onDone={finish} />}
        {step === 3 && res && (
          <div className="grid justify-items-center gap-4 py-4 text-center">
            {save.busy ? (
              <Loader size="card" label={w.saving} className="w-full !shadow-none" />
            ) : save.error ? (
              <>
                <Tip tone="oops">
                  {saveError(save.error, t)} {w.stillHere}
                </Tip>
                <button type="button" className="btn btn-primary" onClick={() => finish(res.right, res.asked)}>
                  {w.saveAgain}
                </button>
              </>
            ) : (
              <>
                <Confetti />
                <Badge id={s.id} lang={lang} earned size={150} className="lab-pop" />
                <h3 className="text-3xl font-bold tracking-tight">{card.badges[s.id]}</h3>
                <p className="max-w-md text-lg text-ink2">
                  {res.right === res.asked ? w.allRight : w.someRight(res.right, res.asked)} {lab.certificate_no ? w.allSeriesDone : w.done(doneCount(lab))}
                </p>
                {lab.certificate_no && (save.fresh || !next) ? (
                  <button type="button" className="btn btn-primary" onClick={openCertificate}>
                    {save.fresh ? w.openCertificate : w.seeCertificate}
                  </button>
                ) : (
                  next && (
                    <button type="button" className="btn btn-primary" onClick={() => openSeries(next.id)}>
                      {w.nextSeries(card.titles[next.id])}
                    </button>
                  )
                )}
                <button type="button" className="link" onClick={close}>
                  {w.backToLab}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
