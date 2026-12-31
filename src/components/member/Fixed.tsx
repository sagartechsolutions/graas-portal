"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { createContext, useCallback, useContext, useEffect, useId, useState } from "react";
import Icon from "@/components/ui/Icon";
import { browserClient } from "@/lib/browser";
import { normPhone } from "@/lib/format";
import { shortDate } from "@/lib/money";

/**
 * Details that GRAAS has approved are fixed: they are shown, not typed. The owner sends what should change, with the
 * reason, and GRAAS approves it. Used in the member account, the chapter console and the expert studio.
 */
export type Change = { id: string; ref: string; kind: string; target: string; label: string; before: Record<string, any>; after: Record<string, any>; reason: string | null; proof: string | null; status: "pending" | "approved" | "declined"; note: string | null; created_at: string; decided_at: string | null; about: string | null };
export type Ask = { id: string; kind: string; label: string; note: string; created_at: string };
export type Changes = { level: number; photo_open: boolean; requests: Change[]; asks: Ask[] };
type Ctx = { c: Changes | null; reload: () => Promise<void> };

const OPEN: Changes = { level: 0, photo_open: true, requests: [], asks: [] };
const Shared = createContext<Ctx>({ c: OPEN, reload: async () => {} });
export const useFixed = () => useContext(Shared);

/** Loads once for the whole screen. If it cannot be loaded the form is shown as usual; the database still refuses. */
export function ChangesProvider({ on = true, children }: { on?: boolean; children: React.ReactNode }) {
  const [c, setC] = useState<Changes | null>(null);
  const reload = useCallback(async () => {
    const { data } = await browserClient().rpc("my_changes");
    setC(data?.ok ? (data as Changes) : OPEN);
  }, []);
  useEffect(() => {
    if (!on) return;
    let live = true;
    browserClient()
      .rpc("my_changes")
      .then(({ data }: any) => live && setC(data?.ok ? data : OPEN));
    return () => {
      live = false;
    };
  }, [on]);
  return <Shared.Provider value={{ c, reload }}>{children}</Shared.Provider>;
}

const NAMES: Record<string, string> = {
  email: "Sign-in email", full_name: "Full name", dob: "Date of birth", gender: "Gender", organisation: "College, school or company", designation: "Designation", course: "Course", course_other: "Course name", branch: "Branch", branch_other: "Branch name", study_year: "Year",
  guardian_name: "Parent or guardian", guardian_phone: "Parent's mobile", institution: "Institution", principal_name: "Principal", head_designation: "Coordinator's designation", head_department: "Department", address: "Address", city: "City", state: "State", pincode: "PIN code", logo: "Logo",
  headline: "Headline", bio: "About", expertise: "Expertise", linkedin: "LinkedIn", website: "Website", kind: "Type", title: "Title", summary: "Summary", description: "Description", speaker_name: "Speaker", speaker_title: "Speaker's title", speaker_bio: "About the speaker",
  starts_at: "Starts", ends_at: "Ends", mode: "Online or offline", audience: "Who can register", chapter_only: "Chapter members only", certificate: "Gives a certificate", topics: "Topics",
};
const ORDER = Object.keys(NAMES);
export const fieldName = (k: string) => NAMES[k] ?? k.replace(/_/g, " ");
export function fieldValue(k: string, v: any): string {
  if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return "Empty";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.map((x) => (k === "audience" ? x[0].toUpperCase() + x.slice(1) : x)).join(", ");
  if (k === "logo") return "A picture";
  if (k === "dob") return shortDate(v);
  if (k === "starts_at" || k === "ends_at") return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(v));
  return String(v).replace(/_/g, k === "kind" || k === "mode" ? " " : "_");
}

/** Old and new, one line for each detail. */
export function Diff({ before, after }: { before: Record<string, any>; after: Record<string, any> }) {
  return (
    <dl className="@container grid gap-2">
      {Object.keys(after)
        .filter((k) => !["path", "remove"].includes(k))
        .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
        .map((k) => (
          <div key={k} className="rounded-xl border border-line bg-white px-4 py-3">
            <dt className="text-sm text-ink2">{fieldName(k)}</dt>
            <dd className="mt-0.5 grid gap-x-3 break-words @sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] @sm:items-start">
              <span className="whitespace-pre-line text-ink2 line-through decoration-slate5">{fieldValue(k, before[k])}</span>
              <Icon name="arrow" size={18} className="mt-1 hidden text-slate5 @sm:block" />
              <span className="whitespace-pre-line font-semibold">{fieldValue(k, after[k])}</span>
            </dd>
          </div>
        ))}
    </dl>
  );
}

/** What GRAAS asked for, at the top of the part it is about. */
export function AskedNote({ kind }: { kind: string }) {
  const { c } = useFixed();
  const a = c?.asks.find((x) => x.kind === kind);
  if (!a) return null;
  return (
    <div className="rounded-2xl border border-[#f3d7a6] bg-[#fffaf0] px-5 py-4">
      <p className="font-semibold">GRAAS has asked you for this ({shortDate(a.created_at)})</p>
      <p className="mt-1 whitespace-pre-line text-ink2">{a.note}</p>
    </div>
  );
}

/** The request that is waiting, with a way to take it back; or the last answer when it was a no. */
export function ChangeState({ kind, target, only }: { kind: string; target?: string; only?: (r: Change) => boolean }) {
  const { c, reload } = useFixed();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const mine = (c?.requests ?? []).filter((r) => r.kind === kind && (!target || r.target === target) && (!only || only(r)));
  const r = mine[0];
  if (!r) return null;
  async function cancel() {
    setBusy(true);
    const { data } = await browserClient().rpc("change_request_cancel", { p_id: r.id });
    if (!data?.ok) {
      setBusy(false);
      return setErr(data?.error ?? "Could not cancel. Please try again.");
    }
    const bucket = kind === "photo" ? "member-photos" : "chapter-docs";
    if (data.path) await browserClient().storage.from(bucket).remove([data.path]);
    if (data.proof) await browserClient().storage.from("member-docs").remove([data.proof]);
    await reload();
    setBusy(false);
  }
  if (r.status === "pending")
    return (
      <div className="grid gap-3 rounded-2xl bg-[#fff4e5] p-4 sm:p-5">
        <p>
          <b className="font-semibold">{r.after.remove || r.after.logo === null ? "Your request to remove it" : r.after.logo ? "Your new logo" : kind === "photo" ? "Your new photo" : kind === "letter" ? "Your new letter" : kind === "email" ? "Your new sign-in email" : "Your change"} is with GRAAS.</b>{" "}
          <span className="text-ink2">
            Sent {shortDate(r.created_at)}, <span className="readout">{r.ref}</span>.{" "}
            {kind === "email" ? "Until it is approved, sign in with your present email. When it is approved, we send the details to the new one." : "Until it is approved, everything stays as it is."}
          </span>
        </p>
        {!("logo" in r.after) && <Diff before={r.before} after={r.after} />}
        <button type="button" className="btn btn-ghost !min-h-10 justify-self-start" disabled={busy} onClick={cancel}>
          {busy ? "Cancelling…" : "Cancel this request"}
        </button>
        {err && <p role="alert" className="font-medium text-[#8f1a11]">{err}</p>}
      </div>
    );
  if (r.status === "declined")
    return (
      <p className="rounded-2xl bg-[#fff1ef] px-4 py-3 text-[0.95rem] text-[#8f1a11]">
        <b className="font-semibold">Your request of {shortDate(r.created_at)} was not approved.</b> {r.note}
      </p>
    );
  return null;
}

const lbl = "grid content-start gap-1.5 text-[0.95rem] font-medium";
/** The form behind "Ask GRAAS to change": the fields as they are now, the reason, and a proof if there is one. */
export function AskForm({ kind, userId, children, proof = true, hint = "For example: the spelling differs from my marksheet", onClose }: { kind: "details" | "chapter"; userId: string; children: React.ReactNode; proof?: boolean; hint?: string; onClose: () => void }) {
  const { reload } = useFixed();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field?: string; text: string } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries([...new FormData(e.currentTarget).entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
    const reason = f._reason ?? "";
    delete f._reason;
    if (f.guardian_phone) f.guardian_phone = normPhone(f.guardian_phone);
    if (reason.trim().length < 5) return setErr({ field: "reason", text: "Tell GRAAS why, in a few words." });
    setBusy(true);
    setErr(null);
    const sb = browserClient();
    let path: string | null = null;
    if (file) {
      const ext = ({ "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[file.type];
      if (!ext || file.size > 5 * 1024 * 1024) {
        setBusy(false);
        return setErr({ text: "Add the proof as a PDF or a picture (JPG, PNG or WebP), up to 5 MB." });
      }
      path = `${userId}/proof-${Date.now()}.${ext}`;
      const up = await sb.storage.from("member-docs").upload(path, file, { contentType: file.type });
      if (up.error) {
        setBusy(false);
        return setErr({ text: "The proof could not be uploaded. Please try again, or send the request without it." });
      }
    }
    const { data, error } = await sb.rpc("change_request_save", { p_kind: kind, p_after: f, p_reason: reason, p_proof: path });
    setBusy(false);
    if (error || !data?.ok) {
      if (path) await sb.storage.from("member-docs").remove([path]);
      return setErr({ field: data?.field, text: data?.error ?? "Could not send this. Check your internet and try again." });
    }
    await reload();
    onClose();
  }
  return (
    <form onSubmit={send} className="grid gap-4 rounded-2xl bg-mist p-4 sm:p-5" noValidate>
      <p className="text-ink2">Correct only what is wrong. GRAAS checks it, and your records change after it is approved.</p>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
      <label className={lbl}>
        Why should it change?
        <textarea name="_reason" className="field !min-h-20" maxLength={600} placeholder={hint} aria-invalid={err?.field === "reason" || undefined} />
      </label>
      {proof && (
        <label className={lbl}>
          <span>
            Proof <span className="font-normal text-ink2">(optional, makes it faster)</span>
          </span>
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="field !py-2.5 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-1.5 file:font-semibold file:text-white" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <span className="text-sm font-normal text-ink2">A college or company ID, or a marksheet. Please do not send Aadhaar or PAN. GRAAS deletes the proof after the decision.</span>
        </label>
      )}
      {err && <p role="alert" className="rounded-xl bg-[#fff1ef] px-4 py-3 font-medium text-[#8f1a11]">{err.text}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Sending…" : "Send to GRAAS"}
        </button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onClose}>
          Close
        </button>
      </div>
    </form>
  );
}

/** The fixed details as a list, the state of a request, and the button to ask for a change. */
export function FixedDetails({ kind, userId, rows, children, hint, proof, title = "Approved details" }: { kind: "details" | "chapter"; userId: string; rows: [string, string | null | undefined][]; children: React.ReactNode; hint?: string; proof?: boolean; title?: string }) {
  const { c } = useFixed();
  const [open, setOpen] = useState(false);
  const id = useId();
  const pending = c?.requests.some((r) => r.kind === kind && r.status === "pending");
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="h-card flex items-center gap-2.5 !text-2xl">
            <Icon name="lock" size={20} /> {title}
          </h2>
          <p className="mt-1 text-ink2">These are fixed, because certificates and ID cards are made from them.</p>
        </div>
        {!pending && !open && (
          <button type="button" className="btn btn-ghost !min-h-11" aria-expanded={open} aria-controls={id} onClick={() => setOpen(true)}>
            Ask GRAAS to change
          </button>
        )}
      </div>
      <AskedNote kind={kind} />
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="border-b border-line pb-2.5">
              <dt className="text-sm text-ink2">{k}</dt>
              <dd className="break-words font-semibold">{v}</dd>
            </div>
          ))}
      </dl>
      <ChangeState kind={kind} />
      {open && !pending && (
        <div id={id}>
          <AskForm kind={kind} userId={userId} hint={hint} proof={proof} onClose={() => setOpen(false)}>
            {children}
          </AskForm>
        </div>
      )}
    </div>
  );
}

/** At the top of the account or console: GRAAS has asked for something, with the way to the right place. */
export function AsksBanner({ kinds, go }: { kinds: string[]; go: (kind: string) => void }) {
  const { c } = useFixed();
  const list = (c?.asks ?? []).filter((x) => kinds.includes(x.kind));
  if (!list.length) return null;
  return (
    <div className="mb-5 grid gap-3 print:hidden">
      {list.map((x) => (
        <div key={x.id} className="card flex flex-wrap items-center justify-between gap-4 border-[#f3d7a6] bg-[#fffaf0] p-5">
          <p className="min-w-0 flex-1 basis-72">
            <b className="block font-semibold">GRAAS has asked for your {x.label}</b>
            <span className="line-clamp-2 text-ink2">{x.note}</span>
          </p>
          <button type="button" className="btn btn-primary !min-h-11" onClick={() => go(x.kind)}>
            Send it
          </button>
        </div>
      ))}
    </div>
  );
}
