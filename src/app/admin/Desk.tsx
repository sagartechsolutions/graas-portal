"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import PasswordInput from "@/components/ui/PasswordInput";
import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { portal } from "@/lib/browser";
import { shortDate } from "@/lib/money";
import { POLICY_DEFAULTS, type Policy } from "@/lib/policy-defaults";
import { QuestionPicker, useReady } from "./Ready";
import { SortBox, SortTh, useSort, type SortCol } from "@/components/ui/Sort";
import { Badge, Msg, type Tone, lbl, refreshSite, sb, small } from "./shared";

/* ---------- Policies ---------- */

export function Policies({ session }: { session: Session }) {
  const [saved, setSaved] = useState<Record<string, Policy>>({});
  const [edit, setEdit] = useState<Policy | null>(null);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const load = useCallback(async () => {
    const { data } = await sb().from("policies").select("slug,title,summary,body,effective_on");
    setSaved(Object.fromEntries((data ?? []).map((p: any) => [p.slug, p])));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const { error } = await sb().from("policies").upsert({ ...edit, is_published: true, updated_by: session.user.id });
    if (error) return setMsg({ tone: "bad", text: error.message });
    await refreshSite(session);
    setEdit(null);
    setMsg({ tone: "good", text: "Policy saved and published on the website." });
    load();
  }
  async function restore(slug: string) {
    await sb().from("policies").delete().eq("slug", slug);
    await refreshSite(session);
    setEdit(null);
    setMsg({ tone: "good", text: "The starting text is back in use." });
    load();
  }

  if (edit)
    return (
      <form onSubmit={save} className="plate grid max-w-4xl gap-4 p-5 sm:p-6">
        <h3 className="text-xl font-semibold">Edit: {edit.title}</h3>
        <label className={lbl}>
          Title
          <input className="field" value={edit.title} maxLength={100} onChange={(e) => setEdit({ ...edit, title: e.target.value })} required />
        </label>
        <label className={lbl}>
          One-line summary
          <input className="field" value={edit.summary} maxLength={200} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} />
        </label>
        <label className={lbl}>
          In effect from
          <input className="field max-w-52" type="date" value={edit.effective_on} onChange={(e) => setEdit({ ...edit, effective_on: e.target.value })} required />
        </label>
        <label className={lbl}>
          Text
          <textarea className="field min-h-[28rem] font-mono text-sm leading-relaxed" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} required />
          <span className="text-xs font-normal text-ink2">Start a line with ## for a heading and with - for a point. Any other line is a paragraph.</span>
        </label>
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-go !min-h-10 !py-2">Save and publish</button>
          <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => setEdit(null)}>
            Cancel
          </button>
          {saved[edit.slug] && POLICY_DEFAULTS.some((d) => d.slug === edit.slug) && (
            <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => restore(edit.slug)}>
              Go back to the starting text
            </button>
          )}
        </div>
      </form>
    );

  return (
    <div className="grid gap-4">
      <p className="max-w-3xl text-ink2">These are shown on the website and accepted by every member at sign-up. The starting text was drafted for GRAAS; read each one, correct it, set the date and save. Have the refund policy and terms checked by your legal adviser.</p>
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      <ul className="grid gap-2">
        {POLICY_DEFAULTS.map((d) => {
          const p = saved[d.slug] ?? d;
          return (
            <li key={d.slug} className="plate-soft flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span>
                <span className="font-semibold">{p.title}</span>
                <span className="block text-sm text-ink2">
                  In effect from {shortDate(p.effective_on)}. {p.summary}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <Badge tone={saved[d.slug] ? "good" : "warn"}>{saved[d.slug] ? "Saved by staff" : "Starting draft"}</Badge>
                <a className={small} href={`/policies/${d.slug}`} target="_blank">
                  View
                </a>
                <button type="button" className={small} onClick={() => setEdit({ ...p })}>
                  Edit
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- Help requests ---------- */

const TICKET_SORT: SortCol<any>[] = [
  { key: "sent", label: "Sent", type: "date", get: (t) => t.created_at, asc: "Waiting longest first", desc: "Newest first" },
  { key: "name", label: "Name", get: (t) => t.profile?.full_name },
  { key: "subject", label: "Subject", get: (t) => t.subject },
  { key: "status", label: "Status", type: "number", only: "asc", get: (t) => ["open", "answered", "closed"].indexOf(t.status), asc: "Status, waiting first" },
  { key: "replied", label: "Reply sent", type: "date", get: (t) => t.replied_at },
];

export function Helpdesk({ session }: { session: Session }) {
  const [rows, setRows] = useState<any[]>([]);
  const [show, setShow] = useState("open");
  const [reply, setReply] = useState<Record<string, string>>({});
  const [ask, setAsk] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const { list } = useReady();
  const replies = (list ?? []).filter((r) => r.kind === "message" && r.active && (r.grp === "help" || r.grp === "general"));
  async function fillReply(t: any, id: string) {
    if (!id) return;
    if ((reply[t.id] ?? "").trim() && !window.confirm("Replace what you have written with this ready reply?")) return;
    setErr("");
    const { data, error } = await sb().rpc("staff_followup_draft", { p_kind: "user", p_id: t.user_id, p_ready: id });
    if (error || !data?.ok) return setErr(data?.error ?? "The ready reply could not be filled in for this member.");
    setReply((r) => ({ ...r, [t.id]: data.body }));
  }
  const [busy, setBusy] = useState("");
  const [sent, setSent] = useState("");
  const lock = useRef(false);
  const sorter = useSort("helpdesk", TICKET_SORT, "sent:desc");
  const load = useCallback(async () => {
    const { data, error } = await sb().from("tickets").select("*, profile:profiles(full_name,email,phone)").order("created_at", { ascending: false }).limit(500);
    if (!error) setRows(data ?? []);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  async function answer(id: string, close = false) {
    const text = (reply[id] ?? "").trim();
    if ((!close && text.length < 2) || lock.current) return;
    if (text.length > 6000) return setErr("The reply is longer than 6,000 characters. Shorten it before sending.");
    lock.current = true;
    setBusy(id);
    setErr("");
    setSent("");
    // The row comes back only when it was really saved, so a reply is never cleared from the box without being sent.
    const { data, error } = await sb()
      .from("tickets")
      .update(close && !text ? { status: "closed" } : { reply: text, status: close ? "closed" : "answered", replied_by: session.user.id, replied_at: new Date().toISOString() })
      .eq("id", id)
      .select("id");
    lock.current = false;
    setBusy("");
    if (error || !data?.length) return setErr("The reply was not saved. Check your internet and try again. Your text is still in the box.");
    setReply((r) => ({ ...r, [id]: "" }));
    setSent(text ? "Reply sent. The member sees it in their account and gets an email." : "Closed.");
    load();
  }
  const shown = rows.filter((t) => show === "all" || t.status === show);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-ink2">Messages members send from the Help section of their account. Your reply appears there.</p>
        <span className="flex flex-wrap items-end gap-3">
          <label className={lbl}>
            Show
            <select className="field !min-h-10 w-auto" value={show} onChange={(e) => setShow(e.target.value)}>
              <option value="open">Waiting for reply</option>
              <option value="answered">Answered</option>
              <option value="closed">Closed</option>
              <option value="all">All</option>
            </select>
          </label>
          <SortBox s={sorter} />
        </span>
      </div>
      {sent && <Msg tone="good">{sent}</Msg>}
      {err && <Msg tone="bad">{err}</Msg>}
      <ul className="grid gap-3">
        {sorter.apply(shown).map((t) => (
          <li key={t.id} className="plate min-w-0 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{t.subject}</p>
                <p className="text-sm text-ink2">
                  {t.profile?.full_name}, {t.profile?.email}, {t.profile?.phone}, {shortDate(t.created_at)}
                </p>
              </div>
              <Badge tone={t.status === "open" ? "warn" : t.status === "answered" ? "good" : "plain"}>{t.status === "open" ? "Waiting" : t.status}</Badge>
            </div>
            <p className="mt-3 whitespace-pre-line">{t.message}</p>
            {t.reply && <p className="mt-3 whitespace-pre-line rounded-xl bg-cobalt-soft p-3 text-[0.95rem]">Reply sent {shortDate(t.replied_at)}: {t.reply}</p>}
            {t.status !== "closed" && (
              <div className="mt-3 grid gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select className="field !min-h-9 w-full min-w-0 !py-1 text-sm sm:w-auto" value="" onChange={(e) => fillReply(t, e.target.value)} aria-label="Use a ready reply">
                    <option value="">Use a ready reply…</option>
                    {replies.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                  <button type="button" className={small} onClick={() => setAsk(ask === t.id ? null : t.id)}>
                    {ask === t.id ? "Hide questions" : "Ask for details"}
                  </button>
                </div>
                {ask === t.id && <QuestionPicker groups={["help"]} onInsert={(x) => { setReply((r) => ({ ...r, [t.id]: (r[t.id] ?? "").trim() ? `${(r[t.id] ?? "").trimEnd()}\n\n${x}` : x })); setAsk(null); }} onClose={() => setAsk(null)} />}
                <textarea className="field min-h-40" placeholder={t.reply ? "Replace the reply" : "Write a reply"} value={reply[t.id] ?? ""} onChange={(e) => setReply((r) => ({ ...r, [t.id]: e.target.value }))} aria-label="Reply" />
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-go !min-h-10 !px-4 !py-1.5" disabled={busy === t.id || (reply[t.id] ?? "").trim().length < 2} onClick={() => answer(t.id)}>
                    {busy === t.id ? "Sending…" : "Send reply"}
                  </button>
                  <button type="button" className={small} disabled={busy === t.id} onClick={() => answer(t.id, true)}>
                    {(reply[t.id] ?? "").trim() ? "Reply and close" : "Close"}
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
        {shown.length === 0 && <li className="plate-soft px-4 py-10 text-center text-ink2">Nothing here.</li>}
      </ul>
    </div>
  );
}

/* ---------- Staff ---------- */

const ROLES: [string, string][] = [
  ["super_admin", "Super admin: everything, including staff, keys and settings"],
  ["membership_desk", "Membership desk: verify, suspend and close memberships, reset member passwords"],
  ["finance", "Finance: fees, coupons, payments and refunds"],
  ["communications", "Communications: updates, gallery and policies"],
  ["support", "Support: enquiries and help requests"],
  ["chapter_manager", "Chapter manager (for the chapters module)"],
  ["event_manager", "Event manager (for the events module)"],
  ["regional_coordinator", "Regional coordinator (read access)"],
  ["moderator", "Moderator (for the community module)"],
];

const STAFF_SORT: SortCol<any>[] = [
  { key: "added", label: "Added", type: "date", first: "asc", get: (s) => s.created_at },
  { key: "name", label: "Name", get: (s) => s.profile?.full_name ?? s.profile?.email },
  { key: "role", label: "Role", get: (s) => s.role?.replace("_", " ") },
  { key: "access", label: "Access", type: "number", only: "desc", get: (s) => (s.is_active ? 1 : 0), desc: "Access on first" },
];

export function Staff({ session }: { session: Session }) {
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const sorter = useSort("staff", STAFF_SORT, "added:asc");
  const load = useCallback(async () => {
    const { data: staff } = await sb().from("staff_members").select("*").order("created_at");
    const ids = (staff ?? []).map((s: any) => s.user_id);
    const { data: profiles } = ids.length ? await sb().from("profiles").select("id,full_name,email").in("id", ids) : { data: [] };
    const by = Object.fromEntries((profiles ?? []).map((p: any) => [p.id, p]));
    setRows((staff ?? []).map((s: any) => ({ ...s, profile: by[s.user_id] })));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function patch(id: string, p: Record<string, unknown>) {
    const { error } = await sb().from("staff_members").update(p).eq("user_id", id);
    if (error) setMsg({ tone: "bad", text: error.message });
    load();
  }
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    const r = await portal("staff_create", { email: f.get("email"), full_name: f.get("full_name"), role: f.get("role"), password: f.get("password") });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "bad", text: r.error ?? "Could not add the staff member." });
    form.reset();
    setMsg({ tone: "good", text: "Staff account created. Give them the email and first password, and ask them to change it in Admin, under My login." });
    load();
  }

  return (
    <div className="grid gap-6">
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      {rows.length > 1 && <SortBox s={sorter} />}
      <ul className="grid gap-2">
        {sorter.apply(rows).map((s) => {
          const me = s.user_id === session.user.id;
          return (
            <li key={s.user_id} className={`plate-soft flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${s.is_active ? "" : "opacity-60"}`}>
              <span>
                <span className="font-semibold">{s.profile?.full_name ?? s.profile?.email}</span>
                {me && <span className="ml-2 text-sm text-ink2">(you)</span>}
                <span className="block text-sm text-ink2">{s.profile?.email}</span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <select className="field !min-h-9 w-auto !py-1 text-sm" value={s.role} disabled={me} onChange={(e) => patch(s.user_id, { role: e.target.value })} aria-label="Role">
                  {ROLES.map(([r]) => (
                    <option key={r} value={r}>
                      {r.replace("_", " ")}
                    </option>
                  ))}
                </select>
                {!me && (
                  <button type="button" className={small} onClick={() => patch(s.user_id, { is_active: !s.is_active })}>
                    {s.is_active ? "Switch off access" : "Switch on access"}
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <form onSubmit={create} className="plate grid gap-4 p-5 sm:grid-cols-2 sm:p-6" autoComplete="off">
        <h3 className="text-xl font-semibold sm:col-span-2">Add a staff member</h3>
        <label className={lbl}>
          Full name
          <input name="full_name" className="field !min-h-10" maxLength={80} required />
        </label>
        <label className={lbl}>
          Email (must not already have an account)
          <input name="email" type="email" className="field !min-h-10" autoComplete="off" required />
        </label>
        <label className={lbl}>
          Role
          <select name="role" className="field !min-h-10" defaultValue="membership_desk">
            {ROLES.map(([r, d]) => (
              <option key={r} value={r}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          First password (they change it after signing in)
          <PasswordInput name="password" className="field !min-h-10" autoComplete="new-password" minLength={8} required />
        </label>
        <div className="sm:col-span-2">
          <button className="btn btn-go !min-h-10 !py-2" disabled={busy}>
            Create staff account
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------- Activity log ---------- */

export function Activity() {
  const [rows, setRows] = useState<any[]>([]);
  const [who, setWho] = useState<Record<string, string>>({});
  const cols = useMemo<SortCol<any>[]>(
    () => [
      { key: "when", label: "When", type: "date", get: (r) => r.created_at, asc: "Oldest first", desc: "Newest first" },
      { key: "who", label: "Who", get: (r) => (r.actor ? (who[r.actor] ?? "staff") : "system or member") },
      { key: "what", label: "What", get: (r) => r.action },
      { key: "where", label: "Where", get: (r) => r.entity },
      { key: "record", label: "Record", get: (r) => r.entity_id },
    ],
    [who],
  );
  const sorter = useSort("activity", cols, "when:desc");
  useEffect(() => {
    (async () => {
      const { data } = await sb().from("audit_log").select("id,actor,action,entity,entity_id,created_at").order("id", { ascending: false }).limit(300);
      setRows(data ?? []);
      const ids = [...new Set((data ?? []).map((r: any) => r.actor).filter(Boolean))];
      if (ids.length) {
        const { data: p } = await sb().from("profiles").select("id,email").in("id", ids);
        setWho(Object.fromEntries((p ?? []).map((x: any) => [x.id, x.email])));
      }
    })();
  }, []);
  return (
    <div>
      <p className="max-w-2xl text-ink2">The latest 300 changes to memberships, fees, coupons, refunds, policies, updates, gallery and settings. Entries cannot be edited.</p>
      <SortBox s={sorter} className="mt-4" />
      <div className="plate mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line text-ink2">
            <tr>
              {[["when", "When"], ["who", "Who"], ["what", "What"], ["where", "Where"], ["record", "Record"]].map(([k, h]) => (
                <SortTh key={k} s={sorter} k={k}>
                  {h}
                </SortTh>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorter.apply(rows).map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="whitespace-nowrap px-4 py-2.5">{new Date(r.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</td>
                <td className="px-4 py-2.5">{r.actor ? (who[r.actor] ?? "staff") : "system or member"}</td>
                <td className="px-4 py-2.5 font-medium">{r.action}</td>
                <td className="px-4 py-2.5">{r.entity.replace("_", " ")}</td>
                <td className="readout px-4 py-2.5 text-xs text-ink2">{r.entity_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
