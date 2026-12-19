"use client";

import { useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { fileName, makePdf } from "@/lib/pdf";

/*
 * "Download PDF" and "Print" for an ID card, certificate, pledge, letter or receipt (19 Dec 2026).
 * The PDF is always A4: landscape for certificates, portrait for the pledge, letters and receipts, the ID card at
 * bank-card size. Phones ignore the paper a page asks for when printing, so on a phone the PDF is the dependable way.
 * The buttons look for the nearest print area on the page, so they can sit anywhere above or beside it.
 */
export default function PrintSave({ file, admin = false, compact = false }: { file?: string; admin?: boolean; compact?: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ name: string; paper: string; pdf: File } | null>(null);
  const [err, setErr] = useState("");
  const main = admin ? "btn btn-go" : "btn btn-primary";
  const other = admin ? "btn btn-quiet" : "btn btn-ghost";
  const size = compact || admin ? " !min-h-10 !py-2" : "";

  function area(): HTMLElement | null {
    for (let el = box.current?.parentElement; el; el = el.parentElement) {
      const a = el.querySelector<HTMLElement>(".print-area");
      if (a) return a;
    }
    return null;
  }

  async function save() {
    const a = area();
    if (!a || busy) return;
    setBusy(true);
    setErr("");
    setDone(null);
    try {
      const name = fileName(a.dataset.pdf || file || "GRAAS certificate");
      const { blob, paper } = await makePdf(a, name.replace(/\.pdf$/, ""));
      const pdf = new File([blob], name, { type: "application/pdf" });
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setDone({ name, paper: paper.name, pdf });
    } catch {
      setErr("The PDF could not be made on this device. Use Print, or open this page on a computer.");
    } finally {
      setBusy(false);
    }
  }

  const canShare = !!done && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [done.pdf] });

  return (
    <span ref={box} className="grid justify-items-start gap-2 print:hidden">
      <span className="flex flex-wrap items-center gap-2">
        <button type="button" className={`${main}${size}`} onClick={save} disabled={busy} aria-busy={busy}>
          <Icon name="download" size={18} /> {busy ? "Making the PDF…" : "Download PDF"}
        </button>
        <button type="button" className={`${other}${size}`} onClick={() => window.print()}>
          <Icon name="printer" size={18} /> Print
        </button>
      </span>
      {done && (
        <span role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink2">
          <span>
            Saved as <b className="font-semibold text-ink">{done.name}</b>, A4 {done.paper.replace("A4 ", "")}. Look in your downloads.
          </span>
          {canShare && (
            <button type="button" className="link font-semibold" onClick={() => navigator.share({ files: [done.pdf], title: done.name }).catch(() => {})}>
              Share or print the file
            </button>
          )}
        </span>
      )}
      {err && (
        <span role="alert" className="text-sm font-medium text-[#8a4b00]">
          {err}
        </span>
      )}
    </span>
  );
}
