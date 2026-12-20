"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { browserClient } from "@/lib/browser";

export type ChatMsg = { id: number; staff: boolean; body: string; at: string; read: boolean };
const at = (d: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(d));
/** Links in a message open in a new tab. Everything else is shown as plain text. */
function Text({ t }: { t: string }) {
  return <>{t.split(/(https?:\/\/[^\s<>"']+)/g).map((x, i) => (i % 2 ? <a key={i} href={x} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline">{x}</a> : x))}</>;
}

/** The conversation itself. `side` is who is looking at it. */
export function Thread({ list, side, onSend, empty, quick = [], tools }: { list: ChatMsg[]; side: "staff" | "applicant"; onSend: (t: string) => Promise<string | null>; empty: string; quick?: string[]; tools?: (add: (text: string) => void) => React.ReactNode }) {
  const [t, setT] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [list.length]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!t.trim()) return;
    setBusy(true);
    const x = await onSend(t.trim());
    setBusy(false);
    setErr(x ?? "");
    if (!x) setT("");
  }
  return (
    <div className="grid gap-3">
      <div ref={box} className="grid max-h-96 content-start gap-3 overflow-y-auto rounded-2xl bg-mist p-4" aria-live="polite">
        {list.length === 0 && <p className="text-ink2">{empty}</p>}
        {list.map((m) => {
          const mine = (side === "staff") === m.staff;
          return (
            <div key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${mine ? "justify-self-end bg-ink text-white" : "justify-self-start bg-white ring-1 ring-line"}`}>
              <p className="whitespace-pre-line break-words"><Text t={m.body} /></p>
              <p className={`mt-1 text-xs ${mine ? "text-white/70" : "text-ink2"}`}>{m.staff ? "GRAAS" : side === "staff" ? "Applicant" : "You"}, {at(m.at)}{mine && m.read ? ", seen" : ""}</p>
            </div>
          );
        })}
      </div>
      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quick.map((q) => <button key={q} type="button" className="rounded-full border border-line bg-white px-3 py-1.5 text-left text-sm hover:border-ink" onClick={() => setT((x) => (x ? `${x}\n${q}` : q))}>{q}</button>)}
        </div>
      )}
      {tools?.((x) => setT((y) => (y.trim() ? `${y.trimEnd()}\n\n${x}` : x)))}
      <form onSubmit={send} className="grid gap-2">
        <textarea className="field min-h-24" maxLength={2000} value={t} onChange={(e) => setT(e.target.value)} placeholder={side === "staff" ? "Ask the applicant a question" : "Write to GRAAS. You can paste links to your work or a recording."} aria-label="Message" />
        {err && <p role="alert" className="font-medium text-[#8f1a11]">{err}</p>}
        <button className="btn btn-primary !min-h-11 justify-self-start" disabled={busy || !t.trim()}>{busy ? "Sending…" : "Send"}</button>
      </form>
    </div>
  );
}

/** For the applicant: shown while GRAAS is checking, and whenever there is a conversation. */
export default function ExpertChat({ always = false }: { always?: boolean }) {
  const [list, setList] = useState<ChatMsg[] | null>(null);
  const load = useCallback(async () => {
    const { data } = await browserClient().rpc("expert_chat");
    if (data?.ok) setList(data.messages);
  }, []);
  useEffect(() => {
    load();
    const t = window.setInterval(() => document.visibilityState === "visible" && load(), 30000);
    return () => window.clearInterval(t);
  }, [load]);
  if (!list || (!always && list.length === 0)) return null;
  const wait = list.length > 0 && list[list.length - 1].staff;
  return (
    <section className="card grid gap-4 p-6 sm:p-8">
      <div>
        <h2 className="h-card !text-2xl">{wait ? "GRAAS is waiting for your answer" : "Messages with GRAAS"}</h2>
        <p className="text-ink2">Questions about your application come here. You also get an email when GRAAS writes.</p>
      </div>
      <Thread list={list} side="applicant" empty="No messages yet. Write here if you want to add something to your application." onSend={async (b) => { const { data, error } = await browserClient().rpc("expert_send", { p_body: b }); if (error || !data?.ok) return data?.error ?? "Could not send. Check your internet and try again."; setList(data.messages); return null; }} />
    </section>
  );
}
