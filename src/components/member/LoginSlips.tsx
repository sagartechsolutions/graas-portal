"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { portal } from "@/lib/browser";
import { LogoMark } from "@/components/site/Logo";

/*
 * Login slips for school students: user ID and first password on a card to cut out and hand over, eight to an A4
 * sheet. The passwords come from the server once and are kept only on this screen until it is closed.
 */

export type Slip = { user_id: string; login_id: string; full_name: string; study_year?: string | null; school?: string | null; member_no?: string | null; password: string };

/** Asks the server for new first passwords, in batches. Older slips of these students stop working. */
export async function makeSlips(users: string[]): Promise<{ slips: Slip[]; error?: string }> {
  const slips: Slip[] = [];
  for (let i = 0; i < users.length; i += 60) {
    const r = await portal("school_slips", { users: users.slice(i, i + 60) });
    if (!r.ok) return { slips, error: r.error ?? "Could not make the login slips. Please try again." };
    slips.push(...((r.slips as Slip[]) ?? []));
  }
  return { slips };
}

function Card({ x }: { x: Slip }) {
  return (
    <div className="slip relative flex h-full flex-col justify-between overflow-hidden rounded-xl border border-dashed border-slate5 bg-white p-4 text-ink">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[1.05rem] font-bold leading-tight">{x.full_name}</p>
          <p className="mt-0.5 line-clamp-2 text-[0.78rem] leading-snug text-ink2">{[x.study_year, x.school].filter(Boolean).join(", ")}</p>
        </div>
        <span className="shrink-0 text-center">
          <LogoMark size={34} />
          <span className="block text-[0.6rem] font-bold leading-tight tracking-[0.04em]">GRAAS</span>
        </span>
      </div>
      <dl className="my-2.5 grid grid-cols-[1.4fr_1fr] gap-2">
        <div className="min-w-0 rounded-lg bg-mist px-3 py-2">
          <dt className="text-[0.7rem] text-ink2">User ID</dt>
          <dd className={`readout break-all font-semibold leading-tight ${x.login_id.length > 22 ? "text-[0.7rem]" : x.login_id.length > 17 ? "text-[0.8rem]" : x.login_id.length > 14 ? "text-[0.9rem]" : "text-[0.98rem]"}`}>{x.login_id}</dd>
        </div>
        <div className="min-w-0 rounded-lg bg-mist px-3 py-2">
          <dt className="text-[0.7rem] text-ink2">First password</dt>
          <dd className="readout whitespace-nowrap text-[0.9rem] font-semibold leading-tight">{x.password}</dd>
        </div>
      </dl>
      <p className="text-[0.74rem] leading-snug text-ink2">
        Sign in at <b className="font-semibold text-ink">graas.org.in/signin</b>, then choose your own password. Keep this slip private.{x.member_no ? ` Member number ${x.member_no}.` : ""}
      </p>
    </div>
  );
}

export default function LoginSlips({ slips, onClose, note }: { slips: Slip[]; onClose: () => void; note?: React.ReactNode }) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [copied, setCopied] = useState(false);
  // Printing sends only the sheets in .print-root (see globals.css, "Multi-page resume").
  useEffect(() => {
    const el = document.createElement("div");
    el.className = "print-root";
    document.body.appendChild(el);
    document.documentElement.classList.add("print-flow");
    Promise.resolve().then(() => setRoot(el));
    return () => {
      document.documentElement.classList.remove("print-flow");
      el.remove();
    };
  }, []);
  const sheets = Array.from({ length: Math.ceil(slips.length / 8) }, (_, i) => slips.slice(i * 8, i * 8 + 8));
  const copy = () =>
    navigator.clipboard?.writeText(slips.map((x) => `${x.full_name}${x.study_year ? ` (${x.study_year})` : ""}\nUser ID: ${x.login_id}\nFirst password: ${x.password}`).join("\n\n") + "\n\nSign in at https://graas.org.in/signin").then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  return (
    <div className="grid gap-4 rounded-2xl border border-[#f1d58a] bg-[#fffaf0] p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h3 className="text-xl font-semibold">{slips.length === 1 ? "Login slip" : `${slips.length} login slips`}</h3>
          <p className="text-[0.95rem] text-ink2">{note ?? "Print these now or copy them. GRAAS does not keep the passwords, so they are shown only once. Any earlier slip for these students has stopped working."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary !min-h-11" onClick={() => window.print()}>
            Print slips
          </button>
          <button type="button" className="btn btn-ghost !min-h-11" onClick={copy}>
            {copied ? "Copied" : "Copy"}
          </button>
          <button type="button" className="btn btn-ghost !min-h-11" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <div className="grid max-h-[34rem] auto-rows-max gap-3 overflow-auto sm:grid-cols-2 2xl:grid-cols-3">
        {slips.map((x) => (
          <Card key={x.user_id} x={x} />
        ))}
      </div>
      {root &&
        createPortal(
          <>
            <style>{"@media print { @page { size: A4 portrait; margin: 0; } }"}</style>
            {sheets.map((s, i) => (
              <div key={i} className="resume-print-page" style={{ width: "210mm", height: "296mm", padding: "10mm", display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "repeat(4, 1fr)", gap: "5mm" }}>
                {s.map((x) => (
                  <Card key={x.user_id} x={x} />
                ))}
              </div>
            ))}
          </>,
          root,
        )}
    </div>
  );
}
