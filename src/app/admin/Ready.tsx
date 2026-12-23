"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Loader from "@/components/site/Loader";
import { SortBox, useSort, type SortCol } from "@/components/ui/Sort";
import type { Template } from "../../../supabase/functions/_shared/messaging";
import MailFrame from "./MailFrame";
import { Badge, Msg, lbl, sb, small, type Tone } from "./shared";

/* ---------- Shared names ---------- */

export const GROUPS: [string, string][] = [
  ["enquiry", "Enquiries"],
  ["signup", "Sign-up and payment"],
  ["verify", "Institution and company checks"],
  ["member", "Members"],
  ["chapter", "Chapters"],
  ["expert", "Experts"],
  ["help", "Help replies"],
  ["general", "General"],
];
export const groupName = (g: string) => GROUPS.find(([k]) => k === g)?.[1] ?? g;

/** The steps of the follow-up list, in the order they are shown. Same names as private.followup_label. */
export const STAGES: [string, string, string][] = [
  ["lead_new", "New enquiry", "lead"],
  ["lead_open", "Enquiry, no reply yet", "lead"],
  ["lead_joined", "Enquiry: now has an account", "lead"],
  ["pay", "Signed up, not paid", "user"],
  ["verify", "Waiting for the GRAAS check", "user"],
  ["no_plan", "Account, no application", "user"],
  ["first_login", "Login not used yet", "user"],
  ["profile", "Profile still not complete", "user"],
  ["chapter_draft", "Chapter started, not sent", "chapter"],
  ["chapter_changes", "Chapter sent back for a change", "chapter"],
  ["chapter_students", "Chapter students not signed in", "chapter"],
  ["expert_new", "Expert application to answer", "expert"],
  ["expert_waiting", "Expert has not answered", "expert"],
  ["expert_idle", "Approved expert, no session yet", "expert"],
];
export const stageName = (s?: string | null) => STAGES.find(([k]) => k === s)?.[1] ?? "";

/** Which groups of ready messages fit each kind of person, best first. */
export const KIND_GROUPS: Record<string, string[]> = {
  lead: ["enquiry", "general"],
  user: ["signup", "verify", "member", "help", "general"],
  chapter: ["chapter", "general"],
  expert: ["expert", "general"],
};

/** Placeholders staff can use, with what they become. */
export const KEYS: [string, string, string][] = [
  ["name", "First name, or Dr. / Prof. and the name", "Asha"],
  ["full_name", "Full name", "Asha Patil"],
  ["signature", "Your name, then GRAAS team, on two lines (only GRAAS team if your admin login has no name)", "Your name\nGRAAS team"],
  ["sign_off", "The same on one line, for WhatsApp", "Your name, GRAAS team"],
  ["staff_name", "Your own name", "Your name"],
  ["link", "The right page for their next step", "https://graas.org.in/account?tab=overview"],
  ["missing", "What is still missing, one line each", "• Add your photo\n• Add your date of birth"],
  ["missing_short", "The same in one line, for WhatsApp", "add your photo and add your date of birth"],
  ["plan", "Their membership type", "Student"],
  ["fee", "The fee of that type, from Plans and fees", "₹500"],
  ["terms", "Longer terms and their discounts", "1 year, 3 years at 15% off, 5 years at 25% off and Lifetime (10 years) at 40% off"],
  ["member_no", "Member number", "GRAAS-STU-26-00012"],
  ["valid_till", "Membership end date", "31 Dec 2027"],
  ["login", "Their login (email or user ID)", "asha@example.com"],
  ["organisation", "College, school or company", "your institution"],
  ["city", "City", "Nashik"],
  ["interest", "What they ticked on the enquiry form", "membership and jobs or internships"],
  ["last_payment", "The payment that did not complete", "A payment of ₹500 was started on 20 Dec 2026 and did not complete."],
  ["reason", "The reason GRAAS gave (chapter sent back, decision)", "The letter is not signed by the principal."],
  ["chapter", "Chapter name", "Example College, Mechanical chapter"],
  ["chapter_code", "Chapter number", "GRAAS-CHAP-26-0001"],
  ["students", "Students on the chapter list", "6"],
  ["min_students", "Students needed to start a chapter", "10"],
  ["free_seats", "Free student seats of a chapter", "15"],
  ["seats_line", "A sentence on free seats (college) or free students (school)", "The first 15 approved students take the chapter's free seats."],
  ["idle", "Chapter students who have not signed in", "4"],
  ["headline", "Expert's headline", "PLC and robot cell trainer"],
  ["support_email", "GRAAS reply address", "connect@graas.org.in"],
  ["site", "The website", "https://graas.org.in"],
];
const SAMPLE: Record<string, string> = Object.fromEntries(KEYS.map(([k, , v]) => [k, v]));
export const fillSample = (t: string) => (t ?? "").replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k) => SAMPLE[k] ?? "");

export type Ready = {
  id: string;
  kind: "message" | "questions";
  grp: string;
  stage: string | null;
  title: string;
  purpose: string | null;
  subject: string | null;
  body: string | null;
  wa_text: string | null;
  items: string[];
  active: boolean;
  builtin: boolean;
  changed: boolean;
  by: string | null;
  updated_at: string;
};

/** The email that carries a personal message: the same layout as every GRAAS email. */
export const FOLLOWUP_TEMPLATE: Template = {
  event: "followup",
  channel: "email",
  audience: "member",
  enabled: true,
  subject: "{{subject}}",
  body: "{{body}}",
  wa_name: null,
  wa_lang: "en",
  wa_category: null,
  wa_params: [],
  wa_status: null,
};

/* The library is read once and shared by every screen that uses it, until it is changed. */
let cached: Promise<any> | null = null;
export function forgetReady() {
  cached = null;
}
export function useReady() {
  const [d, setD] = useState<any>(null);
  const load = useCallback(async (fresh = false) => {
    if (fresh || !cached) cached = Promise.resolve(sb().rpc("staff_ready")).then(({ data, error }) => (error ? { ok: false, error: error.message } : data));
    const r = await cached;
    if (!r?.ok) cached = null;
    setD(r);
  }, []);
  useEffect(() => {
    Promise.resolve().then(() => load());
  }, [load]);
  return { d, list: (d?.items ?? null) as Ready[] | null, canEdit: !!d?.can_edit, reload: () => load(true) };
}

/** A question set as text: the opening line, the questions numbered, the closing line. */
export function questionsText(set: Ready, picked: number[]) {
  const qs = picked.map((i, n) => `${n + 1}. ${set.items[i]}`);
  return [set.body, qs.join("\n"), set.wa_text].filter((x) => x && x.trim()).join("\n\n");
}

/* ---------- Question picker ---------- */

/** Question sets for a chat or an email. Tick the questions to ask and add them to the message. */
export function QuestionPicker({ groups, onInsert, onClose }: { groups: string[]; onInsert: (text: string) => void; onClose: () => void }) {
  const { list } = useReady();
  const sets = useMemo(() => (list ?? []).filter((r) => r.kind === "questions" && r.active), [list]);
  const mine = sets.filter((s) => groups.includes(s.grp));
  const rest = sets.filter((s) => !groups.includes(s.grp));
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, number[]>>({});
  const [more, setMore] = useState(false);
  if (!list) return <Loader size="card" />;
  const shown = more ? [...mine, ...rest] : mine;
  return (
    <div className="grid gap-2 rounded-2xl border border-line bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Questions to ask</p>
        <button type="button" className="text-sm font-semibold underline underline-offset-4" onClick={onClose}>
          Close
        </button>
      </div>
      {shown.length === 0 && <p className="text-sm text-ink2">No question sets for this yet. Add them in Admin, under Ready messages.</p>}
      <ul className="grid gap-2">
        {shown.map((s) => {
          const on = open === s.id;
          const pick = picked[s.id] ?? s.items.map((_, i) => i);
          return (
            <li key={s.id} className="rounded-xl bg-mist">
              <button type="button" aria-expanded={on} className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left" onClick={() => setOpen(on ? null : s.id)}>
                <span className="min-w-0">
                  <span className="block font-semibold">{s.title}</span>
                  <span className="block text-sm text-ink2">
                    {s.items.length} questions{groups.includes(s.grp) ? "" : `, ${groupName(s.grp)}`}
                    {s.purpose ? `. ${s.purpose}` : ""}
                  </span>
                </span>
                <span aria-hidden className="shrink-0 text-lg leading-6 text-ink2">
                  {on ? "−" : "+"}
                </span>
              </button>
              {on && (
                <div className="grid gap-2 px-3 pb-3">
                  {s.body && <p className="text-sm text-ink2">{s.body}</p>}
                  {s.items.map((q, i) => (
                    <label key={i} className="flex items-start gap-2.5 rounded-lg bg-white px-3 py-2 text-[0.95rem]">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-5 w-5 shrink-0 accent-[#067a2e]"
                        checked={pick.includes(i)}
                        onChange={(e) => setPicked((x) => ({ ...x, [s.id]: e.target.checked ? [...pick, i].sort((a, b) => a - b) : pick.filter((n) => n !== i) }))}
                      />
                      {q}
                    </label>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-go !min-h-10 !py-2" disabled={!pick.length} onClick={() => onInsert(questionsText(s, pick))}>
                      Add {pick.length === s.items.length ? "all" : pick.length} {pick.length === 1 ? "question" : "questions"} to the message
                    </button>
                    <button type="button" className={small} onClick={() => setPicked((x) => ({ ...x, [s.id]: pick.length ? [] : s.items.map((_, n) => n) }))}>
                      {pick.length ? "Untick all" : "Tick all"}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && (
        <button type="button" className="justify-self-start text-sm font-semibold underline underline-offset-4" onClick={() => setMore(!more)}>
          {more ? "Show fewer" : `Show ${rest.length} more question sets`}
        </button>
      )}
    </div>
  );
}

/* ---------- The library ---------- */

type Draft = { id?: string; kind: "message" | "questions"; grp: string; stage: string; title: string; purpose: string; subject: string; body: string; wa_text: string; items: string };
const blank = (kind: "message" | "questions"): Draft => ({
  kind,
  grp: kind === "questions" ? "expert" : "general",
  stage: "",
  title: "",
  purpose: "",
  subject: "",
  body: kind === "message" ? "Hi {{name}},\n\n\n\nWarm regards,\n{{signature}}" : "",
  wa_text: kind === "message" ? "Hello {{name}}, \n\n{{sign_off}}" : "",
  items: "",
});
const toDraft = (r: Ready, copy = false): Draft => ({
  id: copy ? undefined : r.id,
  kind: r.kind,
  grp: r.grp,
  stage: r.stage ?? "",
  title: copy ? `${r.title} (copy)` : r.title,
  purpose: r.purpose ?? "",
  subject: r.subject ?? "",
  body: r.body ?? "",
  wa_text: r.wa_text ?? "",
  items: (r.items ?? []).join("\n"),
});

function Editor({ start, onDone, onCancel }: { start: Draft; onDone: (msg: string) => void; onCancel: () => void }) {
  const [f, setF] = useState<Draft>(start);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const last = useRef<{ el: HTMLTextAreaElement | HTMLInputElement | null; key: "subject" | "body" | "wa_text" }>({ el: null, key: "body" });
  const q = f.kind === "questions";
  const put = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  function insert(k: string) {
    const { el, key } = last.current;
    const tag = `{{${k}}}`;
    if (!el) return setF((x) => ({ ...x, body: `${x.body}${tag}` }));
    const s = el.selectionStart ?? el.value.length;
    const e = el.selectionEnd ?? s;
    const v = el.value.slice(0, s) + tag + el.value.slice(e);
    setF((x) => ({ ...x, [key]: v }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + tag.length, s + tag.length);
    });
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const p = { ...f, items: q ? f.items.split("\n").map((x) => x.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean) : [] };
    const { data, error } = await sb().rpc("staff_ready_save", { p });
    setBusy(false);
    if (error || !data?.ok) return setErr(data?.error ?? error?.message ?? "This could not be saved.");
    forgetReady();
    onDone(f.id ? "Saved." : "Added.");
  }
  const previewVars = { subject: fillSample(f.subject), body: fillSample(f.body), name: "Asha" };
  return (
    <form onSubmit={save} className="grid gap-5">
      <button type="button" className="link justify-self-start text-sm" onClick={onCancel}>
        Back to ready messages
      </button>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="plate grid gap-4 p-5 sm:p-6">
          <h3 className="text-xl font-semibold">{f.id ? "Edit" : "New"} {q ? "question set" : "ready message"}</h3>
          <label className={lbl}>
            Name (only staff see it)
            <input className="field" maxLength={120} value={f.title} onChange={put("title")} required />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={lbl}>
              Group
              <select className="field" value={f.grp} onChange={put("grp")}>
                {GROUPS.map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className={lbl}>
              Offer it first for
              <select className="field" value={f.stage} onChange={put("stage")}>
                <option value="">Any step</option>
                {STAGES.map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className={lbl}>
            When to use it
            <input className="field" maxLength={300} value={f.purpose} onChange={put("purpose")} placeholder="For example: first reply to a college that asked about chapters" />
          </label>
          {q ? (
            <>
              <label className={lbl}>
                Opening line
                <input className="field" maxLength={500} value={f.body} onChange={put("body")} placeholder="For example: To understand your work better, could you tell us:" />
              </label>
              <label className={lbl}>
                Questions, one per line
                <textarea className="field min-h-64 text-[0.95rem] font-normal leading-relaxed" value={f.items} onChange={put("items")} required />
                <span className="text-sm font-normal text-ink2">Up to 30. They are numbered for you when they are added to a message.</span>
              </label>
              <label className={lbl}>
                Closing line (optional)
                <input className="field" maxLength={500} value={f.wa_text} onChange={put("wa_text")} placeholder="For example: You can answer all of them in one message." />
              </label>
            </>
          ) : (
            <>
              <label className={lbl}>
                Email subject
                <input className="field" maxLength={150} value={f.subject} onChange={put("subject")} onFocus={(e) => { last.current = { el: e.target, key: "subject" }; }} />
              </label>
              <label className={lbl}>
                Email text
                <textarea className="field min-h-80 font-mono text-sm font-normal leading-relaxed" maxLength={6000} value={f.body} onChange={put("body")} onFocus={(e) => { last.current = { el: e.target, key: "body" }; }} required />
                <span className="text-sm font-normal text-ink2">
                  **bold** for bold. A line with only [Button text](https://graas.org.in/…) becomes a button. Lines starting with • are a list.
                </span>
              </label>
              <label className={lbl}>
                WhatsApp text (short, no formatting)
                <textarea className="field min-h-32 text-[0.95rem] font-normal leading-relaxed" maxLength={1000} value={f.wa_text} onChange={put("wa_text")} onFocus={(e) => { last.current = { el: e.target, key: "wa_text" }; }} />
              </label>
            </>
          )}
          {err && <Msg tone="bad">{err}</Msg>}
          <div className="flex flex-wrap gap-3">
            <button className="btn btn-go !min-h-10 !py-2" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
            <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>
        <div className="grid gap-4">
          {!q && (
            <div className="plate grid gap-3 p-5">
              <h4 className="font-semibold">Details you can put in</h4>
              <p className="text-sm text-ink2">Tap one to add it where your cursor is. Each person gets their own details. A detail that a person does not have is left out.</p>
              <ul className="grid gap-1.5">
                {KEYS.map(([k, d]) => (
                  <li key={k} className="flex flex-wrap items-baseline gap-x-2">
                    <button type="button" className="readout rounded-md bg-mist px-2 py-0.5 text-[0.8rem] font-medium hover:bg-cobalt-soft" onClick={() => insert(k)}>
                      {`{{${k}}}`}
                    </button>
                    <span className="text-sm text-ink2">{d}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!q && f.body.trim() && (
            <div className="grid gap-2">
              <p className="text-sm font-semibold">Preview with a sample person</p>
              <MailFrame template={FOLLOWUP_TEMPLATE} vars={previewVars} />
            </div>
          )}
          {q && f.items.trim() && (
            <div className="plate grid gap-2 p-5">
              <p className="text-sm font-semibold">As it is added to a message</p>
              <p className="whitespace-pre-line text-[0.95rem]">
                {questionsText({ body: f.body, wa_text: f.wa_text, items: f.items.split("\n").map((x) => x.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean) } as Ready, f.items.split("\n").filter((x) => x.trim()).map((_, i) => i))}
              </p>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}

const READY_SORT: SortCol<Ready>[] = [
  { key: "group", label: "Group", type: "number", only: "asc", get: (r) => GROUPS.findIndex(([g]) => g === r.grp), asc: "By group" },
  { key: "title", label: "Name", get: (r) => r.title },
  { key: "changed", label: "Last changed", type: "date", get: (r) => r.updated_at },
  { key: "on", label: "Switched on", type: "number", get: (r) => (r.active ? 1 : 0), asc: "Switched off first", desc: "Switched on first" },
];

export function ReadyLibrary() {
  const { d, list, canEdit, reload } = useReady();
  const [kind, setKind] = useState<"message" | "questions">("message");
  const [grp, setGrp] = useState("");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Draft | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const sorter = useSort("ready", READY_SORT, "group:asc");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return sorter.apply(
      (list ?? [])
        .filter((r) => r.kind === kind && (!grp || r.grp === grp))
        .filter((r) => !s || [r.title, r.purpose, r.subject, r.body, ...(r.items ?? [])].some((x) => x?.toLowerCase().includes(s))),
    );
  }, [list, kind, grp, q, sorter]);

  if (!d) return <Loader size="card" />;
  if (!d.ok) return <Msg tone="bad">{d.error ?? "This could not be loaded."}</Msg>;
  if (edit)
    return (
      <Editor
        start={edit}
        onCancel={() => setEdit(null)}
        onDone={(t) => {
          setEdit(null);
          setMsg({ tone: "good", text: t });
          reload();
        }}
      />
    );

  async function act(r: Ready, action: string) {
    if (action === "remove" && !window.confirm(`Delete "${r.title}"? This cannot be undone.`)) return;
    if (action === "restore" && !window.confirm(`Put "${r.title}" back to its starting text? Your changes to it are replaced.`)) return;
    const { data, error } = await sb().rpc("staff_ready_action", { p_id: r.id, p_action: action });
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "This could not be done." });
    setMsg({ tone: "good", text: { off: "Switched off. It is no longer offered.", on: "Switched on.", restore: "Back to the starting text.", remove: "Deleted." }[action] ?? "Done." });
    forgetReady();
    reload();
  }

  const groupsHere = GROUPS.filter(([g]) => (list ?? []).some((r) => r.kind === kind && r.grp === g));
  return (
    <div className="grid max-w-6xl gap-5">
      <p className="max-w-3xl text-ink2">
        Messages for every common situation, with each person&apos;s own details filled in when you use them: in Follow-ups, Enquiries, a user record, a chapter and Help requests. Question sets are lists of questions you add to a chat or an email, for example to an expert applicant.
      </p>
      {!canEdit && <Msg>You can use these messages. Only the communications role or a super admin can change them.</Msg>}
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      <div className="flex flex-wrap items-end gap-3">
        <div role="tablist" className="flex gap-1 rounded-full bg-mist p-1">
          {(
            [
              ["message", "Messages"],
              ["questions", "Question sets"],
            ] as const
          ).map(([k, t]) => (
            <button key={k} role="tab" type="button" aria-selected={kind === k} onClick={() => { setKind(k); setGrp(""); setOpen(null); }} className={`rounded-full px-4 py-2 text-[0.95rem] font-semibold ${kind === k ? "bg-ink text-white" : "text-ink2 hover:text-ink"}`}>
              {t} <span className="readout opacity-70">{(list ?? []).filter((r) => r.kind === k).length}</span>
            </button>
          ))}
        </div>
        <label className={lbl}>
          Group
          <select className="field !min-h-10" value={grp} onChange={(e) => setGrp(e.target.value)}>
            <option value="">All groups</option>
            {groupsHere.map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className={`${lbl} min-w-52 flex-1`}>
          Search
          <input className="field !min-h-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Words in the name or text" />
        </label>
        <SortBox s={sorter} />
        {canEdit && (
          <button type="button" className="btn btn-go !min-h-10 !py-2" onClick={() => setEdit(blank(kind))}>
            {kind === "message" ? "Add a message" : "Add a question set"}
          </button>
        )}
      </div>
      <ul className="grid gap-2">
        {shown.map((r) => {
          const on = open === r.id;
          return (
            <li key={r.id} className={`plate ${r.active ? "" : "opacity-60"}`}>
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : r.id)} className="grid w-full gap-1 px-4 py-3 text-left sm:px-5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{r.title}</span>
                  <Badge>{groupName(r.grp)}</Badge>
                  {r.stage && <Badge tone="ink">{stageName(r.stage)}</Badge>}
                  {!r.active && <Badge tone="warn">Switched off</Badge>}
                  {r.changed && <Badge tone="good">Changed by staff</Badge>}
                  {!r.builtin && <Badge tone="good">Added by staff</Badge>}
                </span>
                {r.purpose && <span className="text-sm text-ink2">{r.purpose}</span>}
              </button>
              {on && (
                <div className="grid gap-4 border-t border-line px-4 py-4 sm:px-5">
                  {r.kind === "message" ? (
                    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                      <MailFrame template={FOLLOWUP_TEMPLATE} vars={{ subject: fillSample(r.subject ?? ""), body: fillSample(r.body ?? ""), name: "Asha" }} />
                      {r.wa_text ? (
                        <div className="grid content-start gap-2">
                          <p className="text-sm font-semibold">WhatsApp text</p>
                          <p className="whitespace-pre-line rounded-2xl bg-[#e7f6ec] p-4 text-[0.95rem]">{fillSample(r.wa_text)}</p>
                        </div>
                      ) : (
                        <p className="text-sm text-ink2">No WhatsApp text: this one is for email or a help reply.</p>
                      )}
                    </div>
                  ) : (
                    <p className="whitespace-pre-line text-[0.95rem]">{questionsText(r, r.items.map((_, i) => i))}</p>
                  )}
                  <p className="text-sm text-ink2">Shown with a sample person. Real messages use each person&apos;s own details.{r.by ? ` Last changed by ${r.by}.` : ""}</p>
                  {canEdit && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={small} onClick={() => setEdit(toDraft(r))}>
                        Edit
                      </button>
                      <button type="button" className={small} onClick={() => setEdit(toDraft(r, true))}>
                        Make a copy
                      </button>
                      <button type="button" className={small} onClick={() => act(r, r.active ? "off" : "on")}>
                        {r.active ? "Switch off" : "Switch on"}
                      </button>
                      {r.builtin && r.changed && (
                        <button type="button" className={small} onClick={() => act(r, "restore")}>
                          Back to the starting text
                        </button>
                      )}
                      {!r.builtin && (
                        <button type="button" className={small} onClick={() => act(r, "remove")}>
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {shown.length === 0 && <li className="plate-soft px-4 py-10 text-center text-ink2">Nothing here.</li>}
      </ul>
    </div>
  );
}
