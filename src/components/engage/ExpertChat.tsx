"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { browserClient } from "@/lib/browser";

export type ChatMsg = { id: number; staff: boolean; body: string; at: string; read: boolean };
/** The database keeps up to this many characters in one message (0041 refuses a longer one instead of cutting it). */
const LIMIT = 2000;
export const chatTime = (d: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(d));

/** Links in a message open in a new tab. Everything else is shown as plain text. */
function Text({ t }: { t: string }) {
  return <>{t.split(/(https?:\/\/[^\s<>"']+)/g).map((x, i) => (i % 2 ? <a key={i} href={x} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline">{x}</a> : x))}</>;
}

/** The same text sent again straight after itself is shown once, with a note. Nothing is removed from the record. */
function tidy(list: ChatMsg[]) {
  const out: (ChatMsg & { times: number })[] = [];
  for (const m of list) {
    const p = out[out.length - 1];
    if (p && p.staff === m.staff && p.body.trim() === m.body.trim()) out[out.length - 1] = { ...m, times: p.times + 1 };
    else out.push({ ...m, times: 1 });
  }
  return out;
}

function Bubble({ m, mine, who }: { m: ChatMsg & { times: number }; mine: boolean; who: string }) {
  const [open, setOpen] = useState(false);
  const long = m.body.length > 520 || m.body.split("\n").length > 11;
  return (
    <div className={`min-w-0 max-w-[88%] rounded-2xl px-4 py-2.5 text-[0.97rem] leading-relaxed ${mine ? "justify-self-end bg-ink text-white" : "justify-self-start bg-white ring-1 ring-line"}`}>
      <p className={`whitespace-pre-line [overflow-wrap:anywhere] ${long && !open ? "line-clamp-[9]" : ""}`}><Text t={m.body} /></p>
      {long && (
        <button type="button" aria-expanded={open} className="mt-1 text-sm font-semibold underline underline-offset-4" onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Read the whole message"}
        </button>
      )}
      <p className={`mt-1 text-xs ${mine ? "text-white/70" : "text-ink2"}`}>
        {who}, {chatTime(m.at)}
        {m.times > 1 ? `, sent ${m.times === 2 ? "twice" : `${m.times} times`}` : ""}
        {mine && m.read ? ", seen" : ""}
      </p>
    </div>
  );
}

const readDraft = (k?: string) => {
  try {
    return (k && sessionStorage.getItem(k)) || "";
  } catch {
    return "";
  }
};

type ThreadProps = {
  list: ChatMsg[];
  side: "staff" | "applicant";
  onSend: (t: string) => Promise<string | null>;
  empty: string;
  /** Said under the box after a message has gone. */
  sentNote: string;
  /** Keeps an unsent message in this browser tab, so a refresh or a look at another page does not lose it. */
  draftKey?: string;
  /** The last refresh did not reach GRAAS. The conversation stays on the screen and the next refresh tries again. */
  lost?: boolean;
  quick?: string[];
  tools?: (add: (text: string) => void) => React.ReactNode;
};

/** The conversation itself. `side` is who is looking at it. */
export function Thread({ list, side, onSend, empty, sentNote, draftKey, lost = false, quick = [], tools }: ThreadProps) {
  const [t, setT] = useState(() => readDraft(draftKey));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const [below, setBelow] = useState(false);
  const lock = useRef(false);
  const near = useRef(true);
  const box = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => tidy(list), [list]);
  const n = [...t.trim()].length;
  const toEnd = () => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
    near.current = true;
    setBelow(false);
  };
  // A new message is brought into view, unless the person has scrolled up to read something older.
  useEffect(() => {
    if (near.current) box.current?.scrollTo({ top: box.current.scrollHeight });
    else Promise.resolve().then(() => setBelow(true));
  }, [list.length]);
  useEffect(() => {
    if (!draftKey) return;
    try {
      if (t) sessionStorage.setItem(draftKey, t);
      else sessionStorage.removeItem(draftKey);
    } catch {}
  }, [t, draftKey]);
  const write = (f: (x: string) => string) => {
    setT(f);
    setSent(false);
  };
  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    // The lock works at once; the greyed button only follows with the next drawing of the page.
    if (!n || n > LIMIT || lock.current) return;
    lock.current = true;
    setBusy(true);
    setErr("");
    let x: string | null;
    try {
      x = await onSend(t.trim());
    } catch {
      x = "Could not send. Check your internet and try again.";
    }
    lock.current = false;
    setBusy(false);
    if (x) return setErr(x);
    setT("");
    setSent(true);
    toEnd();
  }
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="relative">
        <div
          ref={box}
          onScroll={(e) => {
            const b = e.currentTarget;
            near.current = b.scrollHeight - b.scrollTop - b.clientHeight < 60;
            if (near.current) setBelow(false);
          }}
          className="grid max-h-[min(34rem,62vh)] grid-cols-1 content-start gap-3 overflow-y-auto overscroll-contain rounded-2xl bg-mist p-3 sm:p-4"
          aria-live="polite"
        >
          {rows.length === 0 && <p className="text-ink2">{empty}</p>}
          {rows.map((m) => (
            <Bubble key={m.id} m={m} mine={(side === "staff") === m.staff} who={m.staff ? "GRAAS" : side === "staff" ? "Applicant" : "You"} />
          ))}
        </div>
        {below && (
          <button type="button" onClick={toEnd} className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-white shadow-[var(--shadow-card)]">
            New message below
          </button>
        )}
      </div>
      {lost && <p role="status" className="rounded-xl bg-[#fff4e5] px-4 py-2.5 text-sm font-medium text-[#8a4b00]">The connection was lost for a moment. This page keeps trying, and what you have typed is safe.</p>}
      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quick.map((q) => (
            <button key={q} type="button" className="rounded-full border border-line bg-white px-3 py-1.5 text-left text-sm hover:border-ink" onClick={() => write((x) => (x.trim() ? `${x.trimEnd()}\n${q} ` : `${q} `))}>
              {q.replace(/:$/, "")}
            </button>
          ))}
        </div>
      )}
      {tools?.((x) => write((y) => (y.trim() ? `${y.trimEnd()}\n\n${x}` : x)))}
      <form onSubmit={send} className="grid gap-2">
        <textarea
          className="field max-h-80 min-h-28 [field-sizing:content]"
          value={t}
          readOnly={busy}
          onChange={(e) => write(() => e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send();
          }}
          placeholder={side === "staff" ? "Write to the applicant" : "Write to GRAAS. You can paste links to your work or a recording."}
          aria-label="Message"
          aria-invalid={n > LIMIT}
        />
        {n > LIMIT - 300 && (
          <p className={`text-sm font-medium ${n > LIMIT ? "text-[#8f1a11]" : "text-ink2"}`}>
            {n.toLocaleString("en-IN")} of {LIMIT.toLocaleString("en-IN")} characters{n > LIMIT ? ". Shorten the message, or send it in two parts." : ""}
          </p>
        )}
        {err && <p role="alert" className="font-medium text-[#8f1a11]">{err} Your message is still in the box.</p>}
        {sent && !t && <p role="status" className="rounded-xl bg-go-soft px-4 py-2.5 font-medium text-go-deep">{sentNote}</p>}
        <button className="btn btn-primary !min-h-11 justify-self-start" disabled={busy || !n || n > LIMIT}>{busy ? "Sending…" : "Send"}</button>
      </form>
    </div>
  );
}

/** Refreshes while the page is on screen: every 30 seconds, and at once when the person comes back to it. */
export function useRefresh(load: () => void, ms = 30000) {
  useEffect(() => {
    const go = () => document.visibilityState === "visible" && load();
    const t = window.setInterval(go, ms);
    document.addEventListener("visibilitychange", go);
    window.addEventListener("online", go);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", go);
      window.removeEventListener("online", go);
    };
  }, [load, ms]);
}

/** For the applicant or expert: always there while GRAAS is checking and after approval, otherwise only once there is a conversation. */
export default function ExpertChat({ always = false, approved = false }: { always?: boolean; approved?: boolean }) {
  const [list, setList] = useState<ChatMsg[] | null>(null);
  const [lost, setLost] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await browserClient().rpc("expert_chat");
    if (data?.ok) setList(data.messages);
    setLost(!!error);
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  useRefresh(load);
  if (!list) {
    if (!lost || !always) return null;
    return (
      <section className="card grid justify-items-start gap-3 p-6 sm:p-8">
        <h2 className="h-card !text-2xl">Messages with GRAAS</h2>
        <p className="text-ink2">Your messages could not be loaded. Check your internet and try again.</p>
        <button type="button" className="btn btn-ghost !min-h-11" onClick={load}>Try again</button>
      </section>
    );
  }
  if (!always && list.length === 0) return null;
  const last = list[list.length - 1];
  return (
    <section className="card grid grid-cols-1 gap-4 p-5 sm:p-8">
      <div>
        <h2 className="h-card !text-2xl">{last?.staff ? "GRAAS is waiting for your answer" : "Messages with GRAAS"}</h2>
        <p className="mt-1 text-ink2">
          {last && !last.staff
            ? "GRAAS has your message. You do not need to send it again: the answer comes here, and by email."
            : "The GRAAS team reads this and answers here. You also get an email when GRAAS writes."}
        </p>
      </div>
      <Thread
        list={list}
        side="applicant"
        lost={lost}
        draftKey="graas-draft:expert"
        sentNote="Sent. GRAAS has your message. The answer comes here, and by email."
        quick={last?.staff ? [] : approved ? ["Session I want to take:", "Date and time that suit me:", "My question:"] : ["Topic I can teach:", "Link to my work or a recording:", "My question:"]}
        empty={approved ? "No messages yet. Write here about your sessions." : "No messages yet. Write here if you want to add something to your application."}
        onSend={async (b) => {
          const { data, error } = await browserClient().rpc("expert_send", { p_body: b });
          if (error || !data?.ok) return data?.error ?? "Could not send. Check your internet and try again.";
          setList(data.messages);
          setLost(false);
          return null;
        }}
      />
    </section>
  );
}
