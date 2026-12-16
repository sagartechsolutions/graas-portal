"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { removeLogo, removePhoto, saveLogo, sendPhoto, uploadPhoto, useLogo, usePhoto } from "@/components/member/Details";
import { AskedNote, ChangeState, useFixed } from "@/components/member/Fixed";
import { ChapterCertificate, CoordinatorCertificate } from "@/components/member/MemberDocs";
import Icon from "@/components/ui/Icon";
import { browserClient } from "@/lib/browser";
import { shortDate } from "@/lib/money";

/* The two certificates of a chapter: one for the college or school with its logo, one for the coordinator with their
   photo. GRAAS issues them; the coordinator then generates each one. Before that step the picture is asked for, with a
   clear warning, because generating fixes it: afterwards a new picture goes to GRAAS for approval. */

type Kind = "chapter" | "own";
type Props = { c: any; reload: (m?: string) => void };
const PICTURES = "image/jpeg,image/png,image/webp";
const tones = { info: "bg-mist text-ink", warn: "bg-[#fff4e5] text-[#8a4b00]", bad: "bg-[#fff1ef] text-[#8f1a11]" };
const Note = ({ tone, children }: { tone: keyof typeof tones; children: React.ReactNode }) => (
  <p role={tone === "bad" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-[0.95rem] font-medium ${tones[tone]}`}>{children}</p>
);
const place = (c: any) => (c.kind === "school" ? "school" : "college");

export default function ChapterCertificates({ c, reload }: Props) {
  const own = c.coordinator?.cert ?? null;
  const asked = !!c.certificate_requested_at && (!c.certificate_issued_at || c.certificate_requested_at > c.certificate_issued_at);
  const [doc, setDoc] = useState<Kind>(!c.certificate_issued_at && own ? "own" : "chapter");
  const state = (issued: string | null | undefined, opened: string | null | undefined) => (!issued ? "Not issued yet" : !opened ? "Issued, ready to generate" : `Generated ${shortDate(opened)}`);
  const items = [
    { id: "chapter" as const, title: "Chapter certificate", text: state(c.certificate_issued_at, c.certificate_opened_at), issued: !!c.certificate_issued_at, opened: !!c.certificate_opened_at },
    { id: "own" as const, title: "Coordinator certificate", text: state(own?.issued_at, own?.opened_at), issued: !!own, opened: !!own?.opened_at },
  ];
  const cur = items.find((x) => x.id === doc)!;
  if (c.status !== "approved") return <Note tone="bad">The certificates are not available while the chapter is suspended.</Note>;
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 print:hidden sm:grid-cols-2 lg:max-w-2xl">
        {items.map((x) => (
          <button key={x.id} type="button" onClick={() => setDoc(x.id)} aria-pressed={doc === x.id} className={`card card-lift flex items-start gap-3 p-4 text-left ${doc === x.id ? "ring-2 ring-ink" : ""}`}>
            <span className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${x.opened ? "bg-go text-white" : "border-2 border-slate3 text-transparent"}`} aria-hidden="true">
              ✓
            </span>
            <span>
              <b className="block font-semibold">{x.title}</b>
              <span className="text-sm text-ink2">{x.text}</span>
            </span>
          </button>
        ))}
      </div>
      {!cur.issued ? (
        <Ask key={doc} c={c} kind={doc} title={cur.title} asked={asked} reason={doc === "chapter" ? c.certificate_note : c.coordinator?.note} reload={reload} />
      ) : !cur.opened ? (
        <Generate key={doc} c={c} kind={doc} title={cur.title} reload={reload} />
      ) : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <h2 className="h-card !text-2xl">{cur.title}</h2>
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>
              Print or save as PDF
            </button>
          </div>
          {doc === "chapter" ? <ChapterCertificate c={c} /> : <CoordinatorCertificate c={c} cert={own} />}
          <div className="card p-5 print:hidden sm:p-6">
            <PictureBox c={c} kind={doc} reload={reload} />
          </div>
        </div>
      )}
    </div>
  );
}

/** The logo of the institution or the photo of the coordinator: add, change or remove while open; ask GRAAS once it is fixed. */
export function PictureBox({ c, kind, reload, quiet = false }: Props & { kind: Kind; quiet?: boolean }) {
  const { c: fixed, reload: again } = useFixed();
  const logo = useLogo(kind === "chapter" ? c.logo_path : null);
  const photo = usePhoto(kind === "own" ? c.head_user : null, c.coordinator?.photo_at);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const chapter = kind === "chapter";
  const has = chapter ? !!c.logo_path : !!c.coordinator?.photo_at;
  const url = chapter ? logo : photo;
  const locked = chapter ? !!c.certificate_opened_at : !!fixed && !fixed.photo_open;
  const what = chapter ? "logo" : "photo";
  const waiting = (fixed?.requests ?? []).some((r) => r.status === "pending" && (chapter ? r.kind === "chapter" : r.kind === "photo"));
  const waitingOther = chapter && waiting && !fixed?.requests.some((r) => r.status === "pending" && r.kind === "chapter" && "logo" in r.after);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr("");
    const problem = chapter ? await saveLogo(c.id, file, locked) : locked ? await sendPhoto(c.head_user, file, "") : await uploadPhoto(c.head_user, file);
    if (!problem) await again();
    setBusy(false);
    if (problem) return setErr(problem);
    reload(locked ? `GRAAS has your new ${what}. You get an email after the check.` : chapter ? "Logo saved." : "Photo saved.");
  }
  async function remove() {
    setBusy(true);
    setErr("");
    const problem = chapter ? await removeLogo() : await removePhoto(c.head_user);
    setBusy(false);
    if (problem) return setErr(problem);
    reload(chapter ? "Logo removed." : "Photo removed.");
  }
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-5">
        <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-2xl ring-1 ring-line ${chapter ? "h-28 w-40 bg-white p-3" : "h-28 w-28 bg-mist"}`}>
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={chapter ? `Logo of the ${place(c)}` : "Your photo"} className={chapter ? "max-h-full max-w-full object-contain" : "h-full w-full object-cover"} />
          ) : (
            <span className="px-3 text-center text-sm text-ink2">{has ? "Loading" : chapter ? "No logo yet" : "No photo yet"}</span>
          )}
        </div>
        <div className="grid min-w-0 flex-1 basis-64 gap-2">
          <h3 className="text-lg font-semibold">{chapter ? `Logo of the ${place(c)}` : "Your photo"}</h3>
          <p className="text-sm text-ink2">
            {locked
              ? has
                ? `${chapter || c.coordinator?.cert?.opened_at ? "Fixed since the certificate was generated." : "This is your approved GRAAS photo."} GRAAS checks a new one before it replaces this.`
                : `The certificate was generated without a ${what}. You can still send one: GRAAS checks it, and then it appears on the certificate.`
              : chapter
                ? "The official logo, on a white or clear background. JPG, PNG or WebP, at least 500 pixels wide for a clear print."
                : "A clear, recent photo of your face, looking at the camera. JPG, PNG or WebP."}
          </p>
          {waitingOther ? (
            <p className="text-sm font-medium">Another change of the chapter&apos;s details is with GRAAS. You can send the logo after that decision.</p>
          ) : (
            !(locked && waiting) && (
              <div className="flex flex-wrap items-center gap-3">
                <label className={`btn ${locked || has ? "btn-ghost" : "btn-primary"} !min-h-11 cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
                  {busy ? (locked ? "Sending…" : "Saving…") : locked ? `Send a ${has ? "new " : ""}${what} to GRAAS` : has ? `Change the ${what}` : `Add the ${what}`}
                  <input type="file" accept={PICTURES} className="sr-only" onChange={pick} disabled={busy} />
                </label>
                {!locked && has && (
                  <button type="button" className="link text-sm" onClick={remove} disabled={busy}>
                    Remove
                  </button>
                )}
              </div>
            )
          )}
        </div>
      </div>
      {locked && !quiet && <ChangeState kind={chapter ? "chapter" : "photo"} only={chapter ? (r) => "logo" in r.after : undefined} />}
      {err && <Note tone="bad">{err}</Note>}
    </div>
  );
}

/** The step between "issued" and the certificate itself: the picture first, with the warning, then generate. */
function Generate({ c, kind, title, reload }: Props & { kind: Kind; title: string }) {
  const { reload: again } = useFixed();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const chapter = kind === "chapter";
  const has = chapter ? !!c.logo_path : !!c.coordinator?.photo_at;
  const what = chapter ? "logo" : "photo";
  async function go(without: boolean) {
    setBusy(true);
    setErr("");
    const { data } = await browserClient().rpc("certificate_generate", { p_which: chapter ? "chapter" : "coordinator", p_without: without });
    if (data?.ok) await again();
    setBusy(false);
    if (!data?.ok) return setErr(data?.error ?? "That did not work. Please try again.");
    reload("Your certificate is ready.");
  }
  return (
    <div className="card grid gap-5 p-6 sm:p-8">
      <div>
        <h2 className="h-card !text-2xl">{title}</h2>
        <p className="mt-1 text-ink2">{has ? `GRAAS has issued it. Check the ${what}, then generate the certificate.` : `GRAAS has issued it. Add the ${what} first, then generate the certificate.`}</p>
      </div>
      <PictureBox c={c} kind={kind} reload={reload} />
      <p className="flex items-start gap-3 rounded-2xl bg-[#fff4e5] px-5 py-4 text-[#8a4b00]">
        <Icon name="lock" size={20} className="mt-0.5 shrink-0" />
        <span>
          <b className="block font-semibold">{has ? `Is this the right ${what}?` : `Add the ${what} now.`}</b>
          Once the certificate is generated, the {what} can be added or changed only after GRAAS approves it.
        </span>
      </p>
      {sure && !has ? (
        <div className="grid gap-3 rounded-2xl border border-line p-5">
          <p className="font-semibold">Generate the certificate without a {what}?</p>
          <p className="text-ink2">{chapter ? `The certificate will show the name of the ${place(c)} and the coordinator, but no logo.` : "The certificate will show your name, but no photo."}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => go(true)}>
              {busy ? "Generating…" : `Yes, without a ${what}`}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setSure(false)}>
              Go back
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {has ? (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => go(false)}>
              {busy ? "Generating…" : "Generate the certificate"}
            </button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setSure(true)}>
              Generate without a {what}
            </button>
          )}
        </div>
      )}
      {err && <Note tone="bad">{err}</Note>}
    </div>
  );
}

/** One request covers both certificates. The pictures can be added here already, so GRAAS sees them before it issues. */
function Ask({ c, kind, title, asked, reason, reload }: Props & { kind: Kind; title: string; asked: boolean; reason?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const one = !!c.certificate_issued_at || !!c.coordinator?.cert; // the other one is already issued
  const boxes: Kind[] = one ? [kind] : ["chapter", "own"];
  return (
    <div className="card grid gap-5 p-6 sm:p-8">
      <h2 className="h-card !text-2xl">{asked ? "GRAAS has your request" : title}</h2>
      {reason && <Note tone="warn">GRAAS: {reason}</Note>}
      <p className="max-w-2xl text-ink2">
        {asked
          ? "You get an email as soon as GRAAS issues it. You then generate it here and print it."
          : one
            ? "GRAAS issues this certificate after checking the details once more. First check that the names and your designation are right under Details and letter."
            : `Your chapter is approved. GRAAS checks its details once more and then issues two certificates: one for the ${place(c)} and one for you as its coordinator. First check that the names and your designation are right under Details and letter.`}
      </p>
      <div className="grid gap-5 border-y border-line py-5">
        <p>
          <span className="block font-semibold">{boxes.length > 1 ? "Add the logo and your photo now, so they are on the certificates." : `Add the ${kind === "chapter" ? "logo" : "photo"} now, so it is on the certificate.`}</span>
          <span className="text-sm text-ink2">You can change {boxes.length > 1 ? "them" : "it"} until the certificate is generated. After that, only with GRAAS approval.</span>
        </p>
        {boxes.map((k) => (
          <PictureBox key={k} c={c} kind={k} reload={reload} />
        ))}
      </div>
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

/** In "Details and letter": the same logo, beside the other details of the chapter. */
export function LogoCard({ c, reload }: Props) {
  return (
    <div className="card grid gap-4 p-5 sm:p-7">
      <AskedNote kind="photo" />
      {/* A logo that waits for GRAAS is already shown under the approved details. */}
      <PictureBox c={c} kind="chapter" reload={reload} quiet />
      <div className="border-t border-line pt-4">
        <PictureBox c={c} kind="own" reload={reload} />
      </div>
    </div>
  );
}
