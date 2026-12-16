"use client";

import { useEffect, useState } from "react";
import Loader from "@/components/site/Loader";
import Icon from "@/components/ui/Icon";
import { usePhoto } from "@/components/member/Details";
import { browserClient } from "@/lib/browser";
import { shortDate } from "@/lib/money";
import { AwardCertificate, type Award } from "./EngageDocs";

export function useAwards(on = true) {
  const [list, setList] = useState<Award[] | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    browserClient().rpc("my_awards").then(({ data }) => live && setList((data as Award[]) ?? []));
    return () => {
      live = false;
    };
  }, [on]);
  return list;
}

/** The awards GRAAS has given this member, or the chapter they lead. */
export default function Awards({ list, only, photo }: { list: Award[] | null; only?: "chapter"; photo?: { id: string; stamp: string | null } }) {
  const [open, setOpen] = useState<Award | null>(null);
  const img = usePhoto(photo?.id, photo?.stamp);
  if (!list) return <Loader size="card" label="Awards" />;
  const shown = only ? list.filter((w) => w.for === "chapter") : list;
  if (open)
    return (
      <div className="grid gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button type="button" className="link" onClick={() => setOpen(null)}>All awards</button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print or save as PDF</button>
        </div>
        <AwardCertificate w={open} photo={img} />
      </div>
    );
  if (shown.length === 0)
    return (
      <div className="card p-6 sm:p-8">
        <h2 className="h-card !text-2xl">No awards yet</h2>
        <p className="mt-2 max-w-2xl text-ink2">GRAAS gives awards for real contribution: active chapters, good mentors, strong projects and people who bring others in. An award comes with a certificate that anyone can check.</p>
      </div>
    );
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {shown.map((w) => (
        <li key={w.id} className="card flex gap-4 p-5 sm:p-6">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-go-soft text-go-deep"><Icon name="trophy" size={28} /></span>
          <div className="min-w-0">
            <p className="text-sm text-ink2">{w.category}, {shortDate(w.awarded_on)}</p>
            <h2 className="h-card !text-xl">{w.title}</h2>
            {w.for === "chapter" && <p className="font-medium">{w.name}</p>}
            {w.citation && <p className="mt-1 text-ink2">{w.citation}</p>}
            <button type="button" className="btn btn-ghost mt-3 !min-h-10" onClick={() => { setOpen(w); window.scrollTo({ top: 0 }); }}>Open the certificate</button>
          </div>
        </li>
      ))}
    </ul>
  );
}
