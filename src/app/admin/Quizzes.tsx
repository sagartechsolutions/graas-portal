"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { clock, when } from "@/components/engage/Quizzes";
import Loader from "@/components/site/Loader";
import { SortBox, SortTh, useSort, type SortCol } from "@/components/ui/Sort";
import { BankBrowser, BankMaker, Card } from "./QuestionBank";
import { Badge, Msg, downloadCsv, lbl, refreshSite, sb, small, type Tone } from "./shared";

type Q = { question: string; options: string[]; answer: number; reason: string; hint: string; art?: any; art_solved?: any; alt?: string | null; difficulty?: number | null; topic?: string | null; bank_code?: string | null };
const blankQ = (): Q => ({ question: "", options: ["", "", "", ""], answer: 0, reason: "", hint: "" });
/** "School students, Class 1 to 4; College students" */
const who = (q: any) => q.audience.map((g: string) => `${GROUPS.find((x) => x[0] === g)?.[1]}${g === "school" && q.class_from ? `, Class ${q.class_from} to ${q.class_to ?? 12}` : ""}`).join("; ");
const PICK: Record<string, string> = { fixed: "same for everyone, fixed order", mixed: "same for everyone, random order", random: "different for each member" };
const GROUPS: [string, string][] = [["school", "School students"], ["college", "College students"], ["professional", "Professionals, institutions and companies"]];
const STATE: Record<string, [string, Tone]> = { draft: ["Draft", "plain"], upcoming: ["Announced, opens later", "warn"], open: ["Open now", "good"], closed: ["Closed", "plain"] };
/** datetime-local works in India time here, whatever the computer's clock says. */
const toInput = (d?: string | null) => (d ? new Date(new Date(d).getTime() + 5.5 * 3600e3).toISOString().slice(0, 16) : "");
const fromInput = (v: string) => (v ? `${v}:00+05:30` : "");

/** Questions pasted from Excel: question, four answers, the right one (A to D or the text), reason, hint. */
export function parseRows(text: string): { ok: Q[]; bad: number[] } {
  const ok: Q[] = [], bad: number[] = [];
  text.replace(/\r/g, "").split("\n").forEach((line, n) => {
    if (!line.trim()) return;
    const c = line.split("\t").map((x) => x.trim());
    if (n === 0 && /^question/i.test(c[0])) return;
    const options = c.slice(1, 5).filter(Boolean), key = (c[5] ?? "").trim();
    const answer = /^[a-d]$/i.test(key) ? key.toUpperCase().charCodeAt(0) - 65 : options.findIndex((o) => o.toLowerCase() === key.toLowerCase());
    if (!c[0] || options.length < 2 || answer < 0 || answer >= options.length) bad.push(n + 1);
    else ok.push({ question: c[0], options, answer, reason: c[6] ?? "", hint: c[7] ?? "" });
  });
  return { ok, bad };
}

const QUIZ_SORT: SortCol<any>[] = [
  { key: "made", label: "Created", type: "date", get: (q) => q.created_at, asc: "Oldest first", desc: "Newest first" },
  { key: "title", label: "Title", get: (q) => q.title },
  { key: "state", label: "Status", type: "number", only: "asc", get: (q) => ["open", "upcoming", "draft", "closed"].indexOf(q.state), asc: "Status, open now first" },
  { key: "opens", label: "Opens", type: "date", get: (q) => q.opens_at },
  { key: "closes", label: "Closes", type: "date", first: "asc", get: (q) => q.closes_at, asc: "Closes, soonest first", desc: "Closes, latest first" },
  { key: "takers", label: "People who took it", type: "number", get: (q) => Number(q.takers ?? 0), asc: "Took it, fewest first", desc: "Took it, most first" },
];
type Ranked = { r: any; rank: number };
const RESULT_SORT: SortCol<Ranked>[] = [
  { key: "rank", label: "Rank", type: "number", first: "asc", get: (x) => x.rank, asc: "Rank, best first", desc: "Rank, lowest first" },
  { key: "name", label: "Member", get: (x) => x.r.name },
  { key: "score", label: "Score", type: "number", get: (x) => x.r.score / (x.r.total || 1) },
  { key: "time", label: "Time", type: "number", first: "asc", get: (x) => x.r.seconds, asc: "Time, fastest first", desc: "Time, slowest first" },
  { key: "certificate", label: "Certificate", get: (x) => (x.r.merit ? "A " : "B ") + (x.r.certificate_no ?? ""), asc: "Certificate, merit first", desc: "Certificate, merit last" },
  { key: "finished", label: "Finished", type: "date", get: (x) => x.r.submitted_at },
];

export function Quizzes({ session, role, onAward }: { session: Session; role: string; onAward?: (p: { title: string; citation: string; to: any[] }) => void }) {
  const [list, setList] = useState<any[] | null>(null);
  const [edit, setEdit] = useState<string | "new" | null>(null);
  const [bank, setBank] = useState<"make" | "browse" | null>(null);
  const [start, setStart] = useState<{ f: any; qs: Q[] } | null>(null);
  const [res, setRes] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const sorter = useSort("quizzes", QUIZ_SORT, "made:desc");
  const load = useCallback(async () => {
    const { data } = await sb().rpc("staff_quizzes");
    setList(data ?? []);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  async function act(q: any, action: string, ask?: string) {
    if (ask && !confirm(ask)) return;
    const { data, error } = await sb().rpc("staff_quiz_action", { p_id: q.id, p_action: action });
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? error?.message ?? "That did not work." });
    setMsg({ tone: "good", text: { publish: "Published. Members in the chosen groups see it in their account.", email: `${data.emails} emails are on their way.`, close: "Closed. Nobody can start it now.", hide: "Back to draft. Members no longer see it.", remove: "Removed.", results: "Top scores are now shown to members.", hide_results: "Top scores are hidden." }[action] ?? "Done." });
    load();
  }
  async function post(q: any) {
    const opens = q.opens_at && new Date(q.opens_at) > new Date() ? `It opens on ${when(q.opens_at)} (India time)` : "It is open now";
    const slug = `quiz-${q.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${q.ref.slice(-4)}`;
    const { error } = await sb().from("posts").insert({
      slug, title: `GRAAS quiz: ${q.title}`.slice(0, 120), category: "Education", cover_url: "/photos/learn", is_published: true, updated_by: session.user.id, summary: (q.summary || "A new GRAAS quiz for members, with a certificate for everyone who takes part.").slice(0, 240),
      body: `${q.summary ? `${q.summary}\n\n` : ""}${opens}${q.closes_at ? ` and closes on ${when(q.closes_at)}` : ""}.\n\nFor: ${who(q)}.\n\n• ${q.ask ?? q.questions} questions${q.minutes ? `, ${q.minutes} minutes` : ""}\n• Certificate for taking part${q.merit_percent ? `, and a Certificate of Merit from ${q.merit_percent}%` : ""}\n\nMembers take it from Quizzes in their GRAAS account.`,
    });
    if (error) return setMsg({ tone: "bad", text: error.code === "23505" ? "This quiz already has an update on the website." : error.message });
    await refreshSite(session);
    setMsg({ tone: "good", text: "An update about this quiz is on the website." });
  }
  if (!list) return <Loader size="card" />;
  if (bank === "make") return <BankMaker onCancel={() => setBank(null)} onBank={() => setBank("browse")} onMake={(f, qs) => { setBank(null); setStart({ f, qs }); setEdit("new"); window.scrollTo({ top: 0 }); }} />;
  if (bank === "browse") return <BankBrowser onBack={() => setBank(null)} />;
  if (edit) return <Editor id={edit} start={start} onDone={(m) => { setEdit(null); setStart(null); window.scrollTo({ top: 0 }); if (m) setMsg({ tone: "good", text: m }); load(); }} />;
  if (res) return <Results id={res} onBack={() => setRes(null)} onAward={onAward} />;
  const canPost = role === "super_admin" || role === "communications";
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-ink2">Make a quiz from the question bank or write your own, choose when it opens, publish it, then announce it. Everyone who takes part gets a certificate; nobody fails.</p>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" className="btn btn-go" onClick={() => setBank("make")}>Make a quiz from the bank</button>
          <button type="button" className="btn btn-quiet" onClick={() => setEdit("new")}>Write my own</button>
          <button type="button" className="btn btn-quiet" onClick={() => setBank("browse")}>Question bank</button>
        </div>
      </div>
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      {list.length === 0 && <p className="plate p-6 text-ink2">No quiz yet. Start with a ready set from the question bank, open for a week.</p>}
      {list.length > 1 && <SortBox s={sorter} />}
      <ul className="grid gap-3">
        {sorter.apply(list).map((q) => (
          <li key={q.id} className="plate grid gap-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold">{q.title} <Badge tone={STATE[q.state]?.[1]}>{STATE[q.state]?.[0] ?? q.state}</Badge></p>
                <p className="text-sm text-ink2">
                  {who(q)}. {q.ask ? `${q.ask} of ${q.questions}` : q.questions} questions{PICK[q.pick] ? `, ${PICK[q.pick]}` : ""}{q.minutes ? `, ${q.minutes} minutes` : ""}.
                  {q.opens_at ? ` Opens ${when(q.opens_at)}.` : ""}{q.closes_at ? ` Closes ${when(q.closes_at)}.` : ""}
                </p>
              </div>
              <p className="readout text-2xl font-semibold">{q.takers}<span className="block text-right font-sans text-xs font-normal text-ink2">took it</span></p>
            </div>
            <div className="flex flex-wrap gap-2">
              {q.state === "draft" && <button type="button" className="btn btn-go !min-h-9 !py-1 text-sm" onClick={() => act(q, "publish")}>Publish</button>}
              <button type="button" className={small} onClick={() => setEdit(q.id)}>Edit</button>
              {["open", "upcoming"].includes(q.state) && <button type="button" className={small} onClick={() => act(q, "email", `Send an email about "${q.title}" to every active member in: ${who(q)}? Members who already got it are skipped.`)}>Announce by email</button>}
              {["open", "upcoming"].includes(q.state) && canPost && <button type="button" className={small} onClick={() => post(q)}>Post on the website</button>}
              {q.state === "open" && <button type="button" className={small} onClick={() => act(q, "close", "Close this quiz now?")}>Close now</button>}
              {q.takers > 0 && <button type="button" className={small} onClick={() => setRes(q.id)}>Results</button>}
              {q.takers > 0 && <button type="button" className={small} onClick={() => act(q, q.results_at ? "hide_results" : "results")}>{q.results_at ? "Hide top scores" : "Show top scores to members"}</button>}
              {q.state === "upcoming" && <button type="button" className={small} onClick={() => act(q, "hide")}>Back to draft</button>}
              <button type="button" className={small} onClick={() => act(q, "remove", "Remove this quiz from every list? Certificates already given stay valid.")}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Editor({ id, start, onDone }: { id: string; start?: { f: any; qs: Q[] } | null; onDone: (msg?: string) => void }) {
  const [f, setF] = useState<any>(start ? start.f : id === "new" ? { title: "", summary: "", topic: "", audience: ["college"], opens_at: "", closes_at: "", minutes: "15", ask: "", attempts: "1", answers: "after", certificate: true, merit_percent: "60", pick: "mixed", hints: true, level: "", class_from: "", class_to: "" } : null);
  const [qs, setQs] = useState<Q[]>(start?.qs ?? [blankQ()]);
  const [open, setOpen] = useState<number[]>([]); // questions from the bank that are being changed
  const [shown, setShown] = useState(25);
  const [locked, setLocked] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const [err, setErr] = useState<{ field?: string; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(id === "new" ? "" : id); // a first save gives a new quiz its id
  useEffect(() => {
    if (id === "new") return;
    sb().rpc("staff_quiz", { p_id: id }).then(({ data }) => {
      const q = data.quiz;
      setF({ ...q, summary: q.summary ?? "", topic: q.topic ?? "", opens_at: toInput(q.opens_at), closes_at: toInput(q.closes_at), minutes: String(q.minutes ?? ""), ask: String(q.ask ?? ""), attempts: String(q.attempts), merit_percent: String(q.merit_percent ?? ""), pick: q.pick ?? "mixed", hints: !!q.hints, level: q.level ?? "", class_from: String(q.class_from ?? ""), class_to: String(q.class_to ?? "") });
      setQs(data.questions.map((x: any) => ({ ...x, reason: x.reason ?? "", hint: x.hint ?? "" })));
      setLocked(data.results.length > 0 || data.started > 0);
    });
  }, [id]);
  if (!f) return <Loader size="card" />;
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const setQ = (i: number, v: Partial<Q>) => setQs((x) => x.map((q, n) => (n === i ? { ...q, ...v } : q)));
  const bad = (k: string) => (err?.field === k ? { "aria-invalid": true as const } : {});
  async function save(publish: boolean) {
    setBusy(true);
    setErr(null);
    const questions = qs.filter((q) => q.question.trim() || q.options.some((o) => o.trim())).map((q) => {
      // Empty answer boxes are left out; the right answer keeps pointing at the same text.
      const keep = q.options.map((o, i) => ({ o: o.trim(), i })).filter((z) => z.o);
      return { question: q.question, options: keep.map((z) => z.o), answer: keep.findIndex((z) => z.i === q.answer), reason: q.reason, hint: q.hint, art: q.art, art_solved: q.art_solved, alt: q.alt, difficulty: q.difficulty, topic: q.topic, bank_code: q.bank_code };
    });
    const { data, error } = await sb().rpc("staff_quiz_save", { p: { ...f, id: saved, opens_at: fromInput(f.opens_at), closes_at: fromInput(f.closes_at), questions } });
    if (error || !data?.ok) {
      setBusy(false);
      setErr({ field: data?.field, error: data?.error ?? error?.message ?? "Could not save." });
      const at = Number(/^q(\d+)$/.exec(data?.field ?? "")?.[1] ?? 0);
      if (at) { setShown((x) => Math.max(x, at)); setOpen((x) => [...x, at - 1]); }
      const el = data?.field && document.getElementById(`quiz-${data.field}`);
      return el ? el.scrollIntoView({ behavior: "smooth", block: "center" }) : undefined;
    }
    if (publish) {
      const r = await sb().rpc("staff_quiz_action", { p_id: data.id, p_action: "publish" });
      setBusy(false);
      setSaved(data.id);
      if (!r.data?.ok) return setErr({ error: `Saved as a draft, but not published yet. ${r.data?.error ?? "Please try again."}` });
      return onDone("Saved and published. You can now announce it by email or on the website.");
    }
    setBusy(false);
    onDone(data.questions_fixed ? "Saved. The questions stay as they were, because members have already taken this quiz." : "Saved.");
  }
  const parsed = paste == null ? null : parseRows(paste);
  return (
    <div className="grid gap-5">
      <button type="button" className="link justify-self-start text-sm" onClick={() => onDone()}>Back to quizzes</button>
      <section className="plate grid gap-4 p-5 sm:p-6">
        <h2 className="text-xl font-semibold">{id === "new" ? "New quiz" : "Edit quiz"}</h2>
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <label className={lbl} id="quiz-title">Title<input className="field" maxLength={120} value={f.title} onChange={(e) => set("title", e.target.value)} {...bad("title")} /></label>
          <label className={lbl}>Topic<input className="field" maxLength={60} placeholder="PLC, sensors, robot safety" value={f.topic} onChange={(e) => set("topic", e.target.value)} /></label>
        </div>
        <label className={lbl}>What it is about (shown to members)<textarea className="field min-h-20" maxLength={400} value={f.summary} onChange={(e) => set("summary", e.target.value)} /></label>
        <fieldset id="quiz-audience"><legend className="text-sm font-semibold">Who can take it</legend>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">{GROUPS.map(([k, t]) => <label key={k} className="flex items-center gap-2.5"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={f.audience.includes(k)} onChange={(e) => set("audience", e.target.checked ? [...f.audience, k] : f.audience.filter((x: string) => x !== k))} />{t}</label>)}</div>
          {f.audience.includes("school") && (
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className={lbl}>School classes, from<select className="field" value={f.class_from} onChange={(e) => setF((x: any) => ({ ...x, class_from: e.target.value, class_to: e.target.value ? (Number(x.class_to) >= Number(e.target.value) ? x.class_to : "12") : "" }))}><option value="">All classes</option>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Class {i + 1}</option>)}</select></label>
              {f.class_from && <label className={lbl}>to<select className="field" value={f.class_to} onChange={(e) => set("class_to", e.target.value)}>{Array.from({ length: 13 - Number(f.class_from) }, (_, i) => <option key={i} value={Number(f.class_from) + i}>Class {Number(f.class_from) + i}</option>)}</select></label>}
            </div>
          )}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4 [&>label]:min-w-0 [&>label]:content-start [&>label]:grid-cols-[minmax(0,1fr)]">
          <label className={lbl}>Opens (India time)<input type="datetime-local" className="field" value={f.opens_at} onChange={(e) => set("opens_at", e.target.value)} /><span className="text-xs font-normal text-ink2">Empty: as soon as you publish</span></label>
          <label className={lbl} id="quiz-closes_at">Closes (India time)<input type="datetime-local" className="field" value={f.closes_at} onChange={(e) => set("closes_at", e.target.value)} {...bad("closes_at")} /><span className="text-xs font-normal text-ink2">Empty: until you close it</span></label>
          <label className={lbl}>Minutes allowed<input className="field" inputMode="numeric" value={f.minutes} onChange={(e) => set("minutes", e.target.value.replace(/\D/g, ""))} /><span className="text-xs font-normal text-ink2">Empty: no time limit</span></label>
          <label className={lbl}>Questions appear<select className="field" value={f.pick} onChange={(e) => { const v = e.target.value; setF((x: any) => ({ ...x, pick: v, ask: v === "random" ? x.ask || String(Math.min(25, qs.length)) : "" })); }}><option value="fixed">Same for everyone, fixed order</option><option value="mixed">Same for everyone, random order</option><option value="random">Different for each member</option></select><span className="text-xs font-normal text-ink2">{f.pick === "fixed" ? "Answers keep their places too" : f.pick === "mixed" ? "Order and answers are mixed for each member" : "Same share of easy and hard questions for all"}</span></label>
          {f.pick === "random" && <label className={lbl} id="quiz-ask">Questions for each member<input className="field" inputMode="numeric" value={f.ask} onChange={(e) => set("ask", e.target.value.replace(/\D/g, ""))} {...bad("ask")} /><span className="text-xs font-normal text-ink2">Out of the {qs.length} questions below</span></label>}
          <label className={lbl}>Tries for each member<input className="field" inputMode="numeric" value={f.attempts} onChange={(e) => set("attempts", e.target.value.replace(/\D/g, ""))} /></label>
          <label className={lbl}>Merit from (%)<input className="field" inputMode="numeric" value={f.merit_percent} onChange={(e) => set("merit_percent", e.target.value.replace(/\D/g, ""))} /><span className="text-xs font-normal text-ink2">Empty: participation only</span></label>
          <label className={lbl}>Right answers are shown<select className="field" value={f.answers} onChange={(e) => set("answers", e.target.value)}><option value="after">As soon as a member finishes</option><option value="close">After the quiz closes</option><option value="never">Never, and no score</option></select></label>
          <label className="flex min-h-11 items-center gap-2.5 font-semibold sm:pt-6"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={f.certificate} onChange={(e) => set("certificate", e.target.checked)} />Give certificates</label>
          <label className="flex min-h-11 items-center gap-2.5 font-semibold sm:pt-6"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={f.hints} onChange={(e) => set("hints", e.target.checked)} />Members can open hints</label>
        </div>
        {(f.merit_percent || Number(f.attempts) > 1) && f.answers === "after" && <Msg tone="warn">For a competition, choose &quot;After the quiz closes&quot;. Otherwise the first members can pass the right answers on{Number(f.attempts) > 1 ? ", or use them in their own next try" : ""}.</Msg>}
      </section>
      <section className="plate grid gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Questions <span className="readout text-base text-ink2">{qs.length}</span></h2>
          {!locked && <button type="button" className={small} onClick={() => setPaste(paste == null ? "" : null)}>{paste == null ? "Paste from Excel" : "Close"}</button>}
        </div>
        {locked && <Msg tone="warn">Members have started this quiz, so its questions can no longer change. You can still change the dates and the text above.</Msg>}
        {parsed && (
          <div className="grid gap-3 rounded-2xl bg-mist p-4">
            <p className="text-sm">In Excel, use eight columns: question, answer A, answer B, answer C, answer D, the right letter (A to D), reason, hint. The last two can stay empty. Copy the rows and paste them here.</p>
            <textarea className="field min-h-32 text-sm" value={paste ?? ""} onChange={(e) => setPaste(e.target.value)} aria-label="Rows from Excel" />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-go !min-h-10" disabled={!parsed.ok.length} onClick={() => { setQs((x) => [...x.filter((q) => q.question.trim()), ...parsed.ok.map((q) => ({ ...q, options: [...q.options, "", "", ""].slice(0, 4) }))]); setPaste(null); }}>Add {parsed.ok.length} questions</button>
              {parsed.bad.length > 0 && <span className="text-sm font-medium text-[#8f1a11]">Check row {parsed.bad.slice(0, 12).join(", ")}: a question, two answers and the right letter are needed.</span>}
            </div>
          </div>
        )}
        <fieldset disabled={locked} className="grid gap-4">
          {qs.slice(0, shown).map((q, i) => q.bank_code && !open.includes(i) ? (
            <div key={i} id={`quiz-q${i + 1}`} className="grid gap-3 rounded-2xl border border-line p-4">
              <Card q={{ ...q, art_solved: q.art_solved ?? null, alt: q.alt ?? null, difficulty: q.difficulty ?? 0, topic: q.topic ?? "", art: q.art }} n={i + 1} />
              {!locked && <div className="flex flex-wrap gap-2"><button type="button" className={small} onClick={() => setOpen((x) => [...x, i])}>Change</button><button type="button" className={small} onClick={() => { setQs((x) => (x.length > 1 ? x.filter((_, n) => n !== i) : [blankQ()])); setOpen([]); }}>Remove</button></div>}
            </div>
          ) : (
            <div key={i} id={`quiz-q${i + 1}`} className={`grid gap-3 rounded-2xl border p-4 ${err?.field === `q${i + 1}` ? "border-[#c2261a]" : "border-line"}`}>
              <div className="flex items-start gap-3"><span className="readout pt-3 text-sm text-ink2">{i + 1}</span><textarea className="field min-h-14 flex-1" maxLength={600} placeholder="Question" aria-label={`Question ${i + 1}`} value={q.question} onChange={(e) => setQ(i, { question: e.target.value })} /><button type="button" className="px-2 pt-3 text-sm font-semibold underline" onClick={() => setQs((x) => (x.length > 1 ? x.filter((_, n) => n !== i) : [blankQ()]))}>Remove</button></div>
              <div className="grid gap-2 sm:grid-cols-2">
                {q.options.map((o, k) => (
                  <label key={k} className={`flex items-center gap-2.5 rounded-xl border px-3 py-1.5 ${q.answer === k ? "border-go bg-go-soft" : "border-line"}`}>
                    <input type="radio" name={`right-${i}`} className="h-5 w-5 accent-[#067a2e]" checked={q.answer === k} onChange={() => setQ(i, { answer: k })} aria-label={`Answer ${"ABCDEF"[k]} is right`} />
                    <input className="min-h-9 min-w-0 flex-1 bg-transparent outline-none" maxLength={200} placeholder={`Answer ${"ABCDEF"[k]}`} aria-label={`Answer ${"ABCDEF"[k]} text`} value={o} onChange={(e) => setQ(i, { options: q.options.map((y, n) => (n === k ? e.target.value : y)) })} />
                  </label>
                ))}
              </div>
              <input className="field" maxLength={600} placeholder="Reason, shown with the right answer (optional)" aria-label={`Reason for question ${i + 1}`} value={q.reason} onChange={(e) => setQ(i, { reason: e.target.value })} />
              <input className="field" maxLength={300} placeholder="Hint (optional)" aria-label={`Hint for question ${i + 1}`} value={q.hint} onChange={(e) => setQ(i, { hint: e.target.value })} />
            </div>
          ))}
          {qs.length > shown && <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setShown((x) => x + 50)}>Show more, {qs.length - shown} are left</button>}
          <button type="button" className="btn btn-quiet justify-self-start" onClick={() => { setQs((x) => [...x, blankQ()]); setShown(qs.length + 1); }}>Add a question</button>
        </fieldset>
      </section>
      {err && <Msg tone="bad">{err.error}</Msg>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-go" disabled={busy} onClick={() => save(false)}>{busy ? "Saving…" : "Save"}</button>
        {(id === "new" || f.status === "draft") && <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => save(true)}>Save and publish</button>}
        <button type="button" className="btn btn-quiet" onClick={() => onDone()}>Cancel</button>
      </div>
    </div>
  );
}

function Results({ id, onBack, onAward }: { id: string; onBack: () => void; onAward?: (p: { title: string; citation: string; to: any[] }) => void }) {
  const [d, setD] = useState<any>(null);
  const [pick, setPick] = useState<string[]>([]);
  const sorter = useSort("quiz-results", RESULT_SORT, "rank:asc");
  useEffect(() => {
    sb().rpc("staff_quiz", { p_id: id }).then(({ data }) => setD(data));
  }, [id]);
  if (!d) return <Loader size="card" />;
  const rows: any[] = d.results, avg = rows.length ? Math.round((rows.reduce((n, r) => n + r.score / r.total, 0) / rows.length) * 100) : 0;
  const ranked = sorter.apply(rows.map((r, i) => ({ r, rank: i + 1 })));
  return (
    <div className="grid gap-5">
      <button type="button" className="link justify-self-start text-sm" onClick={onBack}>Back to quizzes</button>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="text-2xl font-semibold tracking-tight">{d.quiz.title}</h2><p className="text-ink2">{rows.length} results, average {avg}%, {rows.filter((r) => r.merit).length} with merit. {d.started ? `${d.started} started but did not finish.` : ""}</p></div>
        <div className="flex flex-wrap gap-2">
          {onAward && <button type="button" className="btn btn-go !min-h-10" disabled={!pick.length} onClick={() => onAward({ title: "Quiz Winner", citation: `for an outstanding result in the GRAAS quiz "${d.quiz.title}".`, to: rows.filter((r) => pick.includes(r.user_id)).filter((r, i, x) => x.findIndex((y) => y.user_id === r.user_id) === i).map((r) => ({ for: "person", id: r.user_id, name: r.name })) })}>Give an award to {pick.length || "the ticked"}</button>}
          <button type="button" className="btn btn-quiet !min-h-10" onClick={() => downloadCsv(`quiz-${d.quiz.ref}`, [["Rank", "Name", "Email", "Group", "Score", "Out of", "Time", "Merit", "Certificate", "Finished"], ...ranked.map(({ r, rank }) => [rank, r.name, r.email, r.group, r.score, r.total, clock(r.seconds), r.merit ? "Yes" : "", r.certificate_no, when(r.submitted_at)])])}>CSV</button>
        </div>
      </div>
      {rows.length > 1 && <SortBox s={sorter} />}
      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-mist text-left"><tr><th />{[["rank", "Rank"], ["name", "Member"], ["score", "Score"], ["time", "Time"], ["certificate", "Certificate"], ["finished", "Finished"]].map(([k, h]) => <SortTh key={k} s={sorter} k={k} className="p-2.5">{h}</SortTh>)}</tr></thead>
          <tbody>{ranked.map(({ r, rank }) => (
            <tr key={rank} className="border-t border-line">
              <td className="p-2.5"><input type="checkbox" className="h-4 w-4" checked={pick.includes(r.user_id)} onChange={(e) => setPick((x) => (e.target.checked ? [...x, r.user_id] : x.filter((y) => y !== r.user_id)))} aria-label={`Tick ${r.name}`} /></td>
              <td className="readout p-2.5">{r.over_time ? "Late" : rank}</td>
              <td className="p-2.5"><b className="font-medium">{r.name}</b><span className="block text-ink2">{r.email ?? r.group}</span></td>
              <td className="readout p-2.5">{r.score} of {r.total}</td><td className="readout p-2.5">{clock(r.seconds)}</td>
              <td className="p-2.5">{r.merit && <Badge tone="good">Merit</Badge>} <span className="readout text-xs">{r.certificate_no}</span></td><td className="p-2.5 text-ink2">{when(r.submitted_at)}</td>
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}
