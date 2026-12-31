"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import Loader from "@/components/site/Loader";
import { SortBox, useSort, type SortCol } from "@/components/ui/Sort";
import { Diff, type Change } from "@/components/member/Fixed";
import { photoPath, useLogo, usePhoto } from "@/components/member/Details";
import { portal } from "@/lib/browser";
import { phoneText } from "@/lib/format";
import { shortDate } from "@/lib/money";
import { Badge, Msg, lbl, sb, small, type Tone } from "./shared";

/**
 * Change requests (16 Dec 2026, Sagar: "once approved should not have option to replace it until GRAAS admin ask").
 * After approval a person cannot change a name, photo, letter, chapter detail, expert profile or published event. They
 * send the change here; staff see the old and the new side by side and approve it or not. Staff can also ask for one.
 */
type Row = Change & { who: any; chapter: any; event: any; decided_by: string | null };
type Ask = { id: string; kind: string; target: string; user_id: string; label: string; note: string; created_at: string; who: string; chapter: string | null };
const KIND: Record<string, string> = { details: "Profile details", photo: "Photo", letter: "Principal's letter", chapter: "Chapter details", expert: "Expert profile", event: "Published event", email: "Sign-in email" };
const STATUS: Record<string, [string, Tone]> = { pending: ["Waiting", "warn"], approved: ["Approved", "good"], declined: ["Not approved", "bad"] };

async function openFile(bucket: string, path: string) {
  const { data } = await sb().storage.from(bucket).createSignedUrl(path, 600);
  if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  return !!data?.signedUrl;
}

/** The photo now and the photo sent, at the same size. */
function PhotoPair({ r, onBlob }: { r: Row; onBlob: (b: Blob | null) => void }) {
  const now = usePhoto(r.who?.id, r.who?.photo_updated_at);
  const [next, setNext] = useState<string | null>(null);
  const path = r.after.path as string | undefined;
  useEffect(() => {
    if (!path) return;
    let url: string | null = null;
    let live = true;
    sb()
      .storage.from("member-photos")
      .download(path)
      .then(({ data }) => {
        if (!live || !data) return;
        url = URL.createObjectURL(data);
        onBlob(data);
        setNext(url);
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, onBlob]);
  const box = (label: string, url: string | null, empty: string) => (
    <figure className="grid gap-1.5">
      <figcaption className="text-sm text-ink2">{label}</figcaption>
      <div className="aspect-square w-full max-w-52 overflow-hidden rounded-2xl bg-mist ring-1 ring-line">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt={label} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center p-3 text-center text-sm text-ink2">{empty}</span>}
      </div>
    </figure>
  );
  return (
    <div className="grid max-w-md grid-cols-2 gap-4">
      {box("Now", now, "No photo")}
      {box("New", next, r.after.remove ? "Remove the photo" : r.status === "pending" ? "Loading" : "No longer kept")}
    </div>
  );
}

/** The logo on the certificate now and the one sent. */
function LogoPair({ r }: { r: Row }) {
  const now = useLogo(r.before.logo), next = useLogo(r.status === "declined" ? null : r.after.logo);
  return (
    <div className="grid max-w-md grid-cols-2 gap-4">
      {[["Now", now, r.before.logo ? (r.status === "approved" ? "No longer kept" : "Loading") : "No logo"], ["New", next, r.after.logo === null ? "Remove the logo" : r.status === "declined" ? "No longer kept" : "Loading"]].map(([t, url, empty]) => (
        <figure key={t} className="grid gap-1.5">
          <figcaption className="text-sm text-ink2">{t}</figcaption>
          <div className="flex h-32 items-center justify-center overflow-hidden rounded-2xl bg-white p-3 ring-1 ring-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {url ? <img src={url} alt={`${t}: logo`} className="max-h-full max-w-full object-contain" /> : <span className="text-center text-sm text-ink2">{empty}</span>}
          </div>
        </figure>
      ))}
    </div>
  );
}

export function RequestCard({ r, onDone, onOpen }: { r: Row; onDone: (text: string) => void; onOpen?: (id: string) => void }) {
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const waiting = r.status === "pending";
  async function decide(approve: boolean) {
    setMsg("");
    if (!approve && note.trim().length < 3) return setMsg("Write the reason first. The person sees it.");
    setBusy(true);
    if (approve && r.kind === "photo" && r.after.path) {
      // The picture that was looked at is the one that is put in place.
      const up = blob ? await sb().storage.from("member-photos").upload(photoPath(r.target), blob, { upsert: true, contentType: "image/jpeg", cacheControl: "60" }) : null;
      if (!up || up.error) {
        setBusy(false);
        return setMsg("The new photo could not be put in place. Refresh the page and try again.");
      }
    }
    // A new sign-in email also changes the login itself, which only the server can do.
    const { data, error } =
      approve && r.kind === "email"
        ? { data: (await portal("admin_email_change", { id: r.id, note: note.trim() })) as any, error: null }
        : await sb().rpc("staff_change_decide", { p_id: r.id, p_approve: approve, p_note: note.trim() || null });
    if (error || !data?.ok) {
      setBusy(false);
      return setMsg(data?.error ?? "That did not work. Please try again.");
    }
    for (const f of data.files ?? []) await sb().storage.from(f.bucket).remove([f.path]);
    setBusy(false);
    onDone(approve && r.kind === "email" ? `Approved. ${r.who?.full_name ?? "The person"} now signs in with ${r.after.email}. The details were emailed there, and the earlier email gets a notice.` : approve ? `Approved. ${r.who?.full_name ?? "The person"} has been told.` : `Not approved. ${r.who?.full_name ?? "The person"} sees your reason.`);
  }
  return (
    <article className="plate grid content-start gap-4 p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-semibold">
            {r.who?.full_name ?? "Unknown"}
            {r.chapter ? <span className="block text-[0.95rem] font-medium">{r.chapter.label}</span> : null}
          </p>
          <p className="text-sm text-ink2">
            {[r.who?.member_no, r.who?.login_id ?? r.who?.email, r.who?.phone ? phoneText(r.who.phone) : null].filter(Boolean).join(", ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{"logo" in r.after ? "Logo" : KIND[r.kind]}</Badge>
          {!waiting && <Badge tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</Badge>}
        </div>
      </header>
      {r.event && (
        <p className="text-[0.95rem]">
          <b className="font-semibold">{r.event.title}</b>, {shortDate(r.event.starts_at)}
          {r.event.registered > 0 && (r.after.starts_at || r.after.mode) ? <span className="mt-1 block font-medium text-[#8a4b00]">{r.event.registered} registered for the old plan. Tell them about the change after you approve it.</span> : null}
        </p>
      )}
      {r.kind === "photo" ? (
        <PhotoPair r={r} onBlob={setBlob} />
      ) : r.kind === "letter" ? (
        <div className="flex flex-wrap gap-2">
          {r.before.path && (
            <button type="button" className={small} onClick={() => openFile("chapter-docs", r.before.path)}>
              Open the approved letter
            </button>
          )}
          {r.status !== "declined" && (
            <button type="button" className={small} onClick={() => openFile("chapter-docs", r.after.path)}>
              Open the new letter
            </button>
          )}
        </div>
      ) : "logo" in r.after ? (
        <LogoPair r={r} />
      ) : (
        <Diff before={r.before} after={r.after} />
      )}
      {r.kind === "email" && waiting && <p className="text-[0.95rem] text-ink2">The person has typed the code sent to the new email, so it is their own mailbox. Approving changes their login; the password stays the same.</p>}
      {r.reason && (
        <p className="rounded-xl bg-mist px-4 py-3 text-[0.95rem]">
          <span className="text-ink2">Reason: </span>
          {r.reason}
        </p>
      )}
      {r.proof && (
        <button type="button" className={`${small} justify-self-start`} onClick={async () => !(await openFile("member-docs", r.proof!)) && setMsg("The proof could not be opened.")}>
          Open the proof
        </button>
      )}
      {waiting ? (
        <>
          <label className={lbl}>
            <span>
              Note to the person <span className="font-normal text-ink2">(needed only when you do not approve)</span>
            </span>
            <textarea className="field !min-h-16" maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {msg && <Msg tone="bad">{msg}</Msg>}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-go" disabled={busy || (r.kind === "photo" && !!r.after.path && !blob)} onClick={() => decide(true)}>
              {busy ? "Working…" : "Approve the change"}
            </button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => decide(false)}>
              Do not approve
            </button>
            {onOpen && r.who?.id && (
              <button type="button" className="link ml-auto text-sm" onClick={() => onOpen(r.who.id)}>
                Open the user record
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          {msg && <Msg tone="bad">{msg}</Msg>}
          <p className="text-sm text-ink2">
            {STATUS[r.status][0]} {r.decided_at ? shortDate(r.decided_at) : ""}
            {r.decided_by ? ` by ${r.decided_by}` : ""}
            {r.note ? `. ${r.note}` : ""}
          </p>
        </>
      )}
      <p className="text-xs text-ink2">
        <span className="readout">{r.ref}</span>, sent {new Date(r.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}
      </p>
    </article>
  );
}

function AskRow({ k, onDone }: { k: Ask; onDone: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <li className="plate flex flex-wrap items-start justify-between gap-3 p-4">
      <p className="min-w-0 flex-1 basis-72">
        <b className="font-semibold">{k.chapter ?? k.who}</b> <span className="text-ink2">was asked for: {k.label}</span>
        <span className="mt-0.5 block whitespace-pre-line text-[0.95rem]">{k.note}</span>
        <span className="text-xs text-ink2">Asked {shortDate(k.created_at)}, no answer yet</span>
      </p>
      <button
        type="button"
        className={small}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const { data } = await sb().rpc("staff_ask_cancel", { p_id: k.id });
          setBusy(false);
          onDone(data?.ok ? "Taken back." : (data?.error ?? "That did not work."));
        }}
      >
        Take back
      </button>
    </li>
  );
}

const REQUEST_SORT: SortCol<Row>[] = [
  { key: "sent", label: "Sent", type: "date", get: (r) => r.created_at, asc: "Waiting longest first", desc: "Newest first" },
  { key: "name", label: "Name", get: (r) => r.who?.full_name ?? r.who?.name },
  { key: "kind", label: "What changes", get: (r) => KIND[r.kind] ?? r.kind },
  { key: "status", label: "Decision", get: (r) => STATUS[r.status]?.[0] ?? r.status },
];
const ASK_SORT: SortCol<Ask>[] = [
  { key: "asked", label: "Asked", type: "date", get: (k) => k.created_at, asc: "Waiting longest first", desc: "Newest first" },
  { key: "name", label: "Name", get: (k) => k.chapter ?? k.who },
  { key: "what", label: "Asked for", get: (k) => k.label },
];
const TABS = [["pending", "Waiting for a decision"], ["asks", "Asked by GRAAS"], ["done", "Decided"]] as const;
export function Corrections({ onOpen, onCount }: { onOpen?: (id: string) => void; onCount?: () => void }) {
  const [d, setD] = useState<{ requests: Row[]; asks: Ask[] } | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("pending");
  const [msg, setMsg] = useState("");
  const sorter = useSort("corrections", REQUEST_SORT, "sent:desc");
  const askSorter = useSort("corrections-asked", ASK_SORT, "asked:desc");
  const load = useCallback(async () => {
    const { data } = await sb().rpc("staff_changes", { p_status: "all" });
    setD(data?.ok ? data : { requests: [], asks: [] });
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  if (!d) return <Loader size="card" label="Change requests" />;
  const done = (t: string) => {
    setMsg(t);
    load();
    onCount?.();
  };
  const of = { pending: d.requests.filter((r) => r.status === "pending"), done: d.requests.filter((r) => r.status !== "pending") };
  const rows = tab === "asks" ? [] : of[tab];
  return (
    <div>
      <p className="max-w-3xl text-ink2">
        After approval nobody can change their own name, photo, college, sign-in email, principal&apos;s letter, expert profile or published event. They send the change here. It goes on their records only when you approve it. To ask someone for a correction yourself, open their record in All users, or the chapter.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${tab === id ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink"}`}>
            {label} <span className="readout opacity-70">{id === "asks" ? d.asks.length : of[id].length}</span>
          </button>
        ))}
      </div>
      {msg && (
        <div className="mt-4">
          <Msg tone="good">{msg}</Msg>
        </div>
      )}
      {(tab === "asks" ? d.asks.length : rows.length) > 1 && (tab === "asks" ? <SortBox s={askSorter} className="mt-4" /> : <SortBox s={sorter} className="mt-4" />)}
      {tab === "asks" ? (
        <ul className="mt-5 grid gap-3">{askSorter.apply(d.asks).map((k) => <AskRow key={k.id} k={k} onDone={done} />)}</ul>
      ) : (
        <div className="mt-5 grid items-start gap-4 xl:grid-cols-2">{sorter.apply(rows).map((r) => <RequestCard key={r.id} r={r} onDone={done} onOpen={onOpen} />)}</div>
      )}
      {(tab === "asks" ? d.asks.length : rows.length) === 0 && <p className="mt-6 text-ink2">{tab === "pending" ? "Nothing is waiting." : "Nothing here yet."}</p>}
    </div>
  );
}

const IDEAS: Record<string, string> = {
  photo: "The photo is not clear. Please send a recent, front-facing photo of your face.",
  details: "Please check the spelling of your name against your marksheet and send the correct one.",
  letter: "The letter is not signed and stamped by the principal. Please send the signed letter.",
  chapter: "Please check the principal's name and the college address. If the logo is wrong or missing, please send the official one.",
  expert: "Please add your present company and designation.",
};
/** Ask a person for a corrected detail, a new photo or a new letter. Their answer comes back to Change requests. */
export function AskFor({ target, kinds, onDone }: { target: string; kinds: [string, string][]; onDone?: () => void }) {
  const [kind, setKind] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    const { data, error } = await sb().rpc("staff_ask_change", { p_kind: kind, p_target: target, p_note: note });
    setBusy(false);
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "That did not work." });
    setMsg({ tone: "good", text: "Asked. They see it when they sign in, and by email. The answer comes to Change requests." });
    setKind(null);
    onDone?.();
  }
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {kinds.map(([k, t]) => (
          <button key={k} type="button" className={small} aria-expanded={kind === k} onClick={() => { setMsg(null); setNote(IDEAS[k] ?? ""); setKind(kind === k ? null : k); }}>
            {t}
          </button>
        ))}
      </div>
      {kind && (
        <div className="grid gap-3 rounded-2xl bg-mist p-4">
          <label className={lbl}>
            What is needed (the person reads this)
            <textarea className="field !min-h-20" maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-go !min-h-10 !py-2" disabled={busy || note.trim().length < 5} onClick={send}>
              {busy ? "Sending…" : "Ask now"}
            </button>
            <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => setKind(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
    </div>
  );
}

/** In the user record: what this person has asked to change, what GRAAS has asked of them, and the buttons to ask. */
export function UserChanges({ userId, kinds, onChanged }: { userId: string; kinds: [string, string][]; onChanged: (text?: string) => void }) {
  const [d, setD] = useState<{ requests: Row[]; asks: Ask[] } | null>(null);
  const load = useCallback(async () => {
    const { data } = await sb().rpc("staff_changes", { p_status: "all", p_user: userId });
    setD(data?.ok ? data : { requests: [], asks: [] });
  }, [userId]);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  if (!d) return null;
  const open = d.requests.filter((r) => r.status === "pending");
  const past = d.requests.filter((r) => r.status !== "pending");
  return (
    <div className="grid gap-4">
      <AskFor target={userId} kinds={kinds} onDone={load} />
      {d.asks.length > 0 && <ul className="grid gap-3">{d.asks.map((k) => <AskRow key={k.id} k={k} onDone={load} />)}</ul>}
      {open.length > 0 && <div className="grid items-start gap-4 xl:grid-cols-2">{open.map((r) => <RequestCard key={r.id} r={r} onDone={(t) => { load(); onChanged(t); }} />)}</div>}
      {past.length > 0 && (
        <details className="rounded-2xl border border-line px-4 py-3">
          <summary className="cursor-pointer font-semibold">Earlier requests ({past.length})</summary>
          <div className="mt-3 grid items-start gap-4 xl:grid-cols-2">{past.map((r) => <RequestCard key={r.id} r={r} onDone={load} />)}</div>
        </details>
      )}
    </div>
  );
}
