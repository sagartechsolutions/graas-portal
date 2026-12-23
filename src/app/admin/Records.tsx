"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Loader from "@/components/site/Loader";
import { SortBox, useSort, type SortCol } from "@/components/ui/Sort";
import Icon from "@/components/ui/Icon";
import RecordEditor from "@/components/records/RecordEditor";
import { MODE, dayText, gaps, placeText, rpc, useUrls, type Rec } from "@/components/records/lib";
import { Badge, Msg, downloadCsv } from "./shared";

const VIEWS: [string, string, (r: Rec) => boolean][] = [["all", "All", () => true], ["offline", "In person", (r) => r.mode !== "online"], ["online", "Online", (r) => r.mode !== "offline"], ["open", "To complete", (r) => gaps(r).length > 0]];

const RECORD_SORT: SortCol<Rec>[] = [
  { key: "held", label: "Held on", type: "date", get: (r) => r.days[0], asc: "Oldest first", desc: "Latest first" },
  { key: "title", label: "Title", get: (r) => r.title },
  { key: "kind", label: "Kind", get: (r) => r.kind_label },
  { key: "city", label: "City", get: (r) => r.city },
  { key: "people", label: "Participants", type: "number", get: (r) => r.participants, asc: "Participants, fewest first", desc: "Participants, most first" },
  { key: "photos", label: "Photos", type: "number", get: (r) => r.photos, asc: "Photos, fewest first", desc: "Photos, most first" },
  { key: "gaps", label: "To complete", type: "number", only: "desc", get: (r) => gaps(r).length, desc: "Most to complete first" },
];

/** Every event and activity that was held, with attendance and photos. The GRAAS profile is made from these. */
export function Records({ toProfile, foot }: { toProfile: () => void; foot?: string }) {
  const [d, setD] = useState<{ records: Rec[]; coming: number } | null>(null);
  const [err, setErr] = useState("");
  const [view, setView] = useState("all");
  const [year, setYear] = useState("");
  const [q, setQ] = useState("");
  const sorter = useSort("records", RECORD_SORT, "held:desc");
  const [open, setOpen] = useState<{ id: string | null; event: string | null } | null>(null);
  const load = useCallback(async () => {
    const x = await rpc("records_list");
    if (x.ok) setD(x);
    else setErr(x.error);
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  const years = useMemo(() => [...new Set((d?.records ?? []).map((r) => r.days[0]?.slice(0, 4)))].filter(Boolean).sort().reverse(), [d]);
  const list = useMemo(() => sorter.apply((d?.records ?? []).filter((r) => (VIEWS.find(([k]) => k === view)?.[2] ?? (() => true))(r) && (!year || r.days[0]?.startsWith(year)) && `${r.title} ${r.kind_label} ${r.city ?? ""} ${r.venue ?? ""} ${r.organiser ?? ""} ${r.partner ?? ""} ${r.trainer ?? ""} ${r.ref}`.toLowerCase().includes(q.trim().toLowerCase()))), [d, view, year, q, sorter]);
  const urls = useUrls(useMemo(() => list.map((r) => r.cover).filter(Boolean) as string[], [list]));
  if (err) return <Msg tone="bad">{err}</Msg>;
  if (!d) return <Loader size="card" label="Activity records" />;
  if (open) return <RecordEditor id={open.id} event={open.event} foot={foot} onBack={() => { setOpen(null); load(); window.scrollTo({ top: 0 }); }} onSaved={load} />;
  const go = (r: Rec | null) => {
    setOpen({ id: r?.id ?? null, event: r && !r.id ? r.event_id : null });
    window.scrollTo({ top: 0 });
  };
  const sum = (f: (r: Rec) => number) => d.records.reduce((n, r) => n + f(r), 0);
  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-ink2">Every portal event gets its record here when it starts. Add activities that were held elsewhere, then their attendance and photos.</p>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" className="btn btn-ghost" onClick={toProfile}>GRAAS profile</button>
          <button type="button" className="btn btn-primary" onClick={() => go(null)}>Add an activity</button>
        </div>
      </div>
      {d.records.length > 0 && (
        <dl className="card grid grid-cols-2 gap-5 p-5 sm:grid-cols-4 sm:p-6">
          {([["Activities held", d.records.length], ["Participants", sum((r) => r.participants)], ["Photos", sum((r) => r.photos)], ["To complete", d.records.filter((r) => gaps(r).length).length]] as [string, number][]).map(([k, v]) => (
            <div key={k}><dd className="readout text-3xl font-semibold tracking-tight">{v.toLocaleString("en-IN")}</dd><dt className="text-sm text-ink2">{k}</dt></div>
          ))}
        </dl>
      )}
      {d.records.length === 0 ? (
        <div className="card grid justify-items-start gap-4 p-6 sm:p-8">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-go-soft text-go-deep"><Icon name="calendar" size={28} /></span>
          <div><h3 className="h-card !text-xl">No activity is on record yet</h3><p className="mt-1 max-w-xl text-ink2">Start with one that GRAAS has already held, for example a training or a college visit. {d.coming > 0 && `${d.coming} coming ${d.coming === 1 ? "event" : "events"} will appear here when ${d.coming === 1 ? "it starts" : "they start"}.`}</p></div>
          <button type="button" className="btn btn-primary" onClick={() => go(null)}>Add an activity</button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2.5">
            {VIEWS.map(([k, t, f]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`min-h-10 rounded-full px-4 text-[0.95rem] font-semibold ${view === k ? "bg-ink text-white" : "bg-mist"}`}>{t} <span className="readout opacity-70">{d.records.filter(f).length}</span></button>)}
            <select className="field !min-h-10 !w-auto !py-1.5" aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)}><option value="">Every year</option>{years.map((y) => <option key={y}>{y}</option>)}</select>
            <input type="search" className="field !min-h-10 !w-full sm:!w-60" placeholder="Find an activity" aria-label="Find an activity" value={q} onChange={(e) => setQ(e.target.value)} />
            <SortBox s={sorter} />
            <button type="button" className="btn btn-quiet !min-h-10 sm:ml-auto" onClick={() => downloadCsv("graas-activity-register", [["Reference", "Title", "Kind", "Held", "First day", "Last day", "Days", "Time", "Hours", "Place", "City", "State", "Organised by", "Together with", "Trainer or speaker", "For", "Registered", "Participants", "Photos", "Attendance sheets", "Report", "Outcome"], ...list.map((r) => [r.ref, r.title, r.kind_label, MODE[r.mode], r.days[0], r.days[r.days.length - 1], r.days.length, r.timing, r.hours, r.venue, r.city, r.state, r.organiser, r.partner, [r.trainer, r.trainer_title].filter(Boolean).join(", "), r.audience, r.registered, r.participants, r.photos, r.sheets, r.summary, r.outcomes])])}>Download register</button>
          </div>
          <ul className="grid grid-cols-1 gap-3">
            {list.map((r) => {
              const left = gaps(r);
              return (
                <li key={r.id ?? r.event_id} className="min-w-0">
                  <button type="button" onClick={() => go(r)} className="card card-lift flex w-full items-center gap-4 p-3.5 text-left sm:gap-5 sm:p-4">
                    <span className="grid aspect-[4/3] w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-mist text-slate3 sm:w-32">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r.cover && urls[r.cover] ? <img src={urls[r.cover]} alt="" className="h-full w-full object-cover" /> : <Icon name={r.mode === "online" ? "globe" : "people"} size={30} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-ink2">{dayText(r.days)}, {r.kind_label}</span>
                      <b className="block text-lg font-semibold leading-snug">{r.title}</b>
                      <span className="block truncate text-[0.95rem] text-ink2">{[placeText(r), r.partner && `with ${r.partner}`].filter(Boolean).join(", ")}</span>
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        {r.participants > 0 && <Badge tone="good">{r.participants.toLocaleString("en-IN")} {r.participants === 1 ? "participant" : "participants"}</Badge>}
                        {r.photos > 0 && <Badge tone="good">{r.photos} {r.photos === 1 ? "photo" : "photos"}</Badge>}
                        {left.map((x) => <Badge key={x} tone="warn">Add {x}</Badge>)}
                        {!r.in_profile && <Badge>Not in the profile</Badge>}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {list.length === 0 && <li className="card p-6 text-ink2">No activity matches this choice.</li>}
          </ul>
        </>
      )}
    </div>
  );
}
