"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useRef, useState } from "react";
import Loader from "@/components/site/Loader";
import { usePhoto } from "@/components/member/Details";
import { browserClient } from "@/lib/browser";
import { mix } from "@/lib/lab";
import { QuizCertificate } from "./EngageDocs";
import PrintSave from "@/components/ui/PrintSave";
import { DIFFICULTY, DIFF_CLS } from "@/lib/quiz-levels";
import { Difficulty, QuizArt } from "./QuizArt";

const sb = () => browserClient();
export const when = (d?: string | null) => (d ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(d)) : "");
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, "0")}`;
const STATE: Record<string, { text: string; cls: string }> = { open: { text: "Open now", cls: "bg-go-soft text-go-deep" }, upcoming: { text: "Coming up", cls: "bg-[#fff6e5] text-[#7a4b00]" }, closed: { text: "Closed", cls: "bg-mist text-ink2" } };

export default function Quizzes({ a }: { a: any }) {
  const [d, setD] = useState<any>(null);
  const [run, setRun] = useState<any>(null);
  const [view, setView] = useState<{ q: any; r: any; cert?: boolean } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const photo = usePhoto(a.profile?.id, a.profile?.photo_updated_at);
  const load = useCallback(async () => {
    const { data } = await sb().rpc("my_quizzes");
    setD(data?.ok ? data : { quizzes: [], failed: true });
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const up = () => window.scrollTo({ top: 0 });
  async function start(q: any) {
    setBusy(q.id);
    setErr("");
    const { data, error } = await sb().rpc("quiz_start", { p_quiz: q.id });
    setBusy("");
    if (error || !data?.ok) return setErr(data?.error ?? "The quiz could not be opened. Check your internet and try again.");
    setRun({ ...data, quiz: q });
    up();
  }
  if (!d) return <Loader size="card" label="Quizzes" />;
  if (run)
    return (
      <Player
        run={run}
        onDone={(r) => {
          setView({ q: run.quiz, r });
          setRun(null);
          load();
          up();
        }}
      />
    );
  if (view) {
    const { q, r } = view;
    return (
      <div className="grid gap-5">
        <button type="button" className="link justify-self-start print:hidden" onClick={() => setView(null)}>All quizzes</button>
        {view.cert ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
              <h2 className="h-card !text-2xl">Your certificate</h2>
              <PrintSave />
            </div>
            <QuizCertificate name={a.profile.full_name} title={q.title} r={r} memberNo={a.membership?.member_no} photo={photo} />
          </>
        ) : (
          <Result q={q} r={r} onCert={() => { setView({ q, r, cert: true }); up(); }} />
        )}
      </div>
    );
  }
  const list: any[] = d.quizzes;
  return (
    <div className="grid gap-5">
      {err && <p role="alert" className="rounded-xl bg-[#fff1ef] px-4 py-3 font-medium text-[#8f1a11]">{err}</p>}
      {d.failed ? (
        <p className="card p-6 text-ink2">The quizzes could not be loaded. Refresh the page to try again.</p>
      ) : list.length === 0 ? (
        <div className="card p-6 sm:p-8">
          <h2 className="h-card !text-2xl">No quiz is open right now</h2>
          <p className="mt-2 max-w-2xl text-ink2">GRAAS announces quizzes from time to time, by email and here. Each one gives a certificate{d.group ? "" : ". Quizzes are for active members"}.</p>
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {list.map((q) => {
            const best = [...q.mine].sort((x: any, y: any) => (y.score ?? 0) - (x.score ?? 0))[0];
            const cert = q.mine.find((x: any) => x.certificate_no);
            const left = q.attempts - q.mine.length;
            return (
              <li key={q.id} className="card flex flex-col gap-4 p-5 sm:p-6">
                <div>
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={`rounded-full px-2.5 py-0.5 font-semibold ${STATE[q.state].cls}`}>{STATE[q.state].text}</span>
                    {q.topic && <span className="text-ink2">{q.topic}</span>}
                  </p>
                  <h2 className="h-card mt-2 !text-xl">{q.title}</h2>
                  {q.summary && <p className="mt-1 text-ink2">{q.summary}</p>}
                </div>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  {[["Questions", q.questions], ["Time", q.minutes ? `${q.minutes} min` : "No limit"], [q.points ? "Points" : "Tries", q.points ? `${q.points}${q.merit_points ? ` + ${q.merit_points}` : ""}` : q.attempts]].map(([k, v]) => (
                    <div key={k as string} className="rounded-xl bg-mist px-3 py-2">
                      <dt className="text-ink2">{k}</dt>
                      <dd className="font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-sm text-ink2">
                  {q.state === "upcoming" ? `Opens ${when(q.opens_at)}` : q.state === "open" ? (q.closes_at ? `Open until ${when(q.closes_at)}` : "Open until GRAAS closes it") : `Closed ${when(q.closes_at)}`}, India time.
                  {q.merit_percent ? ` Score ${q.merit_percent}% or more for a Certificate of Merit.` : ""}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-3">
                  {q.state === "open" && (left > 0 || q.running) && (
                    <button type="button" className="btn btn-primary" disabled={busy === q.id} onClick={() => start(q)}>{busy === q.id ? "Opening…" : q.running ? "Continue" : best ? "Try again" : "Start the quiz"}</button>
                  )}
                  {best && <button type="button" className="btn btn-ghost" onClick={() => { setView({ q, r: best }); up(); }}>My result{best.score != null ? `: ${best.score} of ${best.total}` : ""}</button>}
                  {cert && <button type="button" className="btn btn-ghost" onClick={() => { setView({ q, r: cert, cert: true }); up(); }}>Certificate</button>}
                </div>
                {q.board?.length > 0 && (
                  <div className="border-t border-line pt-3">
                    <p className="text-sm font-semibold">Top scores</p>
                    <ol className="mt-2 grid gap-1 text-[0.95rem]">
                      {q.board.slice(0, 5).map((b: any) => (
                        <li key={b.rank} className="flex justify-between gap-3"><span><span className="readout mr-2 text-ink2">{b.rank}</span>{b.name}</span><span className="readout">{b.score} of {b.total}, {clock(b.seconds)}</span></li>
                      ))}
                    </ol>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Player({ run, onDone }: { run: any; onDone: (r: any) => void }) {
  const qs: any[] = run.questions;
  // "The same for everyone" keeps the answers in place too, so a class can do it together.
  const [orders] = useState(() => qs.map((q) => { const k = q.options.map((_: any, i: number) => i) as number[]; return run.fixed ? k : mix(k); }));
  const [hint, setHint] = useState<Record<string, boolean>>({});
  const [ans, setAns] = useState<Record<string, number>>({});
  const [i, setI] = useState(0);
  const [left, setLeft] = useState<number | null>(run.left);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState(false);
  const sent = useRef(false);
  const latest = useRef(ans);
  useEffect(() => {
    latest.current = ans;
  }, [ans]);
  const send = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    const { data, error } = await sb().rpc("quiz_submit", { p_attempt: run.attempt, p_answers: latest.current });
    setBusy(false);
    if (error || !data?.ok) {
      sent.current = false;
      return setErr(data?.error ?? "Your answers could not be sent. Check your internet and press Finish again. They are still here.");
    }
    onDone(data.result);
  }, [run.attempt, onDone]);
  useEffect(() => {
    if (run.left == null) return;
    const end = Date.now() + run.left * 1000;
    const t = window.setInterval(() => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        window.clearInterval(t);
        send();
      }
    }, 500);
    return () => window.clearInterval(t);
  }, [run.left, send]);
  const top = useRef<HTMLDivElement>(null), strip = useRef<HTMLDivElement>(null);
  /** Another question: its number comes into view, and on a phone the page goes back up to the question. */
  const go = (k: number) => {
    setI(k);
    setAsk(false);
    requestAnimationFrame(() => {
      const box = strip.current, b = box?.children[k] as HTMLElement | undefined;
      if (box && b) box.scrollTo({ left: b.offsetLeft - box.offsetLeft - box.clientWidth / 2 + b.clientWidth / 2 });
      if ((top.current?.getBoundingClientRect().top ?? 999) < 140) top.current?.scrollIntoView({ block: "start" });
    });
  };
  const q = qs[i], n = Object.keys(ans).length;
  return (
    <div className="card [overflow:clip]">
      <div className="sticky top-[4.5rem] z-10 flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-3 sm:px-7 sm:py-4">
        <p className="min-w-0 truncate font-semibold max-sm:text-sm">{run.title}</p>
        <p className="flex shrink-0 items-center gap-3 text-sm text-ink2">
          <span>{n} of {qs.length}<span className="max-sm:sr-only"> answered</span></span>
          {left != null && <span className={`readout rounded-full px-3 py-1 text-base font-semibold ${left <= 60 ? "bg-[#fff1ef] text-[#8f1a11]" : "bg-mist text-ink"}`} role="timer">{clock(left)}</span>}
        </p>
      </div>
      <div className="grid gap-6 p-5 sm:p-7">
        <div ref={strip} className="flex gap-1.5 max-sm:-mx-1 max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-1 sm:flex-wrap" aria-label="Questions">
          {qs.map((x, k) => (
            <button key={x.id} type="button" aria-label={`Question ${k + 1}${ans[x.id] != null ? ", answered" : ""}`} aria-current={k === i ? "step" : undefined} onClick={() => go(k)} className={`readout h-10 w-10 shrink-0 rounded-xl text-sm font-semibold ${k === i ? "bg-ink text-white" : ans[x.id] != null ? "bg-go-soft text-go-deep" : "bg-mist text-ink2"}`}>{k + 1}</button>
          ))}
        </div>
        <div ref={top} className="grid scroll-mt-40 gap-4">
          <Difficulty d={q.difficulty} topic={q.topic} />
          <h2 className="max-w-[52ch] text-[clamp(1.2rem,1.05rem+0.7vw,1.55rem)] font-semibold leading-snug tracking-tight">{q.question}</h2>
          <div className={q.art ? "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]" : ""}>
            {q.art && <QuizArt art={q.art} alt={q.alt} className="w-full max-w-[34rem]" />}
            <div className="grid gap-2.5" role="radiogroup" aria-label="Answers">
              {orders[i].map((k, p) => (
                <button key={k} type="button" role="radio" aria-checked={ans[q.id] === k} onClick={() => setAns((x) => ({ ...x, [q.id]: k }))} className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-medium leading-snug transition-colors ${ans[q.id] === k ? "border-ink bg-mist" : "border-line bg-white hover:border-slate5"}`}>
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${ans[q.id] === k ? "bg-ink text-white" : "bg-mist"}`}>{"ABCDEF"[p]}</span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{q.options[k]}</span>
                </button>
              ))}
              {q.hint && (hint[q.id] ? <p role="status" className="rounded-2xl bg-[#fff6dc] px-4 py-3"><b className="font-semibold">Hint:</b> {q.hint}</p>
                : <button type="button" className="btn btn-ghost !min-h-11 justify-self-start" onClick={() => setHint((x) => ({ ...x, [q.id]: true }))}>Show a hint</button>)}
            </div>
          </div>
        </div>
        {err && <p role="alert" className="rounded-xl bg-[#fff1ef] px-4 py-3 font-medium text-[#8f1a11]">{err}</p>}
        {ask ? (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-mist p-4">
            <p className="font-medium">{n < qs.length ? `${qs.length - n} not answered yet. Finish anyway?` : "Send your answers?"}</p>
            <button type="button" className="btn btn-primary !min-h-11" disabled={busy} onClick={send}>{busy ? "Sending…" : "Yes, finish"}</button>
            <button type="button" className="btn btn-ghost !min-h-11" onClick={() => setAsk(false)}>Go back</button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-ghost" disabled={i === 0} onClick={() => go(i - 1)}>Back</button>
            {i + 1 < qs.length && <button type="button" className="btn btn-primary" onClick={() => go(i + 1)}>Next</button>}
            <button type="button" className={`btn ${i + 1 < qs.length ? "btn-ghost" : "btn-primary"}`} onClick={() => setAsk(true)}>Finish</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Result({ q, r, onCert }: { q: any; r: any; onCert: () => void }) {
  const parts = r.review ? [1, 2, 3, 4].map((d) => ({ d, all: r.review.filter((x: any) => x.difficulty === d) })).filter((x) => x.all.length) : [];
  return (
    <div className="grid gap-5">
      <div className="card grid gap-4 p-6 sm:p-8">
        <p className="text-ink2">{q.title}</p>
        {r.score == null ? (
          <h2 className="h-card !text-2xl">Your answers are in. {q.answers === "close" ? "Scores appear when the quiz closes." : "Thank you for taking part."}</h2>
        ) : (
          <div className="flex flex-wrap items-center gap-5">
            <p className="readout text-5xl font-semibold tracking-tight">{r.score}<span className="text-2xl text-ink2"> of {r.total}</span></p>
            <div>
              <h2 className="h-card !text-2xl">{r.merit ? "Certificate of Merit earned" : "Thank you for taking part"}</h2>
              <p className="text-ink2">Finished in {clock(r.seconds)}{r.over_time ? ", after the time limit, so this try is not ranked" : ""}.</p>
            </div>
          </div>
        )}
        {parts.length > 1 && (
          <ul className="flex flex-wrap gap-2 text-sm" aria-label="Right answers by difficulty">
            {parts.map(({ d, all }) => <li key={d} className={`rounded-full px-3 py-1 font-semibold ${DIFF_CLS[d]}`}>{DIFFICULTY[d]}: {all.filter((x: any) => x.picked === x.answer).length} of {all.length}</li>)}
          </ul>
        )}
        {r.certificate_no && <p><button type="button" className="btn btn-primary" onClick={onCert}>Open my certificate</button></p>}
      </div>
      {r.review && (
        <ol className="grid gap-3">
          {r.review.map((x: any, k: number) => {
            const ok = x.picked === x.answer;
            return (
              <li key={k} className={x.art ? "card grid items-start gap-4 p-5 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]" : "card p-5"}>
                {x.art && <QuizArt art={x.art} alt={x.alt} solved className="max-w-[24rem]" />}
                <div className="min-w-0">
                <Difficulty d={x.difficulty} topic={x.topic} />
                <p className={`font-semibold ${x.difficulty ? "mt-2" : ""}`}>{k + 1}. {x.question}</p>
                <p className={`mt-2 ${ok ? "text-go-deep" : ""}`}>{ok ? "Right: " : "Answer: "}<b className="font-semibold">{x.options[x.answer]}</b></p>
                {!ok && <p className="text-ink2">{x.picked == null ? "You did not answer this one." : `You chose: ${x.options[x.picked]}`}</p>}
                {x.reason && <p className="mt-1 text-ink2">{x.art ? <b className="font-semibold text-ink">Solution: </b> : null}{x.reason}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
