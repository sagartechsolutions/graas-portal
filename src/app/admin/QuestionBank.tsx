"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Difficulty, QuizArt } from "@/components/engage/QuizArt";
import Loader from "@/components/site/Loader";
import { SortBox, useSort, type SortCol } from "@/components/ui/Sort";
import { DIFFICULTY, DIFF_CLS, QUIZ_LEVELS, drawMix, levelName, readySet, shares, type BankQ } from "@/lib/quiz-levels";
import { Badge, Msg, lbl, sb, small, type Tone } from "./shared";

type Sum = Record<string, { total: number; off: number; counts: number[]; sets: number }>;
const useBank = () => {
  const [sum, setSum] = useState<Sum | null>(null), [err, setErr] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc("staff_bank", { p_level: null });
    if (error || !data?.ok) return setErr(data?.error ?? "The question bank could not be opened. Refresh the page and try again.");
    setErr("");
    setSum(data.levels);
  }, []);
  useEffect(() => { load(); }, [load]);
  return { sum, err, load };
};
const useLevel = (level: string) => {
  const [got, setGot] = useState<{ level: string; list: BankQ[] } | null>(null);
  const load = useCallback(async () => {
    if (!level) return;
    const { data } = await sb().rpc("staff_bank", { p_level: level });
    if (data?.ok) setGot({ level, list: data.questions });
  }, [level]);
  useEffect(() => { load(); }, [load]);
  return { list: got?.level === level ? got.list : null, setList: (f: (x: BankQ[]) => BankQ[]) => setGot((g) => (g ? { ...g, list: f(g.list) } : g)) };
};
/** The form a quiz question has in the editor and in the database. */
export const toQuiz = (q: BankQ) => ({ question: q.question, options: [...q.options], answer: q.answer, reason: q.reason ?? "", hint: q.hint ?? "", art: q.art, art_solved: q.art_solved, alt: q.alt, difficulty: q.difficulty, topic: q.topic, bank_code: q.code });

function Levels({ sum, value, onPick }: { sum: Sum; value: string; onPick: (id: string) => void }) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5" role="radiogroup" aria-label="Level">
      {QUIZ_LEVELS.map((l) => (
        <button key={l.id} type="button" role="radio" aria-checked={value === l.id} disabled={!sum[l.id]} onClick={() => onPick(l.id)} className={`grid gap-1 rounded-2xl border-2 p-4 text-left transition-colors disabled:opacity-50 ${value === l.id ? "border-go bg-go-soft" : "border-line bg-white hover:border-slate5"}`}>
          <span className="font-semibold">{l.name}</span>
          <span className="text-sm text-ink2">{sum[l.id] ? `${sum[l.id].total} questions, ${sum[l.id].sets} ready sets` : "No questions yet"}</span>
        </button>
      ))}
    </div>
  );
}

/** Loads the file with the questions. They are kept in the database only, because they carry the right answers. */
function LoadFile({ onDone }: { onDone: () => void }) {
  const [state, setState] = useState<{ tone: Tone; text: string } | null>(null), [busy, setBusy] = useState(false);
  async function read(file?: File) {
    if (!file) return;
    setBusy(true);
    setState({ tone: "plain", text: "Reading the file…" });
    let rows: any[] = [];
    try { rows = JSON.parse(await file.text()).questions; } catch { rows = []; }
    if (!Array.isArray(rows) || !rows.length) { setBusy(false); return setState({ tone: "bad", text: "This is not a GRAAS question bank file. Choose GRAAS-question-bank.json." }); }
    let fresh = 0, kept = 0;
    for (let i = 0; i < rows.length; i += 100) {
      const { data, error } = await sb().rpc("staff_bank_load", { p_rows: rows.slice(i, i + 100) });
      if (error || !data?.ok) { setBusy(false); return setState({ tone: "bad", text: `${data?.error ?? "The connection was lost."} ${i} of ${rows.length} questions are loaded. Choose the file again to go on.` }); }
      fresh += data.new; kept += data.kept;
      setState({ tone: "plain", text: `${Math.min(rows.length, i + 100)} of ${rows.length} questions…` });
    }
    setBusy(false);
    setState({ tone: "good", text: `${rows.length} questions are in the bank, ${fresh} of them new.${kept ? ` ${kept} that you corrected were left as they are.` : ""}` });
    onDone();
  }
  return (
    <div className="grid gap-3">
      <label className={`btn btn-quiet cursor-pointer justify-self-start focus-within:outline-2 focus-within:outline-offset-2 ${busy ? "pointer-events-none opacity-60" : ""}`}>{busy ? "Loading…" : "Load questions from the file"}<input type="file" accept=".json,application/json" className="sr-only" disabled={busy} onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {state && <Msg tone={state.tone}>{state.text}</Msg>}
    </div>
  );
}

function Choice({ on, title, text, go }: { on: boolean; title: string; text: string; go: () => void }) {
  return <button type="button" role="radio" aria-checked={on} onClick={go} className={`grid content-start gap-1 rounded-2xl border-2 p-4 text-left transition-colors ${on ? "border-go bg-go-soft" : "border-line bg-white hover:border-slate5"}`}><span className="font-semibold">{title}</span><span className="text-sm text-ink2">{text}</span></button>;
}
const ASK = [10, 15, 20, 25, 30, 50];
type Way = "set" | "mix" | "each";
/** Level, then questions, then order: three choices and the quiz is ready for its dates. */
export function BankMaker({ onMake, onCancel, onBank }: { onMake: (f: any, qs: any[]) => void; onCancel: () => void; onBank: () => void }) {
  const { sum, err } = useBank();
  const [level, setLevel] = useState(""), [way, setWay] = useState<Way>("set"), [set, setSet] = useState(1), [ask, setAsk] = useState(25), [order, setOrder] = useState<"fixed" | "mixed">("fixed"), [hints, setHints] = useState(true);
  const [mixed, setMixed] = useState<{ key: string; qs: BankQ[] } | null>(null), [all, setAll] = useState(false);
  const { list } = useLevel(level);
  const key = `${level}:${ask}`;
  const pool = useMemo(() => (list ?? []).filter((q) => q.active), [list]);
  const sets = useMemo(() => [...new Set((list ?? []).map((q) => q.set_no).filter((n): n is number => !!n))].sort((a, b) => a - b), [list]);
  const chosen = !list ? [] : way === "set" ? readySet(list, set) : way === "mix" ? (mixed?.key === key ? mixed.qs : []) : pool;
  const pickWay = (w: Way) => { setWay(w); setAll(false); if (w === "mix" && list && mixed?.key !== key) setMixed({ key, qs: drawMix(list, ask) }); };
  const pickAsk = (n: number) => { setAsk(n); if (way === "mix" && list) setMixed({ key: `${level}:${n}`, qs: drawMix(list, n) }); };
  if (err) return <Msg tone="bad">{err}</Msg>;
  if (!sum) return <Loader size="card" />;
  const L = QUIZ_LEVELS.find((l) => l.id === level), count = (qs: BankQ[]) => [1, 2, 3, 4].map((d) => qs.filter((q) => q.difficulty === d).length);
  const each = way === "each" ? shares(count(pool), ask) : count(chosen), n = way === "each" ? Math.min(ask, pool.length) : chosen.length;
  function make() {
    if (!L || !list) return;
    const what = way === "set" ? `Set ${set}` : way === "mix" ? "Special mix" : "Open Challenge";
    onMake({ title: `GRAAS Robotics Quiz, ${L.short}, ${what}`, summary: `${n} questions with pictures on robots, automation and smart thinking, from easy to very tricky.${hints ? " Stuck? Every question has a hint." : ""}`, topic: "Robotics and automation", audience: [L.audience], opens_at: "", closes_at: "", minutes: String(Math.max(5, Math.round((L.minutes * n) / 25 / 5) * 5)), ask: way === "each" ? String(n) : "", attempts: "1", answers: "after", certificate: true, merit_percent: "60", pick: way === "each" ? "random" : order, hints, level: L.id, class_from: L.classes ? String(L.classes[0]) : "", class_to: L.classes ? String(L.classes[1]) : "" }, chosen.map(toQuiz));
  }
  return (
    <div className="grid gap-5">
      <button type="button" className="link justify-self-start text-sm" onClick={onCancel}>Back to quizzes</button>
      {Object.keys(sum).length === 0 ? (
        <section className="plate grid gap-3 p-5 sm:p-6"><h2 className="text-xl font-semibold">The question bank is empty</h2><p className="text-ink2">Load the questions once, then you can make quizzes from them.</p><button type="button" className="btn btn-go justify-self-start" onClick={onBank}>Open the question bank</button></section>
      ) : (
        <>
          <section className="plate grid gap-4 p-5 sm:p-6"><h2 className="text-xl font-semibold">Who is the quiz for?</h2><Levels sum={sum} value={level} onPick={(id) => { setLevel(id); setSet(1); setMixed(null); setAll(false); if (way === "mix") setWay("set"); }} /></section>
          {level && !list && <Loader size="card" />}
          {list && L && (
            <>
              <section className="plate grid gap-4 p-5 sm:p-6">
                <h2 className="text-xl font-semibold">Which questions?</h2>
                <div className="grid gap-2.5 lg:grid-cols-3" role="radiogroup" aria-label="Which questions">
                  <Choice on={way === "set"} title="A ready set" text="25 questions, already balanced. Everyone gets the same ones." go={() => pickWay("set")} />
                  <Choice on={way === "mix"} title="A new mix" text="Drawn now from the whole bank. Everyone gets the same ones." go={() => pickWay("mix")} />
                  <Choice on={way === "each"} title="Different for each member" text="Everyone gets an own set with the same share of easy and hard questions." go={() => pickWay("each")} />
                </div>
                {way === "set" && (
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Ready set">
                    {sets.map((s) => { const used = list.filter((q) => q.set_no === s && q.used > 0).length > 12; return <button key={s} type="button" role="radio" aria-checked={set === s} onClick={() => { setSet(s); setAll(false); }} className={`min-h-11 rounded-full border-2 px-4 font-semibold ${set === s ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-slate5"}`}>Set {s}{used && <span className="ml-1.5 text-xs font-normal">used before</span>}</button>; })}
                  </div>
                )}
                {way !== "set" && (
                  <div className="flex flex-wrap items-end gap-3">
                    <label className={lbl}>Questions for each member<select className="field" value={ask} onChange={(e) => pickAsk(Number(e.target.value))}>{ASK.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
                    {way === "mix" && <button type="button" className="btn btn-quiet" onClick={() => { setMixed({ key, qs: drawMix(list, ask) }); setAll(false); }}>Mix again</button>}
                  </div>
                )}
                <p className="flex flex-wrap items-center gap-2"><b className="font-semibold">{n} questions:</b> {each.map((c, i) => <span key={i} className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${DIFF_CLS[i + 1]}`}>{c} {DIFFICULTY[i + 1].toLowerCase()}</span>)}</p>
              </section>
              <section className="plate grid gap-4 p-5 sm:p-6">
                <h2 className="text-xl font-semibold">How do they appear?</h2>
                {way === "each" ? <p className="text-ink2">In a random order, with the answers mixed. A member who tries again gets new questions first.</p> : (
                  <div className="grid gap-2.5 lg:grid-cols-2" role="radiogroup" aria-label="Order">
                    <Choice on={order === "fixed"} title="Fixed order" text="Same questions, same order and same answer places for everyone. Good for a class doing it together." go={() => setOrder("fixed")} />
                    <Choice on={order === "mixed"} title="Random order" text="Same questions, but order and answer places are mixed for each member. Harder to copy." go={() => setOrder("mixed")} />
                  </div>
                )}
                <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={hints} onChange={(e) => setHints(e.target.checked)} />Members can open a hint</label>
              </section>
              <div className="flex flex-wrap gap-3"><button type="button" className="btn btn-go" disabled={!n} onClick={make}>Next: title, dates and time</button><button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button></div>
              {way !== "each" && chosen.length > 0 && (
                <section className="grid gap-3">
                  <h2 className="text-xl font-semibold">Look at the questions</h2>
                  <ol className="grid gap-3 xl:grid-cols-2">{chosen.slice(0, all ? 200 : 6).map((q, i) => <li key={q.code} className="plate p-4"><Card q={q} n={i + 1} /></li>)}</ol>
                  {!all && chosen.length > 6 && <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setAll(true)}>Show all {chosen.length}</button>}
                </section>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** One question with its picture, answers, hint and solution. */
export function Card({ q, n, solved = false }: { q: Pick<BankQ, "question" | "options" | "answer" | "hint" | "reason" | "art" | "art_solved" | "alt" | "difficulty" | "topic"> & { code?: string }; n?: number; solved?: boolean }) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <QuizArt art={solved ? q.art_solved ?? q.art : q.art} alt={q.alt} solved={solved} className="max-w-[22rem]" />
      <div className="grid min-w-0 gap-2">
        <Difficulty d={q.difficulty} topic={q.topic} />
        <p className="font-semibold leading-snug">{n ? `${n}. ` : ""}{q.question}</p>
        <ul className="grid gap-1 text-[0.95rem]">{q.options.map((o, i) => <li key={i} className={`flex gap-2 rounded-lg px-2 py-0.5 [overflow-wrap:anywhere] ${i === q.answer ? "bg-go-soft font-semibold text-go-deep" : ""}`}><span className="text-ink2">{"ABCDEF"[i]}</span>{o}{i === q.answer && <span className="sr-only">, right answer</span>}</li>)}</ul>
        {q.hint && <p className="text-sm text-ink2"><b className="font-semibold text-ink">Hint:</b> {q.hint}</p>}
        {q.reason && <p className="text-sm text-ink2"><b className="font-semibold text-ink">Solution:</b> {q.reason}</p>}
      </div>
    </div>
  );
}

const BANK_SORT: SortCol<BankQ>[] = [
  { key: "code", label: "Number", get: (q) => q.code },
  { key: "difficulty", label: "Difficulty", type: "number", first: "asc", get: (q) => q.difficulty, asc: "Difficulty, easiest first", desc: "Difficulty, hardest first" },
  { key: "topic", label: "Topic", get: (q) => q.topic },
  { key: "set", label: "Ready set", type: "number", first: "asc", get: (q) => (q.set_no ?? 99) * 100 + (q.set_pos ?? 0), asc: "Ready set, in quiz order", desc: "Ready set, backwards" },
  { key: "used", label: "Used in quizzes", type: "number", get: (q) => q.used, asc: "Used least first", desc: "Used most first" },
];
export function BankBrowser({ onBack }: { onBack: () => void }) {
  const { sum, err, load } = useBank();
  const [level, setLevel] = useState(""), [f, setF] = useState({ d: "", topic: "", set: "", off: false, find: "" }), [show, setShow] = useState(12), [edit, setEdit] = useState<string | null>(null), [solved, setSolved] = useState<Record<string, boolean>>({}), [msg, setMsg] = useState("");
  const { list, setList } = useLevel(level);
  const sorter = useSort("question-bank", BANK_SORT, "code:asc");
  if (err) return <Msg tone="bad">{err}</Msg>;
  if (!sum) return <Loader size="card" />;
  const set = (v: Partial<typeof f>) => { setF((x) => ({ ...x, ...v })); setShow(12); };
  const words = f.find.toLowerCase().trim();
  const hits = (list ?? []).filter((q) => (!f.d || q.difficulty === Number(f.d)) && (!f.topic || q.topic === f.topic) && (!f.set || q.set_no === Number(f.set)) && (!f.off || !q.active) && (!words || `${q.code} ${q.question} ${q.options.join(" ")}`.toLowerCase().includes(words)));
  const topics = [...new Set((list ?? []).map((q) => q.topic))].sort(), sets = [...new Set((list ?? []).map((q) => q.set_no).filter(Boolean))].sort((a, b) => a! - b!);
  async function save(p: any) {
    const { data, error } = await sb().rpc("staff_bank_save", { p });
    if (error || !data?.ok) return data?.error ?? "It could not be saved. Please try again.";
    setList((x) => x.map((q) => (q.code === p.code ? { ...q, ...data.question } : q)));
    if ("active" in p) load();
    return "";
  }
  return (
    <div className="grid gap-5">
      <button type="button" className="link justify-self-start text-sm" onClick={onBack}>Back to quizzes</button>
      <section className="plate grid gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl font-semibold">Question bank</h2><p className="max-w-2xl text-ink2">Every question has a picture, a hint and a solution. Correct a question or switch it off here; quizzes that are already made do not change.</p></div><LoadFile onDone={load} /></div>
        {Object.keys(sum).length > 0 && <Levels sum={sum} value={level} onPick={(id) => { setLevel(id); set({ d: "", topic: "", set: "", off: false, find: "" }); setEdit(null); }} />}
      </section>
      {level && !list && <Loader size="card" />}
      {list && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className={lbl}>Difficulty<select className="field" value={f.d} onChange={(e) => set({ d: e.target.value })}><option value="">All</option>{[1, 2, 3, 4].map((d) => <option key={d} value={d}>{DIFFICULTY[d]} ({list.filter((q) => q.difficulty === d).length})</option>)}</select></label>
            <label className={lbl}>Topic<select className="field" value={f.topic} onChange={(e) => set({ topic: e.target.value })}><option value="">All</option>{topics.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className={lbl}>Ready set<select className="field" value={f.set} onChange={(e) => set({ set: e.target.value })}><option value="">All</option>{sets.map((s) => <option key={s} value={s!}>Set {s}</option>)}</select></label>
            <label className={lbl}>Search<input className="field" type="search" value={f.find} placeholder="Word or number" onChange={(e) => set({ find: e.target.value })} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-4"><p className="font-semibold">{hits.length} of {list.length} questions, {levelName(level)}</p>{list.some((q) => !q.active) && <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={f.off} onChange={(e) => set({ off: e.target.checked })} />Only those switched off</label>}<SortBox s={sorter} /></div>
          {msg && <Msg tone="bad">{msg}</Msg>}
          <ul className="grid gap-3 xl:grid-cols-2">
            {sorter.apply(hits).slice(0, show).map((q) => (
              <li key={q.code} className={`plate grid content-start gap-3 p-4 ${q.active ? "" : "opacity-60"}`}>
                <p className="flex flex-wrap items-center gap-2 text-sm text-ink2"><span className="readout">{q.code}</span>{q.set_no && <span>Set {q.set_no}, question {q.set_pos}</span>}{q.used > 0 && <span>Used in {q.used} {q.used === 1 ? "quiz" : "quizzes"}</span>}{q.edited_at && <Badge>Corrected</Badge>}{!q.active && <Badge tone="bad">Switched off</Badge>}</p>
                {edit === q.code ? <EditOne q={q} onSave={save} onClose={() => setEdit(null)} /> : (
                  <>
                    <Card q={q} solved={!!solved[q.code]} />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={small} onClick={() => setEdit(q.code)}>Correct</button>
                      <button type="button" className={small} onClick={async () => setMsg(await save({ code: q.code, active: !q.active }))}>{q.active ? "Switch off" : "Switch on"}</button>
                      {(q.art_solved || ["grid", "gears", "belt", "gate", "ladder", "drive", "arm2"].includes(q.art?.k)) && <button type="button" className={small} onClick={() => setSolved((x) => ({ ...x, [q.code]: !x[q.code] }))}>{solved[q.code] ? "Picture as asked" : "Picture with the solution"}</button>}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
          {hits.length > show && <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setShow((x) => x + 24)}>Show more</button>}
        </>
      )}
    </div>
  );
}
function EditOne({ q, onSave, onClose }: { q: BankQ; onSave: (p: any) => Promise<string>; onClose: () => void }) {
  const [d, setD] = useState({ question: q.question, options: [...q.options], answer: q.answer, hint: q.hint ?? "", reason: q.reason ?? "" }), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  return (
    <form className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const m = await onSave({ code: q.code, ...d }); setBusy(false); if (m) setErr(m); else onClose(); }}>
      <QuizArt art={q.art} alt={q.alt} className="max-w-[18rem]" />
      <label className={lbl}>Question<textarea className="field min-h-20 font-normal" maxLength={600} value={d.question} onChange={(e) => setD({ ...d, question: e.target.value })} /></label>
      <fieldset className="grid gap-2"><legend className="text-sm font-semibold">Answers, the right one marked</legend>
        {d.options.map((o, i) => <label key={i} className={`flex items-center gap-2.5 rounded-xl border px-3 py-1.5 ${d.answer === i ? "border-go bg-go-soft" : "border-line"}`}><input type="radio" name={`right-${q.code}`} className="h-5 w-5 accent-[#067a2e]" checked={d.answer === i} onChange={() => setD({ ...d, answer: i })} aria-label={`Answer ${"ABCDEF"[i]} is right`} /><input className="min-h-9 min-w-0 flex-1 bg-transparent outline-none" maxLength={200} value={o} aria-label={`Answer ${"ABCDEF"[i]}`} onChange={(e) => setD({ ...d, options: d.options.map((x, k) => (k === i ? e.target.value : x)) })} /></label>)}
      </fieldset>
      <label className={lbl}>Hint<input className="field font-normal" maxLength={300} value={d.hint} onChange={(e) => setD({ ...d, hint: e.target.value })} /></label>
      <label className={lbl}>Solution<textarea className="field min-h-20 font-normal" maxLength={600} value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} /></label>
      {err && <Msg tone="bad">{err}</Msg>}
      <div className="flex gap-2"><button type="submit" className="btn btn-go !min-h-10" disabled={busy}>{busy ? "Saving…" : "Save"}</button><button type="button" className="btn btn-quiet !min-h-10" onClick={onClose}>Cancel</button></div>
    </form>
  );
}
