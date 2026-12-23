"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useRef, useState } from "react";
import { Thread, chatTime, useRefresh } from "@/components/engage/ExpertChat";
import Loader from "@/components/site/Loader";
import { phoneText } from "@/lib/format";
import { shortDate } from "@/lib/money";
import { Composer } from "./FollowUps";
import { QuestionPicker } from "./Ready";
import { Badge, Msg, sb, small, type Tone } from "./shared";

const CHECKS: [string, string][] = [
  ["identity", "The name, email and mobile look genuine"],
  ["experience", "The experience matches LinkedIn, a website or a document"],
  ["topic", "The topics fit robotics, automation or a skill our members need"],
  ["sample", "I have seen a past session, recording or sample slides"],
  ["safe", "Suitable for students, including school students if they will attend"],
];
const DID: Record<string, string> = { expert_approve: "Approved", expert_reject: "Declined", expert_pause: "Paused", expert_resume: "Resumed" };

/** One expert application: everything GRAAS knows, a checklist, a conversation with the applicant, then the decision. */
export function ExpertReview({ id, onBack, onChanged }: { id: string; onBack: () => void; onChanged: () => void }) {
  const [d, setD] = useState<any>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [priv, setPriv] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const [reach, setReach] = useState(false);
  const [lost, setLost] = useState(false);
  const filled = useRef(false);
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc("staff_expert", { p_user: id });
    setLost(!!error);
    // A refresh that fails must never take away the conversation, or an answer that is being typed.
    setD((old: any) => (data?.ok ? data : old?.ok ? old : (data ?? { ok: false, error: "The application could not be loaded. Check your internet and try again." })));
    if (data?.ok && !filled.current) {
      filled.current = true;
      setChecks(data.review?.checks ?? {});
      setPriv(data.review?.note ?? "");
    }
  }, [id]);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  useRefresh(load);
  const back = <button type="button" className="link justify-self-start text-sm" onClick={onBack}>Back to all experts</button>;
  if (!d) return <Loader size="card" />;
  if (!d.ok) return <div className="grid gap-4">{back}<Msg tone="bad">{d.error ?? "Could not open the application."}</Msg><button type="button" className="btn btn-quiet justify-self-start !min-h-10 !py-2" onClick={load}>Try again</button></div>;
  const x = d.expert, p = d.person, c = d.career;
  const done = CHECKS.filter(([k]) => checks[k]).length;
  const last = d.messages[d.messages.length - 1];
  const first = String(x.full_name ?? "").trim() || "The applicant";
  const needsReply = !!last && !last.staff && !(d.review?.chat_done_at && new Date(d.review.chat_done_at) >= new Date(last.at));
  async function saveReview(next: Record<string, boolean>, text = priv) {
    setChecks(next);
    const { data } = await sb().rpc("staff_expert_review", { p_user: id, p_checks: next, p_note: text });
    if (!data?.ok) setMsg({ tone: "bad", text: data?.error ?? "Could not save the checks." });
  }
  async function noReply() {
    const { data, error } = await sb().rpc("staff_expert_chat_done", { p_user: id });
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "Could not save that. Try again." });
    load();
    onChanged();
  }
  async function decide(action: string) {
    setBusy(true);
    const { data } = await sb().rpc("staff_expert_action", { p_user: id, p_action: action, p_note: note.trim() || null });
    setBusy(false);
    if (!data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "Could not do that." });
    setMsg({ tone: "good", text: action === "approve" ? "Approved. The expert gets an email and can create sessions." : action === "reject" ? "Declined. The applicant gets an email with your reason." : "Saved." });
    setNote("");
    load();
    onChanged();
  }
  const fact = (k: string, v: React.ReactNode) => v ? <div key={k}><dt className="text-xs text-ink2">{k}</dt><dd className="break-words font-medium">{v}</dd></div> : null;
  const link = (u?: string | null) => u ? <a href={u} target="_blank" rel="noopener noreferrer" className="break-all underline">{u.replace(/^https?:\/\/(www\.)?/, "")}</a> : null;
  return (
    <div className="grid gap-5">
      {back}
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1fr_1.1fr]">
        <section className="plate grid gap-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-2xl font-semibold tracking-tight">{x.full_name}</h2><p className="text-ink2">{x.headline}</p></div>
            <Badge tone={x.status === "approved" ? "good" : x.status === "pending" ? "warn" : "plain"}>{x.status}</Badge>
          </div>
          <dl className="grid gap-x-6 gap-y-3 text-[0.95rem] sm:grid-cols-2">
            {fact("Organisation", [x.organisation, x.designation].filter(Boolean).join(", "))}
            {fact("Place", [p.city, p.state, p.country].filter(Boolean).join(", "))}
            {fact("Email", <>{p.email} <span className="text-sm text-ink2">{p.email_verified ? "(confirmed)" : "(not confirmed)"}</span></>)}
            {fact("Mobile", p.phone ? phoneText(p.phone) : null)}
            {fact("LinkedIn", link(x.linkedin) ?? "Not given")}
            {fact("Website", link(x.website))}
            {fact("GRAAS membership", d.membership ? `${d.membership.plan}, ${String(d.membership.status).replace("_", " ")}${d.membership.member_no ? `, ${d.membership.member_no}` : ""}` : "Not a member")}
            {fact("Applied on", shortDate(x.created_at))}
            {fact("Invited by", p.invited_by)}
            {fact("Documents uploaded", d.documents?.all ? `${d.documents.all}, ${d.documents.verified} verified by GRAAS` : "None")}
          </dl>
          {p.minor && <Msg tone="warn">This applicant is under 18. Speak with a parent or guardian before approving.</Msg>}
          <div><h3 className="text-sm font-semibold">About</h3><p className="mt-1 whitespace-pre-line">{x.bio}</p></div>
          {x.expertise?.length > 0 && <p className="flex flex-wrap gap-2">{x.expertise.map((t: string) => <Badge key={t}>{t}</Badge>)}</p>}
        </section>
        <section className="plate grid grid-cols-1 gap-4 p-5 sm:p-6 xl:sticky xl:top-24 xl:col-start-2 xl:row-span-6 xl:row-start-1">
          <div>
            <h3 className="text-lg font-semibold">Conversation</h3>
            <p className="text-sm text-ink2">They get your message by email and answer in their Expert studio. Their reply appears here, and the staff alert address gets an email.</p>
          </div>
          {needsReply ? (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-[#fff4e5] px-4 py-2.5 text-[0.95rem] text-[#8a4b00]">
              <p className="min-w-0 flex-1 basis-60"><b className="font-semibold">Reply needed.</b> {first} wrote on {chatTime(last.at)} and has no answer yet.</p>
              <button type="button" className={small} onClick={noReply}>No reply needed</button>
            </div>
          ) : last?.staff ? (
            <p className="rounded-xl bg-mist px-4 py-2.5 text-[0.95rem] text-ink2">Waiting for their answer since {chatTime(last.at)}. {last.read ? "They have seen your message." : "They have not opened your message yet."}</p>
          ) : null}
          <Thread
            list={d.messages}
            side="staff"
            lost={lost}
            draftKey={`graas-draft:staff:${id}`}
            sentNote="Sent. They see it in their Expert studio, and it goes to their email too."
            empty="No messages yet. Add questions from a question set below, or write your own."
            tools={(add) => (
              <div className="grid gap-2">
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={small} onClick={() => setAsk(!ask)}>{ask ? "Hide question sets" : "Add questions from a question set"}</button>
                  <button type="button" className={small} onClick={() => setReach(true)}>Email, WhatsApp or call</button>
                </div>
                {ask && <QuestionPicker groups={["expert"]} onInsert={(t) => { add(t); setAsk(false); }} onClose={() => setAsk(false)} />}
              </div>
            )}
            onSend={async (b) => {
              const { data, error } = await sb().rpc("staff_expert_message", { p_user: id, p_body: b });
              if (error || !data?.ok) return data?.error ?? "Could not send. Check your internet and try again.";
              setD((y: any) => ({ ...y, messages: data.messages }));
              setLost(false);
              onChanged();
              return null;
            }}
          />
        </section>
        {c && ((c.experience?.length ?? 0) > 0 || (c.skills?.length ?? 0) > 0) && (
          <section className="plate grid gap-3 p-5 sm:p-6">
            <h3 className="text-lg font-semibold">From the GRAAS career profile</h3>
            {c.skills?.length > 0 && <p className="text-ink2">Skills: {c.skills.join(", ")}</p>}
            <ul className="grid gap-2">{(c.experience ?? []).slice(0, 6).map((e: any, i: number) => <li key={i}><b className="font-semibold">{e.title}</b>{e.org ? `, ${e.org}` : ""} <span className="text-sm text-ink2">{[e.from, e.to].filter(Boolean).join(" to ")}</span></li>)}</ul>
          </section>
        )}
        {(d.sessions.length > 0 || d.history.length > 0) && (
          <section className="plate grid gap-3 p-5 sm:p-6">
            <h3 className="text-lg font-semibold">Record</h3>
            <ul className="grid gap-1.5 text-[0.95rem]">
              {d.sessions.map((s: any, i: number) => <li key={`s${i}`}>{s.title} <span className="text-ink2">({s.status}, {shortDate(s.starts_at)})</span></li>)}
              {d.history.filter((h: any) => DID[h.action]).map((h: any, i: number) => <li key={`h${i}`}>{DID[h.action]} on {shortDate(h.at)}{h.note ? <span className="text-ink2">: {h.note}</span> : ""}</li>)}
            </ul>
          </section>
        )}
        <section className="plate grid gap-3 p-5 sm:p-6">
          <h3 className="text-lg font-semibold">Checks before approval <span className="readout text-sm text-ink2">{done} of {CHECKS.length}</span></h3>
          {CHECKS.map(([k, t]) => (
            <label key={k} className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#067a2e]" checked={!!checks[k]} onChange={(e) => saveReview({ ...checks, [k]: e.target.checked })} />{t}</label>
          ))}
          <label className="grid gap-1 text-sm font-semibold">Private note (only staff see this)<textarea className="field min-h-20" maxLength={1000} value={priv} onChange={(e) => setPriv(e.target.value)} onBlur={() => saveReview(checks)} /></label>
        </section>
        <section className="plate grid gap-3 p-5 sm:p-6">
          <h3 className="text-lg font-semibold">Decision</h3>
          <label className="grid gap-1 text-sm font-semibold">Reason or note (needed to decline; the applicant sees it)<textarea className="field min-h-20" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          {x.status !== "approved" && done < CHECKS.length && <p className="text-sm text-ink2">{CHECKS.length - done} checks are still open. You can approve anyway.</p>}
          <div className="flex flex-wrap gap-2">
            {x.status !== "approved" && x.status !== "paused" && <button type="button" className="btn btn-go" disabled={busy} onClick={() => decide("approve")}>Approve</button>}
            {["pending", "approved", "paused"].includes(x.status) && <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => decide("reject")}>Decline</button>}
            {x.status === "approved" && <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => decide("pause")}>Pause</button>}
            {x.status === "paused" && <button type="button" className="btn btn-go" disabled={busy} onClick={() => decide("resume")}>Resume</button>}
          </div>
        </section>
      </div>
      {reach && <Composer target={{ kind: "expert", id, stage: x.status === "approved" ? "expert_idle" : d.messages.length && d.messages[d.messages.length - 1].staff ? "expert_waiting" : "expert_new", name: x.full_name }} onClose={() => setReach(false)} />}
    </div>
  );
}
