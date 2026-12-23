"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { AwardCertificate, type Award } from "@/components/engage/EngageDocs";
import Loader from "@/components/site/Loader";
import { SortBox, useSort, type SortCol } from "@/components/ui/Sort";
import { shortDate } from "@/lib/money";
import { Badge, Msg, istToday, lbl, sb, small, type Tone } from "./shared";
import PrintSave from "@/components/ui/PrintSave";

export type AwardDraft = { title?: string; citation?: string; category?: string; to?: any[] } | null;
const IDEAS: { title: string; category: string; citation: string }[] = [
  { title: "GRAAS Ambassador", category: "Outreach", citation: "for bringing new members to GRAAS and helping the community grow." },
  { title: "Star of the Month", category: "Recognition", citation: "for outstanding activity and support to fellow members this month." },
  { title: "Best Chapter", category: "Chapter", citation: "for the most active and well-run chapter activity on campus." },
  { title: "Best Chapter Coordinator", category: "Leadership", citation: "for leading a GRAAS chapter with care and energy." },
  { title: "Young Innovator", category: "Innovation", citation: "for a creative robotics project built with skill and curiosity." },
  { title: "Expert Contributor", category: "Knowledge", citation: "for sharing industry knowledge with GRAAS members." },
  { title: "Industry Partner", category: "Partnership", citation: "for opening real industry problems and opportunities to students." },
  { title: "Outstanding Volunteer", category: "Service", citation: "for valuable voluntary work at GRAAS programmes." },
];

const AWARD_SORT: SortCol<any>[] = [
  { key: "given", label: "Given", type: "date", get: (w) => w.awarded_on, asc: "Oldest first", desc: "Newest first" },
  { key: "name", label: "Name", get: (w) => w.name },
  { key: "title", label: "Award", get: (w) => w.title },
  { key: "number", label: "Award number", get: (w) => w.award_no, asc: "Award number, low to high", desc: "Award number, high to low" },
  { key: "points", label: "Points", type: "number", get: (w) => Number(w.points ?? 0) },
];

/** Give an award to any person or chapter. Each one gets a numbered certificate, an email and, if wanted, points. */
export function Awards({ role, draft }: { role: string; draft: AwardDraft }) {
  const [list, setList] = useState<any[] | null>(null);
  const [f, setF] = useState({ title: draft?.title ?? "", category: draft?.category ?? "Recognition", citation: draft?.citation ?? "", awarded_on: istToday(), points: "0" });
  const [to, setTo] = useState<any[]>(draft?.to ?? []);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<any[]>([]);
  const [err, setErr] = useState<{ field?: string; error: string } | null>(null);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [see, setSee] = useState<Award | null>(null);
  const [back, setBack] = useState<{ id: string; note: string } | null>(null);
  const sorter = useSort("awards", AWARD_SORT, "given:desc");
  const load = useCallback(async () => {
    const { data } = await sb().rpc("staff_awards");
    setList(data ?? []);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (q.trim().length < 2) return;
    let live = true;
    const t = window.setTimeout(async () => {
      const { data } = await sb().rpc("staff_find_people", { p_q: q });
      if (live) setHits(data ?? []);
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [q]);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  async function give(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { data, error } = await sb().rpc("staff_award_give", { p: { ...f, to: to.map((x) => ({ for: x.for, id: x.id })) } });
    setBusy(false);
    if (error || !data?.ok) return setErr({ field: data?.field, error: data?.error ?? error?.message ?? "Could not give the award." });
    setMsg({ tone: "good", text: `${data.count === 1 ? "Award given" : `${data.count} awards given`}. They are in the recipients' accounts with a certificate, and an email is on its way.` });
    setTo([]);
    setF((x) => ({ ...x, title: "", citation: "", points: "0" }));
    load();
  }
  if (see) return <div className="grid gap-4"><div className="flex flex-wrap items-center justify-between gap-3 print:hidden"><button type="button" className="link text-sm" onClick={() => setSee(null)}>Back to awards</button><PrintSave admin /></div><AwardCertificate w={see} /></div>;
  const shown = q.trim().length < 2 ? [] : hits.filter((h) => !to.some((t) => t.id === h.id));
  return (
    <div className="grid gap-5">
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      <form onSubmit={give} className="plate grid gap-5 p-5 sm:p-6" noValidate>
        <h2 className="text-xl font-semibold">Give an award</h2>
        <div className="flex flex-wrap gap-2">{IDEAS.map((x) => <button key={x.title} type="button" onClick={() => setF((y) => ({ ...y, ...x }))} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${f.title === x.title ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}>{x.title}</button>)}</div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]">
          <label className={lbl}>Name of the award<input className="field" maxLength={90} value={f.title} onChange={(e) => set("title", e.target.value)} aria-invalid={err?.field === "title" || undefined} /></label>
          <label className={lbl}>Category<input className="field" maxLength={40} value={f.category} onChange={(e) => set("category", e.target.value)} /></label>
          <label className={lbl}>Date<input type="date" className="field" value={f.awarded_on} onChange={(e) => set("awarded_on", e.target.value)} /></label>
          <label className={lbl}>Bonus points<input className="field" inputMode="numeric" disabled={role !== "super_admin"} value={f.points} onChange={(e) => set("points", e.target.value.replace(/\D/g, ""))} aria-invalid={err?.field === "points" || undefined} /></label>
        </div>
        <label className={lbl}>Why (printed on the certificate)<textarea className="field min-h-20" maxLength={320} value={f.citation} onChange={(e) => set("citation", e.target.value)} /></label>
        <div className="grid gap-2">
          <label className={lbl}>Who receives it<input className="field" placeholder="Search a name, email, member number, college or chapter" value={q} onChange={(e) => setQ(e.target.value)} aria-invalid={err?.field === "to" || undefined} /></label>
          {shown.length > 0 && (
            <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-white">
              {shown.map((h) => <li key={h.id}><button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-mist" onClick={() => { setTo([...to, h]); setQ(""); }}><span><b className="font-medium">{h.name}</b><span className="block text-sm text-ink2">{[h.detail, h.no].filter(Boolean).join(", ")}</span></span><Badge tone={h.for === "chapter" ? "good" : "plain"}>{h.type}</Badge></button></li>)}
            </ul>
          )}
          {q.trim().length >= 2 && shown.length === 0 && <p className="text-sm text-ink2">No match yet.</p>}
          {to.length > 0 && <p className="flex flex-wrap gap-2">{to.map((t) => <span key={t.id} className="inline-flex items-center gap-2 rounded-full bg-go-soft py-1 pl-3 pr-1 text-sm font-medium text-go-deep">{t.name}<button type="button" className="grid h-6 w-6 place-items-center rounded-full hover:bg-white" aria-label={`Remove ${t.name}`} onClick={() => setTo(to.filter((x) => x.id !== t.id))}>×</button></span>)}</p>}
        </div>
        {err && <Msg tone="bad">{err.error}</Msg>}
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-go" disabled={busy || !to.length}>{busy ? "Giving…" : to.length ? `Give to ${to.length} ${to.length === 1 ? "recipient" : "recipients"}` : "Give the award"}</button>
          <button type="button" className="btn btn-quiet" disabled={!f.title} onClick={() => setSee({ id: "p", award_no: "GRAAS-AWD-SAMPLE", title: f.title, category: f.category, citation: f.citation, awarded_on: f.awarded_on, points: 0, name: to[0]?.name ?? "Name of the person", for: to[0]?.for ?? "person" })}>See the certificate first</button>
        </div>
      </form>
      <section className="plate grid gap-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-xl font-semibold">Awards given</h2>
          {(list?.length ?? 0) > 1 && <SortBox s={sorter} />}
        </div>
        {!list ? <Loader size="card" /> : list.length === 0 ? <p className="text-ink2">None yet.</p> : (
          <ul className="divide-y divide-line">
            {sorter.apply(list).map((w) => (
              <li key={w.id} className="grid gap-2 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span><b className="font-semibold">{w.name}</b> <span className="text-ink2">{w.title}</span>{w.withdrawn_at && <> <Badge tone="bad">Withdrawn</Badge></>}<span className="block text-sm text-ink2"><span className="readout">{w.award_no}</span>, {shortDate(w.awarded_on)}{w.points ? `, ${w.points} points` : ""}{w.withdrawn_note ? `. ${w.withdrawn_note}` : ""}</span></span>
                  <span className="flex gap-2"><button type="button" className={small} onClick={() => setSee(w)}>Certificate</button>{!w.withdrawn_at && <button type="button" className={small} onClick={() => setBack({ id: w.id, note: "" })}>Withdraw</button>}</span>
                </div>
                {back?.id === w.id && (
                  <div className="flex flex-wrap items-center gap-2"><input className="field min-w-0 flex-1" placeholder="Reason for the record" value={back!.note} onChange={(e) => setBack({ id: w.id, note: e.target.value })} aria-label="Reason" /><button type="button" className="btn btn-quiet !min-h-11" onClick={async () => { const { data } = await sb().rpc("staff_award_withdraw", { p_id: w.id, p_note: back!.note }); if (!data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "Could not withdraw." }); setBack(null); load(); }}>Withdraw award</button><button type="button" className={small} onClick={() => setBack(null)}>Keep</button></div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
