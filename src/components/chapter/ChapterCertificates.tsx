"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { uploadPhoto } from "@/components/member/Details";
import { ChapterCertificate, CoordinatorCertificate } from "@/components/member/MemberDocs";
import { browserClient } from "@/lib/browser";
import { shortDate } from "@/lib/money";

/* The two certificates of a chapter: one for the college or school, one for the person who runs the chapter.
   GRAAS issues both together, after it has approved the chapter. */

const note = { warn: "bg-[#fff4e5] text-[#8a4b00]", bad: "bg-[#fff1ef] text-[#8f1a11]" };
const Note = ({ tone, children }: { tone: "warn" | "bad"; children: React.ReactNode }) => (
  <p role={tone === "bad" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-[0.95rem] font-medium ${note[tone]}`}>{children}</p>
);

export default function ChapterCertificates({ c, reload }: { c: any; reload: (m?: string) => void }) {
  const own = c.coordinator?.cert ?? null;
  const asked = !!c.certificate_requested_at && (!c.certificate_issued_at || c.certificate_requested_at > c.certificate_issued_at);
  const [doc, setDoc] = useState<"chapter" | "own">(!c.certificate_issued_at && own ? "own" : "chapter");
  const items = [
    { id: "chapter" as const, title: "Chapter certificate", text: c.certificate_issued_at ? `For the ${c.kind === "school" ? "school" : "college"}, issued ${shortDate(c.certificate_issued_at)}` : "Not issued yet", ready: !!c.certificate_issued_at },
    { id: "own" as const, title: "Coordinator certificate", text: own ? `For you, issued ${shortDate(own.issued_at)}` : "Not issued yet", ready: !!own },
  ];
  const cur = items.find((x) => x.id === doc)!;
  if (c.status !== "approved") return <Note tone="bad">The certificates are not available while the chapter is suspended.</Note>;
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 print:hidden sm:grid-cols-2 lg:max-w-2xl">
        {items.map((x) => (
          <button key={x.id} type="button" onClick={() => setDoc(x.id)} aria-pressed={doc === x.id} className={`card card-lift flex items-start gap-3 p-4 text-left ${doc === x.id ? "ring-2 ring-ink" : ""}`}>
            <span className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${x.ready ? "bg-go text-white" : "border-2 border-slate3 text-transparent"}`} aria-hidden="true">
              ✓
            </span>
            <span>
              <b className="block font-semibold">{x.title}</b>
              <span className="text-sm text-ink2">{x.text}</span>
            </span>
          </button>
        ))}
      </div>
      {cur.ready ? (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <h2 className="h-card !text-2xl">{cur.title}</h2>
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>
              Print or save as PDF
            </button>
          </div>
          {doc === "own" && !c.coordinator?.photo_at && <AddPhoto user={c.head_user} reload={reload} />}
          {doc === "chapter" ? <ChapterCertificate c={c} /> : <CoordinatorCertificate c={c} cert={own} />}
        </div>
      ) : (
        <Ask key={doc} c={c} title={cur.title} asked={asked} reason={doc === "chapter" ? c.certificate_note : c.coordinator?.note} reload={reload} />
      )}
    </div>
  );
}

/** One request covers both certificates. */
function Ask({ c, title, asked, reason, reload }: { c: any; title: string; asked: boolean; reason?: string | null; reload: (m?: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const one = !!c.certificate_issued_at || !!c.coordinator?.cert; // the other one is already issued
  return (
    <div className="card grid gap-4 p-6 sm:p-8">
      <h2 className="h-card !text-2xl">{asked ? "GRAAS has your request" : title}</h2>
      {reason && <Note tone="warn">GRAAS: {reason}</Note>}
      <p className="max-w-2xl text-ink2">
        {asked
          ? "You get an email as soon as GRAAS issues it. It then opens here, ready to print."
          : one
            ? "GRAAS issues this certificate after checking the details once more. First check that the names and your designation are right under Details and letter."
            : `Your chapter is approved. GRAAS checks its details once more and then issues two certificates: one for the ${c.kind === "school" ? "school" : "college"} and one for you as its coordinator. First check that the names and your designation are right under Details and letter.`}
      </p>
      {err && <Note tone="bad">{err}</Note>}
      {!asked && (
        <button
          type="button"
          className="btn btn-primary justify-self-start"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const { data } = await browserClient().rpc("chapter_request_certificate");
            setBusy(false);
            if (data?.ok) reload("GRAAS has your request.");
            else setErr(data?.error ?? "That did not work. Please try again.");
          }}
        >
          {busy ? "Sending…" : one ? "Ask for the certificate" : "Ask for the certificates"}
        </button>
      )}
    </div>
  );
}

/** The certificate is complete without a photo; with one it looks like every other personal certificate. */
function AddPhoto({ user, reload }: { user: string; reload: (m?: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!window.confirm("Use this photo on your certificate? After it is saved, only GRAAS can change it.")) return;
    setBusy(true);
    setErr("");
    const problem = await uploadPhoto(user, file);
    setBusy(false);
    if (problem) return setErr(problem);
    reload("Photo saved. It is on your certificate now.");
  }
  return (
    <div className="card flex flex-wrap items-center justify-between gap-4 p-5 print:hidden">
      <p className="max-w-xl">
        <span className="block font-semibold">Add your photo to the certificate</span>
        <span className="text-sm text-ink2">A clear, recent photo of your face. JPG, PNG or WebP. Once saved, only GRAAS can change it.</span>
        {err && <span role="alert" className="mt-1 block text-sm font-medium text-[#8f1a11]">{err}</span>}
      </p>
      <label className={`btn btn-ghost !min-h-11 cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
        {busy ? "Saving…" : "Choose a photo"}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} disabled={busy} />
      </label>
    </div>
  );
}
