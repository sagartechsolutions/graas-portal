"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import Loader from "@/components/site/Loader";
import { shortDate } from "@/lib/money";
import MailFrame from "./MailFrame";
import { Msg, lbl, sb, small, type Tone } from "./shared";

const GROUPS: [string, string][] = [
  ["college", "College students"],
  ["professional", "Professionals"],
  ["school", "School students"],
  ["org", "Institutions and companies"],
  ["chapter", "Chapter coordinators"],
];

/** Nothing about an event is emailed by itself. Here staff choose when and how members hear about it. */
export default function EventPromo({ id }: { id: string }) {
  const [d, setD] = useState<any>(null);
  const [who, setWho] = useState("all");
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const load = useCallback(() => {
    sb()
      .rpc("staff_event_promo", { p_id: id })
      .then(({ data, error }) => setD(error ? { ok: false, error: "This could not be loaded." } : data));
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  if (!d) return <Loader size="card" />;
  if (!d.ok) return <Msg>{d.error}</Msg>;
  const counts: Record<string, number> = d.counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + Number(b), 0);
  const n = who === "all" ? total : Number(counts[who] ?? 0);

  async function weekly(on: boolean) {
    setBusy(true);
    const { data } = await sb().rpc("staff_event_weekly", { p_id: id, p_on: on });
    setBusy(false);
    setMsg(data?.ok ? { tone: "good", text: on ? "It will be shown in the weekly email until it starts." : "Taken out of the weekly email." } : { tone: "bad", text: data?.error ?? "This could not be saved." });
    load();
  }
  async function send() {
    setBusy(true);
    const { data } = await sb().rpc("staff_event_promote", { p_id: id, p_who: who, p_note: note || null });
    setBusy(false);
    setAsk(false);
    setMsg(data?.ok ? { tone: "good", text: `${data.messages} ${data.messages === 1 ? "invitation is" : "invitations are"} on the way. Follow them under Email and WhatsApp, Sent messages.` } : { tone: "bad", text: data?.error ?? "The invitations could not be sent." });
    load();
  }
  const digest = [...(note.trim() ? [{ type: "note", text: note.trim() }] : []), ...(d.vars.digest ?? [])];
  return (
    <div className="grid min-w-0 gap-5 rounded-2xl border border-line p-5">
      <div>
        <h3 className="text-xl font-semibold">Tell members</h3>
        <p className="mt-1 text-sm text-ink2">Members are not emailed about an event until you do it here. People who are registered, were invited before or cannot attend are left out.</p>
      </div>
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      {!d.email_on && <Msg tone="warn">Email sending is off. Switch it on under Email and WhatsApp first.</Msg>}
      <label className="flex items-start gap-2.5">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#067a2e]" checked={!!d.in_weekly} disabled={busy} onChange={(e) => weekly(e.target.checked)} />
        <span>
          <span className="font-semibold">Show it in the weekly email</span>
          <span className="block text-sm text-ink2">{d.next_weekly ? `The next one goes out on ${shortDate(d.next_weekly)}. No extra email for anyone.` : "No extra email for anyone. The weekly email is switched off at the moment."}</span>
        </span>
      </label>
      <div className="grid gap-4 border-t border-line pt-5">
        <p className="font-semibold">Send an invitation</p>
        {d.sent > 0 && (
          <p className="text-sm text-ink2">
            {d.sent} invited so far, last on {shortDate(d.sent_at)}. Sending again reaches only people who were not invited before.
          </p>
        )}
        <label className={lbl}>
          Who
          <select className="field" value={who} onChange={(e) => { setWho(e.target.value); setAsk(false); }}>
            <option value="all">Everyone who can attend ({total})</option>
            {GROUPS.filter(([k]) => counts[k]).map(([k, l]) => (
              <option key={k} value={k}>
                {l} ({counts[k]})
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          A line from you, if you want one
          <textarea className="field min-h-20" maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: bring your questions, the last half hour is open discussion." />
        </label>
        {ask ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#fff4e5] p-3 text-sm font-semibold text-[#8a4b00]">
            Send this to {n} {n === 1 ? "person" : "people"}? It cannot be recalled.
            <button type="button" className="btn btn-go !min-h-9 !py-1" disabled={busy} onClick={send}>
              {busy ? "Sending…" : "Yes, send"}
            </button>
            <button type="button" className={small} onClick={() => setAsk(false)}>
              Not yet
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-go justify-self-start !min-h-10 !py-2" disabled={busy || !n || !d.email_on} onClick={() => setAsk(true)}>
            {n ? `Send to ${n} ${n === 1 ? "person" : "people"}` : "Nobody new to invite"}
          </button>
        )}
        {n > 0 && d.room < n && <p className="text-sm text-ink2">Today&apos;s email limit has room for {d.room}. The rest go out the next day.</p>}
        {d.template && <MailFrame template={d.template} vars={{ ...d.vars, digest }} />}
      </div>
    </div>
  );
}
