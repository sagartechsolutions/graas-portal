"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Loader from "@/components/site/Loader";
import { SortBox, useSort, type SortCol } from "@/components/ui/Sort";
import { phoneText } from "@/lib/format";
import { shortDate } from "@/lib/money";
import MailFrame from "./MailFrame";
import { FOLLOWUP_TEMPLATE, KIND_GROUPS, QuestionPicker, STAGES, groupName, stageName, useReady, type Ready } from "./Ready";
import { Badge, Msg, lbl, sb, small, type Tone } from "./shared";

export type Target = { kind: "lead" | "user" | "chapter" | "expert"; id: string; stage?: string | null; name?: string | null; start?: "email" | "whatsapp" | "call" };

const KIND_NAME: Record<string, string> = { lead: "Enquiries", user: "Sign-ups and members", chapter: "Chapters", expert: "Experts" };
const CHANNEL: Record<string, string> = { email: "Email", whatsapp: "WhatsApp", call: "Call", note: "Note" };

/** "2 hours ago", "3 days ago", or the date. */
export function ago(d?: string | null) {
  if (!d) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (m < 2) return "just now";
  if (m < 60) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ${h === 1 ? "hour" : "hours"} ago`;
  const dd = Math.round(h / 24);
  return dd < 15 ? `${dd} ${dd === 1 ? "day" : "days"} ago` : shortDate(d);
}
const at = (d: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(d));
const waLink = (n: string, t: string) => `https://wa.me/${n}?text=${encodeURIComponent(t)}`;

/** Ready messages for this person: the ones for their step first, then their groups, then the rest. */
function choices(list: Ready[] | null, kind: string, stage?: string | null) {
  const msgs = (list ?? []).filter((r) => r.kind === "message" && r.active);
  const groups = KIND_GROUPS[kind] ?? ["general"];
  const first = stage ? msgs.filter((r) => r.stage === stage) : [];
  const mine = groups.flatMap((g) => msgs.filter((r) => r.grp === g && !first.includes(r)).map((r) => r));
  const rest = msgs.filter((r) => !first.includes(r) && !mine.includes(r));
  return { first, mine, rest };
}

function History({ list }: { list: any[] }) {
  if (!list?.length) return <p className="text-sm text-ink2">Nobody from GRAAS has contacted them from here yet.</p>;
  return (
    <ul className="grid gap-2">
      {list.map((h, i) => (
        <li key={i} className="rounded-xl bg-mist px-3 py-2 text-[0.95rem]">
          <span className="font-semibold">{CHANNEL[h.channel] ?? h.channel}</span>
          <span className="text-ink2">
            {" "}
            by {h.by ?? "staff"}, {at(h.at)}
            {h.stage ? `, ${stageName(h.stage)}` : ""}
            {h.channel === "email" && h.status ? `, ${h.status === "sent" ? "sent" : h.status === "failed" ? "failed" : h.status === "skipped" ? "not sent" : "waiting to go out"}` : ""}
          </span>
          {h.subject && <span className="block">{h.subject}</span>}
          {h.note && <span className="block whitespace-pre-line">{h.note}</span>}
        </li>
      ))}
    </ul>
  );
}

/* ---------- One person: email, WhatsApp or call ---------- */

export function Composer({ target, onClose, onDone }: { target: Target; onClose: () => void; onDone?: () => void }) {
  const { list } = useReady();
  const [ready, setReady] = useState<string>("");
  const [d, setD] = useState<any>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [wa, setWa] = useState("");
  const [note, setNote] = useState("");
  const [tab, setTab] = useState<"email" | "whatsapp" | "call">(target.start ?? "email");
  const [preview, setPreview] = useState(false);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const picked = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const { first, mine, rest } = useMemo(() => choices(list, target.kind, target.stage), [list, target.kind, target.stage]);

  const draft = useCallback(
    async (id: string, auto = false) => {
      setMsg(null);
      const { data, error } = await sb().rpc("staff_followup_draft", { p_kind: target.kind, p_id: target.id, p_ready: id || null, p_stage: auto ? (target.stage ?? null) : null });
      const r = error ? { ok: false, error: error.message } : data;
      setD(r);
      if (r?.ok) {
        if (auto) setReady(r.ready ?? "");
        setSubject(r.subject ?? "");
        setBody(r.body ?? "");
        setWa(r.wa_text ?? "");
        if (!r.can_email && r.can_contact && r.wa) setTab("whatsapp");
      }
    },
    [target.kind, target.id, target.stage],
  );
  // On opening, GRAAS picks the message that fits this person and their step best.
  useEffect(() => {
    if (picked.current) return;
    picked.current = true;
    Promise.resolve().then(() => draft("", true));
  }, [draft]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    box.current?.focus();
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  function choose(id: string) {
    if ((body.trim() || subject.trim()) && d?.ok && (body !== d.body || subject !== d.subject) && !window.confirm("Replace what you have written with this ready message?")) return;
    setReady(id);
    draft(id);
  }
  async function send() {
    setBusy(true);
    setMsg(null);
    const { data, error } = await sb().rpc("staff_followup_send", { p_kind: target.kind, p_id: target.id, p_stage: target.stage ?? null, p_ready: ready || null, p_subject: subject, p_body: body });
    setBusy(false);
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? error?.message ?? "The email could not be sent." });
    setD((x: any) => ({ ...x, history: data.history }));
    setMsg({ tone: "good", text: `Email queued to ${data.to}. It goes out within a minute or two, and replies come to the GRAAS inbox.` });
    onDone?.();
  }
  async function log(channel: "whatsapp" | "call" | "note") {
    setBusy(true);
    setMsg(null);
    const { data, error } = await sb().rpc("staff_followup_log", { p_kind: target.kind, p_id: target.id, p_stage: target.stage ?? null, p_channel: channel, p_ready: ready || null, p_note: channel === "whatsapp" ? null : note });
    setBusy(false);
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "This could not be saved." });
    setD((x: any) => ({ ...x, history: data.history }));
    if (channel !== "whatsapp") {
      setNote("");
      setMsg({ tone: "good", text: channel === "call" ? "Call saved. Your colleagues see it in the list." : "Note saved." });
    }
    onDone?.();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(wa);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setMsg({ tone: "warn", text: "Copying is not allowed in this browser. Select the text and copy it yourself." });
    }
  }
  const addQuestions = (t: string) => {
    setAsk(false);
    if (tab === "whatsapp") setWa((x) => (x.trim() ? `${x.trimEnd()}\n\n${t}` : t));
    else {
      // Questions go above the signature when there is one.
      setBody((x) => {
        const sig = x.search(/\n\s*\n(Warm regards|Regards|Thank you|Thanks),?\s*\n/i);
        return sig > 0 ? `${x.slice(0, sig).trimEnd()}\n\n${t}${x.slice(sig)}` : x.trim() ? `${x.trimEnd()}\n\n${t}` : t;
      });
    }
  };
  const opt = (r: Ready) => (
    <option key={r.id} value={r.id}>
      {r.title}
    </option>
  );
  const blocked = d?.ok && !d.can_contact;

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-ink/40 sm:items-start sm:p-6" role="dialog" aria-modal="true" aria-label={`Follow up with ${target.name ?? "this person"}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden bg-paper shadow-2xl outline-none sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-line bg-white px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-sm text-ink2">{target.stage ? stageName(target.stage) : "Message from GRAAS"}</p>
            <h2 className="truncate text-xl font-semibold">{d?.name || target.name || "Follow up"}</h2>
            {d?.ok && (
              <p className="text-sm text-ink2 [overflow-wrap:anywhere]">
                {[d.to, d.phone ? phoneText(d.phone) : null].filter(Boolean).join(" · ") || "No email or mobile number"}
              </p>
            )}
          </div>
          <button type="button" className="btn btn-quiet !min-h-10 shrink-0 !px-4 !py-1.5" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="grid gap-5 overflow-y-auto px-4 py-5 sm:px-6">
          {!d || !list ? (
            <Loader size="card" />
          ) : !d.ok ? (
            <Msg tone="bad">{d.error ?? "This could not be opened."}</Msg>
          ) : (
            <>
              {(d.warnings ?? []).map((w: string) => (
                <Msg key={w} tone={/Do not contact/.test(w) ? "bad" : "warn"}>
                  {w}
                </Msg>
              ))}
              {!blocked && (
                <>
                  <label className={lbl}>
                    Ready message
                    <select className="field" value={ready} onChange={(e) => choose(e.target.value)}>
                      <option value="">Write my own</option>
                      {first.length > 0 && <optgroup label="For this step">{first.map(opt)}</optgroup>}
                      {(KIND_GROUPS[target.kind] ?? []).map((g) => {
                        const rs = mine.filter((r) => r.grp === g);
                        return rs.length ? (
                          <optgroup key={g} label={groupName(g)}>
                            {rs.map(opt)}
                          </optgroup>
                        ) : null;
                      })}
                      {rest.length > 0 && <optgroup label="Other messages">{rest.map(opt)}</optgroup>}
                    </select>
                    {ready && (list.find((r) => r.id === ready)?.purpose ?? "") && <span className="text-sm font-normal text-ink2">{list.find((r) => r.id === ready)?.purpose}</span>}
                  </label>
                  <div role="tablist" className="flex w-fit gap-1 rounded-full bg-mist p-1">
                    {(
                      [
                        ["email", "Email"],
                        ["whatsapp", "WhatsApp"],
                        ["call", "Call or note"],
                      ] as const
                    ).map(([k, t]) => (
                      <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-[0.95rem] font-semibold ${tab === k ? "bg-ink text-white" : "text-ink2 hover:text-ink"}`}>
                        {t}
                      </button>
                    ))}
                  </div>

                  {tab === "email" &&
                    (!d.to ? (
                      <Msg tone="warn">There is no email address for this person. Use WhatsApp or call.</Msg>
                    ) : (
                      <div className="grid gap-4">
                        <label className={lbl}>
                          Subject
                          <input className="field font-normal" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} />
                        </label>
                        <label className={lbl}>
                          Message
                          <textarea className="field min-h-80 text-[0.95rem] font-normal leading-relaxed" maxLength={8000} value={body} onChange={(e) => setBody(e.target.value)} />
                          <span className="text-sm font-normal text-ink2">Their details are already filled in. Change anything you like before sending. **bold** shows in bold, and a line with only [Text](https://graas.org.in/…) becomes a button.</span>
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className={small} onClick={() => setAsk(!ask)}>
                            {ask ? "Hide questions" : "Add questions"}
                          </button>
                          <button type="button" className={small} onClick={() => setPreview(!preview)}>
                            {preview ? "Hide the preview" : "See the email as they will"}
                          </button>
                        </div>
                        {ask && <QuestionPicker groups={KIND_GROUPS[target.kind] ?? ["general"]} onInsert={addQuestions} onClose={() => setAsk(false)} />}
                        {preview && <MailFrame template={FOLLOWUP_TEMPLATE} vars={{ subject, body, name: "" }} />}
                        {!d.email_on && <Msg tone="warn">Email sending is switched off under Messages, so nothing can be sent now.</Msg>}
                        <button type="button" className="btn btn-go justify-self-start" disabled={busy || !d.can_email || !d.email_on || subject.trim().length < 3 || body.trim().length < 20} onClick={send}>
                          {busy ? "Sending…" : `Send the email to ${d.to}`}
                        </button>
                      </div>
                    ))}

                  {tab === "whatsapp" &&
                    (!d.wa ? (
                      <Msg tone="warn">There is no usable mobile number for this person.</Msg>
                    ) : (
                      <div className="grid gap-4">
                        <label className={lbl}>
                          WhatsApp message to {phoneText(d.phone)}
                          <textarea className="field min-h-52 text-[0.95rem] font-normal leading-relaxed" maxLength={1500} value={wa} onChange={(e) => setWa(e.target.value)} />
                          <span className="text-sm font-normal text-ink2">Opens WhatsApp on this device with the message ready. You press send in WhatsApp, from your own number. GRAAS records that you wrote to them.</span>
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <a className={`btn btn-go ${wa.trim() ? "" : "pointer-events-none opacity-50"}`} href={waLink(d.wa, wa)} target="_blank" rel="noopener noreferrer" onClick={() => log("whatsapp")}>
                            Open in WhatsApp
                          </a>
                          <button type="button" className="btn btn-quiet" onClick={copy} disabled={!wa.trim()}>
                            {copied ? "Copied" : "Copy the text"}
                          </button>
                          <button type="button" className="btn btn-quiet" onClick={() => setAsk(!ask)}>
                            {ask ? "Hide questions" : "Add questions"}
                          </button>
                        </div>
                        {ask && <QuestionPicker groups={KIND_GROUPS[target.kind] ?? ["general"]} onInsert={addQuestions} onClose={() => setAsk(false)} />}
                      </div>
                    ))}

                  {tab === "call" && (
                    <div className="grid gap-4">
                      {d.phone ? (
                        <a className="btn btn-primary justify-self-start" href={`tel:${d.wa ? `+${d.wa}` : d.phone}`}>
                          Call {phoneText(d.phone)}
                        </a>
                      ) : (
                        <Msg tone="warn">There is no mobile number for this person.</Msg>
                      )}
                      <label className={lbl}>
                        What happened, or a note for colleagues
                        <textarea className="field min-h-28 font-normal" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: Spoke to her, she will pay on Friday after the scholarship comes. Call again on Monday." />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn btn-go" disabled={busy || !d.phone} onClick={() => log("call")}>
                          Save the call
                        </button>
                        <button type="button" className="btn btn-quiet" disabled={busy || !note.trim()} onClick={() => log("note")}>
                          Save as a note only
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
              <section className="grid gap-2 border-t border-line pt-4">
                <h3 className="font-semibold">Contact so far</h3>
                <History list={d.history ?? []} />
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Many people: one ready message, each with their own details ---------- */

function Bulk({ rows, stage, onClose, onDone }: { rows: any[]; stage: string; onClose: () => void; onDone: () => void }) {
  const { list } = useReady();
  const kind = rows[0]?.kind ?? "user";
  const { first, mine, rest } = useMemo(() => choices(list, kind, stage), [list, kind, stage]);
  const [ready, setReady] = useState("");
  const [d, setD] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null);
  useEffect(() => {
    if (list && !ready && first[0]) Promise.resolve().then(() => setReady(first[0].id));
  }, [list, first, ready]);
  useEffect(() => {
    if (!ready || !rows[0]) return;
    let live = true;
    sb()
      .rpc("staff_followup_draft", { p_kind: rows[0].kind, p_id: rows[0].id, p_ready: ready })
      .then(({ data }) => live && setD(data));
    return () => {
      live = false;
    };
  }, [ready, rows]);
  async function send() {
    setBusy(true);
    const { data, error } = await sb().rpc("staff_followup_bulk", { p_targets: rows.map((r) => ({ kind: r.kind, id: r.id, stage: r.stage })), p_ready: ready });
    setBusy(false);
    setRes(error || !data?.ok ? { ok: false, error: data?.error ?? error?.message } : data);
    onDone();
  }
  const opt = (r: Ready) => (
    <option key={r.id} value={r.id}>
      {r.title}
    </option>
  );
  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-ink/40 sm:items-start sm:p-6" role="dialog" aria-modal="true" aria-label="Send to the people you chose" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden bg-paper shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-line bg-white px-4 py-3 sm:px-6">
          <div>
            <p className="text-sm text-ink2">{stageName(stage)}</p>
            <h2 className="text-xl font-semibold">
              One email to {rows.length} {rows.length === 1 ? "person" : "people"}
            </h2>
          </div>
          <button type="button" className="btn btn-quiet !min-h-10 !px-4 !py-1.5" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="grid gap-5 overflow-y-auto px-4 py-5 sm:px-6">
          {res ? (
            res.ok ? (
              <div className="grid gap-3">
                <Msg tone={res.sent ? "good" : "warn"}>
                  {res.sent ? `${res.sent} ${res.sent === 1 ? "email" : "emails"} queued. Each has the person's own details; they go out over the next few minutes.` : "Nothing was sent."}
                </Msg>
                {res.skipped?.length > 0 && (
                  <div className="plate p-4">
                    <p className="font-semibold">Left out ({res.skipped.length})</p>
                    <ul className="mt-2 grid gap-1 text-[0.95rem]">
                      {res.skipped.map((s: any, i: number) => (
                        <li key={i}>
                          {s.name}: <span className="text-ink2">{s.why}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <button type="button" className="btn btn-go justify-self-start" onClick={onClose}>
                  Done
                </button>
              </div>
            ) : (
              <Msg tone="bad">{res.error ?? "This could not be sent."}</Msg>
            )
          ) : (
            <>
              <p className="text-ink2">Each person gets the message with their own name and details. Anyone contacted in the last three days, anyone who switched off news emails, and anyone who has moved on from this step is left out by itself. To change the words for one person, open them on their own instead.</p>
              <label className={lbl}>
                Ready message
                <select className="field" value={ready} onChange={(e) => setReady(e.target.value)}>
                  <option value="">Choose one</option>
                  {first.length > 0 && <optgroup label="For this step">{first.map(opt)}</optgroup>}
                  {mine.length > 0 && <optgroup label={groupName((KIND_GROUPS[kind] ?? ["general"])[0])}>{mine.map(opt)}</optgroup>}
                  {rest.length > 0 && <optgroup label="Other messages">{rest.map(opt)}</optgroup>}
                </select>
              </label>
              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                <div className="grid gap-2">
                  <p className="text-sm font-semibold">As {rows[0]?.name ?? "the first person"} will get it</p>
                  {!ready ? <p className="text-ink2">Choose a message to see it.</p> : !d ? <Loader size="card" /> : d.ok ? <MailFrame template={FOLLOWUP_TEMPLATE} vars={{ subject: d.subject, body: d.body, name: "" }} /> : <Msg tone="bad">{d.error}</Msg>}
                </div>
                <div className="plate p-4">
                  <p className="font-semibold">Goes to</p>
                  <ul className="mt-2 grid max-h-80 gap-1 overflow-y-auto text-[0.95rem]">
                    {rows.map((r) => (
                      <li key={r.kind + r.id} className="[overflow-wrap:anywhere]">
                        {r.name} <span className="text-ink2">{r.email}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <button type="button" className="btn btn-go justify-self-start" disabled={busy || !ready || !d?.ok} onClick={send}>
                {busy ? "Sending…" : `Send to ${rows.length} ${rows.length === 1 ? "person" : "people"}`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- The list ---------- */

function Detail({ r }: { r: any }) {
  const i = r.info ?? {};
  const lines: string[] = [];
  if (r.kind === "lead") {
    lines.push(`Interested in ${i.interest}`);
    if (i.message) lines.push(`“${i.message}”`);
  }
  if (r.kind === "user" && (r.stage === "pay" || r.stage === "verify")) {
    lines.push(`${i.plan}, ${i.fee} a year`);
    if (i.payment) lines.push(`Payment of ${i.payment.amount} started ${ago(i.payment.at)}, not completed${i.payment.why ? `: ${i.payment.why}` : ""}`);
  }
  if (r.kind === "user" && (r.stage === "first_login" || r.stage === "profile")) lines.push([i.plan, i.member_no].filter(Boolean).join(", "));
  if (r.stage === "profile" && i.reminders) lines.push(`${i.reminders} automatic ${i.reminders === 1 ? "reminder" : "reminders"} sent`);
  if (r.kind === "chapter") {
    if (r.stage === "chapter_students") lines.push(`${i.idle} of ${i.students} students have not signed in`);
    if (r.stage === "chapter_changes" && i.reason) lines.push(`Asked for: ${i.reason}`);
  }
  if (r.kind === "expert" && i.headline) lines.push(i.headline);
  return (
    <div className="grid gap-1 text-[0.95rem]">
      {lines.filter(Boolean).map((l, n) => (
        <p key={n} className="text-ink2 [overflow-wrap:anywhere]">
          {l}
        </p>
      ))}
      {r.missing?.length > 0 && (
        <ul className="grid gap-0.5">
          {r.missing.map((m: string) => (
            <li key={m} className="flex gap-2">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-go" />
              <span>{m}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const FOLLOW_SORT: SortCol<any>[] = [
  { key: "since", label: "Waiting since", type: "date", get: (r) => r.since, asc: "Waiting longest first", desc: "Newest first" },
  { key: "name", label: "Name", get: (r) => r.name },
  { key: "step", label: "Step", type: "number", only: "asc", get: (r) => STAGES.findIndex(([s]) => s === r.stage), asc: "By step" },
  { key: "contact", label: "Last contact", type: "date", get: (r) => r.last?.at },
  { key: "never", label: "Not contacted", type: "number", only: "asc", get: (r) => (r.last ? 1 : 0), asc: "Not contacted yet first" },
  { key: "org", label: "College or company", get: (r) => r.org },
  { key: "place", label: "Place", get: (r) => r.place },
];

export function FollowUps({ open, canOpen = {} }: { open?: (kind: string, id: string) => void; canOpen?: Record<string, boolean> }) {
  const [d, setD] = useState<any>(null);
  const [all, setAll] = useState(false);
  const [stage, setStage] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [one, setOne] = useState<Target | null>(null);
  const [bulk, setBulk] = useState(false);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const sorter = useSort("followups", FOLLOW_SORT, "since:desc");
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc("staff_followups", { p_all: all });
    setD(error ? { ok: false, error: error.message } : data);
  }, [all]);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  const rows: any[] = useMemo(() => d?.rows ?? [], [d]);
  const counts = useMemo(() => rows.reduce((a: Record<string, number>, r) => ((a[r.stage] = (a[r.stage] ?? 0) + 1), a), {}), [rows]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return sorter.apply(rows.filter((r) => (!stage || r.stage === stage) && (!s || [r.name, r.email, r.phone, r.org, r.place].some((v) => v?.toLowerCase().includes(s)))));
  }, [rows, stage, q, sorter]);
  const key = (r: any) => `${r.kind}:${r.id}:${r.stage}`;
  const picked = shown.filter((r) => sel.includes(key(r)));

  if (!d) return <Loader size="card" />;
  if (!d.ok) return <Msg tone="bad">{d.error ?? "This could not be loaded."}</Msg>;

  async function mark(r: any, action: "snooze" | "done" | "clear") {
    const { data, error } = await sb().rpc("staff_followup_mark", { p_kind: r.kind, p_id: r.id, p_stage: r.stage, p_action: action, p_days: 7 });
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "This could not be saved." });
    setMsg({ tone: "good", text: action === "snooze" ? `${r.name} is hidden for 7 days.` : action === "done" ? `${r.name} is marked done for this step.` : `${r.name} is back in the list.` });
    load();
  }
  const kinds = ["lead", "user", "chapter", "expert"].filter((k) => d.can?.[k]);
  const bulkable = !!stage && picked.length > 0;

  return (
    <div className="grid max-w-6xl gap-5">
      <p className="max-w-3xl text-ink2">
        Everyone who started something on GRAAS and has not finished it: enquiries without a reply, sign-ups not paid, chapters not sent, experts waiting. Open a person to send a ready message by email or WhatsApp, with their own details filled in, or to note a call. Everything you do is recorded here, so colleagues do not contact the same person twice.
      </p>
      {!d.email_on && <Msg tone="warn">Email sending is switched off under Messages. You can still use WhatsApp and calls.</Msg>}
      {d.email_on && d.room < 20 && <Msg tone="warn">Only {d.room} emails are left for today within the daily limit. Codes and receipts still go out first.</Msg>}
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}

      <div className="grid gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => { setStage(""); setSel([]); }} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${!stage ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink"}`}>
            Everyone <span className="readout ml-1 opacity-70">{rows.length}</span>
          </button>
          {STAGES.filter(([s]) => counts[s]).map(([s, t]) => (
            <button key={s} type="button" onClick={() => { setStage(s); setSel([]); }} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${stage === s ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink"}`}>
              {t} <span className="readout ml-1 opacity-70">{counts[s]}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className={`${lbl} min-w-56 flex-1`}>
            Search
            <input className="field !min-h-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, mobile, college or city" />
          </label>
          <SortBox s={sorter} />
          <label className="flex items-center gap-2 pb-2 text-sm font-semibold">
            <input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={all} onChange={(e) => setAll(e.target.checked)} />
            Also show snoozed and done
          </label>
          <button type="button" className={`${small} mb-1`} onClick={load}>
            Refresh
          </button>
        </div>
        <p className="text-sm text-ink2">You see: {kinds.map((k) => KIND_NAME[k]).join(", ")}. Choose one step to email several people at once.</p>
      </div>

      <ul className="grid gap-2.5 pb-20">
        {shown.map((r) => {
          const k = key(r);
          const hidden = r.mark && (r.mark.done || (r.mark.snooze_until && new Date(r.mark.snooze_until) > new Date()));
          const noContact = r.kind === "lead" && r.info?.consent === false;
          return (
            <li key={k} className={`plate grid gap-3 p-4 sm:p-5 ${hidden ? "opacity-60" : ""}`}>
              <div className="flex items-start gap-3">
                {stage && r.email && !noContact && (
                  <input type="checkbox" aria-label={`Choose ${r.name}`} className="mt-1 h-5 w-5 shrink-0 accent-[#067a2e]" checked={sel.includes(k)} onChange={(e) => setSel((x) => (e.target.checked ? [...x, k] : x.filter((y) => y !== k)))} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold">{r.name || "No name"}</span>
                    <Badge tone={["pay", "lead_new", "chapter_draft", "expert_new"].includes(r.stage) ? "warn" : "plain"}>{r.label}</Badge>
                    {noContact && <Badge tone="bad">Did not agree to be contacted</Badge>}
                    {!r.news && <Badge>Stopped news emails</Badge>}
                    {r.mark?.done && <Badge>Done</Badge>}
                    {r.mark?.snooze_until && !r.mark.done && new Date(r.mark.snooze_until) > new Date() && <Badge>Snoozed till {shortDate(r.mark.snooze_until)}</Badge>}
                  </div>
                  <p className="text-sm text-ink2 [overflow-wrap:anywhere]">
                    {[r.org, r.place, r.email, r.phone ? phoneText(r.phone) : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className="shrink-0 text-right text-sm text-ink2">{ago(r.since)}</span>
              </div>
              <Detail r={r} />
              <p className="text-sm">
                {r.last ? (
                  <>
                    <span className="font-semibold">Last contact:</span> {CHANNEL[r.last.channel] ?? r.last.channel} by {r.last.by ?? "staff"}, {ago(r.last.at)}
                    {r.last.note ? ` · ${r.last.note}` : r.last.subject ? ` · ${r.last.subject}` : ""}
                    {r.times > 1 ? ` (${r.times} in all)` : ""}
                  </>
                ) : (
                  <span className="font-semibold text-[#8a4b00]">Not contacted yet</span>
                )}
                {r.mail && (
                  <span className="text-ink2">
                    {" "}
                    · Automatic email: {r.mail.label}, {ago(r.mail.at)}
                  </span>
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-go !min-h-10 !px-4 !py-1.5" disabled={noContact} onClick={() => setOne({ kind: r.kind, id: r.id, stage: r.stage, name: r.name })}>
                  Follow up
                </button>
                {r.wa && !noContact && (
                  <button type="button" className={small} onClick={() => setOne({ kind: r.kind, id: r.id, stage: r.stage, name: r.name, start: "whatsapp" })}>
                    WhatsApp
                  </button>
                )}
                {r.phone && !noContact && (
                  <a className={small} href={`tel:${r.wa ? `+${r.wa}` : r.phone}`}>
                    Call
                  </a>
                )}
                {open && canOpen[r.kind] && (
                  <button type="button" className={small} onClick={() => open(r.kind, r.id)}>
                    {r.kind === "chapter" ? "Open the chapter" : r.kind === "expert" ? "Open the application" : "Open the record"}
                  </button>
                )}
                {r.stage === "lead_joined" && (
                  <button
                    type="button"
                    className={small}
                    onClick={async () => {
                      const { error } = await sb().from("leads").update({ status: "converted" }).eq("id", r.id);
                      setMsg(error ? { tone: "bad", text: error.message } : { tone: "good", text: `${r.name} is marked as joined.` });
                      load();
                    }}
                  >
                    Mark as joined
                  </button>
                )}
                {hidden ? (
                  <button type="button" className={small} onClick={() => mark(r, "clear")}>
                    Show again
                  </button>
                ) : (
                  <>
                    <button type="button" className={small} onClick={() => mark(r, "snooze")}>
                      Snooze 7 days
                    </button>
                    <button type="button" className={small} onClick={() => mark(r, "done")}>
                      Done
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
        {shown.length === 0 && <li className="plate-soft px-4 py-10 text-center text-ink2">{rows.length ? "Nobody matches." : "Nobody is waiting for a follow-up. Well done."}</li>}
      </ul>

      {stage && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(0,14,33,0.08)] backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
            <span className="text-sm font-semibold">
              {picked.length} of {shown.filter((r) => r.email && !(r.kind === "lead" && r.info?.consent === false)).length} chosen
            </span>
            <button type="button" className={small} onClick={() => setSel(picked.length ? [] : shown.filter((r) => r.email && !(r.kind === "lead" && r.info?.consent === false)).slice(0, 50).map(key))}>
              {picked.length ? "Clear" : "Choose all (up to 50)"}
            </button>
            <button type="button" className="btn btn-go !min-h-10 !px-4 !py-1.5" disabled={!bulkable || picked.length > 50} onClick={() => setBulk(true)}>
              Email the chosen people
            </button>
            {picked.length > 50 && <span className="text-sm text-[#8f1a11]">At most 50 at a time.</span>}
          </div>
        </div>
      )}

      {one && <Composer target={one} onClose={() => { setOne(null); load(); }} />}
      {bulk && (
        <Bulk
          rows={picked}
          stage={stage}
          onClose={() => {
            setBulk(false);
            setSel([]);
            load();
          }}
          onDone={() => {}}
        />
      )}
    </div>
  );
}
