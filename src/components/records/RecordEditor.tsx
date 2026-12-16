"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Loader from "@/components/site/Loader";
import Icon from "@/components/ui/Icon";
import { parseCsv, readFileTable } from "@/components/chapter/sheet";
import { browserClient } from "@/lib/browser";
import { phoneText } from "@/lib/format";
import Report from "./Report";
import { KINDS, MODE, dayText, gaps, oneDay, peopleFromTable, peopleFromText, readyPicture, rpc, useUrls, type NewPerson, type Opened, type RecFile } from "./lib";

type Say = { ok: boolean; text: string } | null;
const lbl = "grid gap-1.5 text-[0.95rem] font-medium content-start";
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const Note = ({ m }: { m: Say }) => (m ? <p role={m.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 font-medium ${m.ok ? "bg-go-soft text-go-deep" : "bg-[#fff1ef] text-[#8f1a11]"}`}>{m.text}</p> : null);

function Section({ n, title, text, done, children }: { n: number; title: string; text: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-7">
      <div className="mb-5 flex items-start gap-3.5">
        <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${done ? "bg-go text-white" : "border-2 border-slate3"}`}>{done ? <Icon name="check" size={16} strokeWidth={3} /> : n}</span>
        <div><h3 className="h-card !text-xl">{title}</h3><p className="text-ink2">{text}</p></div>
      </div>
      {children}
    </section>
  );
}

/** A form for a new activity, or the open record of one that was held. Staff use it in Admin, hosts for their own events. */
export default function RecordEditor({ id, event, foot = "graas.org.in", back = "All records", onBack, onSaved }: { id?: string | null; event?: string | null; foot?: string; back?: string; onBack: () => void; onSaved?: () => void }) {
  const [o, setO] = useState<Opened | null>(null);
  const [rid, setRid] = useState<string | null>(id ?? null);
  const [fail, setFail] = useState("");
  const [report, setReport] = useState(false);
  const fresh = !rid && !event;
  const load = useCallback(async () => {
    const d = await rpc("record_open", rid ? { p_id: rid } : { p_event: event });
    if (!d.ok) return setFail(d.error);
    setO(d as Opened);
    setRid(d.record.id);
  }, [rid, event]);
  useEffect(() => {
    if (!fresh) Promise.resolve().then(load);
  }, [load, fresh]);
  if (fail) return <div className="card grid justify-items-start gap-4 p-6"><p>{fail}</p><button type="button" className="btn btn-ghost" onClick={onBack}>Back</button></div>;
  if (!fresh && !o) return <Loader size="card" label="Opening the record" />;
  if (o && report) return <Report o={o} foot={foot} onClose={() => setReport(false)} />;
  const r = o?.record, left = r ? gaps(r) : [];
  const changed = () => {
    load();
    onSaved?.();
  };
  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <button type="button" className="text-sm font-semibold underline decoration-go decoration-2 underline-offset-4" onClick={onBack}>{back}</button>
          <h2 className="mt-2 text-[clamp(1.5rem,1.2rem+1.2vw,2.1rem)] font-semibold leading-tight tracking-tight">{r ? r.title : "Add an activity"}</h2>
          <p className="text-ink2">{r ? `${r.kind_label}, ${dayText(r.days)}, ${MODE[r.mode]}. ${r.ref}` : "For a training, workshop, visit or any other activity that was held outside the portal. Coming events are announced under Events and experts, and get their record by themselves."}</p>
        </div>
        {r && <button type="button" className="btn btn-primary" onClick={() => setReport(true)}>Activity report as PDF</button>}
      </div>
      {r && (left.length ? <p className="rounded-xl bg-[#fff4e5] px-4 py-3 text-[#8a4b00]">To complete this record, add {left.length === 1 ? left[0] : `${left.slice(0, -1).join(", ")} and ${left[left.length - 1]}`}.</p> : <p className="rounded-xl bg-go-soft px-4 py-3 font-medium text-go-deep">This record is complete: {r.participants} participants, {r.photos} {r.photos === 1 ? "photo" : "photos"} and a report.</p>)}
      <Details key={r?.id ?? "new"} o={o} onDone={(newId) => { if (rid) changed(); else { setRid(newId); onSaved?.(); } }} />
      {o && r && <People o={o} reload={changed} />}
      {o && r && <Photos o={o} reload={changed} />}
      {o && r && <Sheets o={o} reload={changed} />}
      {o?.staff && r && !r.event_id && <Remove id={r.id!} onDone={() => { onSaved?.(); onBack(); }} />}
    </div>
  );
}

const FIELDS = ["title", "kind", "mode", "timing", "hours", "venue", "city", "state", "organiser", "partner", "trainer", "trainer_title", "audience", "summary", "outcomes", "headcount"] as const;
const formOf = (o: Opened | null) => {
  const r: any = o?.record ?? { mode: "offline", kind: "training", organiser: "GRAAS", in_profile: true };
  return { ...Object.fromEntries(FIELDS.map((k) => [k, r[k] == null ? "" : String(r[k])])), days: (r.days ?? []) as string[], in_profile: r.in_profile !== false } as Record<string, any>;
};

function Details({ o, onDone }: { o: Opened | null; onDone: (id: string) => void }) {
  const [f, setF] = useState<Record<string, any>>(() => formOf(o));
  const [msg, setMsg] = useState<Say>(null);
  const [bad, setBad] = useState("");
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState("");
  const portal = !!o?.record.event_id, online = f.mode === "online";
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const addDay = (v: string) => {
    if (v) set("days", [...new Set([...f.days, v])].sort());
    setDay("");
  };
  const inp = (k: string, label: string, p: any = {}) => (
    <label className={`${lbl} ${p.wide ? "sm:col-span-2" : ""}`}>
      <span>{label}{p.opt !== false && <span className="font-normal text-ink2"> (optional)</span>}</span>
      <input className="field" value={f[k]} onChange={(e) => set(k, e.target.value)} aria-invalid={bad === k} maxLength={p.max ?? 160} inputMode={p.mode} placeholder={p.ph} />
    </label>
  );
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setBad("");
    const days = day ? [...new Set([...f.days, day])].sort() : f.days;
    const d = await rpc("record_save", { p_id: o?.record.id ?? null, p: { ...f, days } });
    setBusy(false);
    if (!d.ok) {
      setBad(d.field ?? "");
      return setMsg({ ok: false, text: d.error });
    }
    setMsg({ ok: true, text: o ? "Saved." : "Saved. Now add the participants and photos below." });
    onDone(d.id);
  }
  return (
    <Section n={1} title="Details and report" text={portal ? "Title, date and place come from the event. Add what the record still needs." : "What was held, when, where and by whom."} done={!!o && !gaps(o.record).includes("a short report")}>
      <form onSubmit={save} noValidate className="grid gap-5">
        {!portal && (
          <div className="grid gap-4 sm:grid-cols-2">
            {inp("title", "Title", { opt: false, wide: true, ph: "Two-day training on PLC basics" })}
            <label className={lbl}>Kind<select className="field" value={f.kind} onChange={(e) => set("kind", e.target.value)}>{KINDS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
            <label className={lbl}>Held<select className="field" value={f.mode} onChange={(e) => set("mode", e.target.value)}>{Object.entries(MODE).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
            <div className={`${lbl} sm:col-span-2`}>
              <span>Date, or each day it was held</span>
              <div className="flex flex-wrap items-center gap-2">
                {f.days.map((d: string) => (
                  <span key={d} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-mist pl-4 pr-1.5 font-medium">{oneDay(d)}<button type="button" aria-label={`Remove ${oneDay(d)}`} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white" onClick={() => set("days", f.days.filter((x: string) => x !== d))}>×</button></span>
                ))}
                <input type="date" aria-label="Add a day" className="field !w-auto" max={today()} value={day} aria-invalid={bad === "days"} onChange={(e) => setDay(e.target.value)} />
                <button type="button" className="btn btn-ghost !min-h-11" disabled={!day} onClick={() => addDay(day)}>Add this day</button>
              </div>
            </div>
            {!online && inp("venue", "Place", { ph: "Hall, institute or company" })}
            {!online && inp("city", "City")}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {inp("timing", "Time", { ph: "10 am to 4 pm", max: 60 })}
          {inp("hours", "Hours in total", { mode: "decimal", max: 6 })}
          {!online && inp("state", "State")}
          {inp("audience", "Who it was for", { ph: "Second and third year students" })}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {inp("organiser", "Organised by")}
          {inp("partner", "Together with", { ph: "College, company or department" })}
          {inp("trainer", portal ? "Trainer or speaker" : "Trainer or speaker")}
          {inp("trainer_title", "Their designation")}
        </div>
        <label className={lbl}>
          <span>Report<span className="font-normal text-ink2">, in four to eight sentences</span></span>
          <textarea className="field min-h-36" maxLength={2000} value={f.summary} onChange={(e) => set("summary", e.target.value)} placeholder="What was taught or done, how the participants worked, and what they used." />
        </label>
        <div className="grid gap-4 lg:grid-cols-[1fr_19rem]">
          <label className={lbl}><span>Outcome <span className="font-normal text-ink2">(optional)</span></span><textarea className="field min-h-24" maxLength={1500} value={f.outcomes} onChange={(e) => set("outcomes", e.target.value)} placeholder="Projects built, skills shown, next steps agreed." /></label>
          <label className={lbl}><span>Number of participants <span className="font-normal text-ink2">(if there is no list)</span></span><input className="field" inputMode="numeric" maxLength={6} value={f.headcount} aria-invalid={bad === "headcount"} onChange={(e) => set("headcount", e.target.value)} /><span className="text-sm font-normal text-ink2">With a list, the people marked present are counted.</span></label>
        </div>
        {(o?.staff ?? true) && <label className="flex items-center gap-3 font-medium"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={f.in_profile} onChange={(e) => set("in_profile", e.target.checked)} />Show this activity in the GRAAS profile</label>}
        <Note m={msg} />
        <button className="btn btn-primary justify-self-start" disabled={busy}>{busy ? "Saving…" : o ? "Save details" : "Save and continue"}</button>
      </form>
    </Section>
  );
}

/* ---------- people ---------- */
function People({ o, reload }: { o: Opened; reload: () => void }) {
  const r = o.record, many = r.days.length > 1;
  const [sel, setSel] = useState<string[]>([]);
  const [day, setDay] = useState("");
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [add, setAdd] = useState<"" | "one" | "paste" | "file">("");
  const [msg, setMsg] = useState<Say>(null);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => [
    ...o.registrations.filter((x: any) => x.status !== "cancelled").map((x: any) => ({ id: `r:${x.id}`, name: x.name, sub: [x.organisation, x.member_no, x.phone && phoneText(x.phone)], here: x.status === "attended", absent: x.status === "absent", portal: true, days: x.status === "attended" ? r.days : [] })),
    ...o.people.map((x) => ({ id: `p:${x.id}`, name: x.name, sub: [x.organisation, x.detail, x.phone && phoneText(x.phone), x.email], here: x.days.length > 0, absent: false, portal: false, days: x.days })),
  ], [o, r.days]);
  const hit = rows.filter((x) => `${x.name} ${x.sub.join(" ")}`.toLowerCase().includes(q.trim().toLowerCase())), shown = all ? hit : hit.slice(0, 100);
  const pick = (k: "r" | "p") => sel.filter((x) => x.startsWith(`${k}:`)).map((x) => x.slice(2));
  async function mark(present: boolean) {
    setBusy(true);
    const a = pick("r"), b = pick("p");
    const x = a.length ? await rpc("host_attendance", { p_event: r.event_id, p_ids: a, p_attended: present }) : { ok: true, updated: 0 };
    const y = b.length ? await rpc("record_people_mark", { p_id: r.id, p_ids: b, p_present: present, p_day: day || null }) : { ok: true, updated: 0 };
    setBusy(false);
    setMsg(x.ok && y.ok ? { ok: true, text: `${(x.updated ?? 0) + (y.updated ?? 0)} marked ${present ? "present" : "absent"}${day && b.length ? ` on ${oneDay(day)}` : ""}.` } : { ok: false, text: x.error ?? y.error });
    setSel([]);
    reload();
  }
  async function remove() {
    const b = pick("p");
    if (!window.confirm(`Remove ${b.length} ${b.length === 1 ? "name" : "names"} from this record?`)) return;
    const d = await rpc("record_people_remove", { p_id: r.id, p_ids: b });
    setMsg(d.ok ? { ok: true, text: `${d.removed} removed.` } : { ok: false, text: d.error });
    setSel([]);
    reload();
  }
  async function put(list: NewPerson[], present: boolean) {
    setBusy(true);
    const d = await rpc("record_people_add", { p_id: r.id, p_rows: list, p_present: present });
    setBusy(false);
    if (!d.ok) return setMsg({ ok: false, text: d.error });
    setMsg({ ok: true, text: `${d.added} added.${d.same ? ` ${d.same} ${d.same === 1 ? "was" : "were"} already on the list.` : ""}` });
    setAdd("");
    reload();
  }
  const here = rows.filter((x) => x.here).length;
  return (
    <Section n={2} title="Participants and attendance" text={rows.length ? `${rows.length} on the list, ${here} present.` : "Add the names from your attendance sheet, or only the number in the details above."} done={r.participants > 0}>
      <div className="grid grid-cols-1 gap-4">
        <div className="flex flex-wrap gap-2">
          {([["file", "Import from Excel"], ["paste", "Paste a list"], ["one", "Add one person"]] as const).map(([k, t]) => <button key={k} type="button" aria-expanded={add === k} className={`btn !min-h-10 ${add === k ? "btn-primary" : "btn-ghost"}`} onClick={() => { setAdd(add === k ? "" : k); setMsg(null); }}>{t}</button>)}
        </div>
        {add && <AddPeople key={add} how={add} busy={busy} put={put} fail={(text) => setMsg({ ok: false, text })} />}
        <Note m={msg} />
        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-mist p-3">
              <label className="flex items-center gap-2 px-1 text-sm font-semibold"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={sel.length > 0 && sel.length === hit.length} onChange={(e) => setSel(e.target.checked ? hit.map((x) => x.id) : [])} />{sel.length ? `${sel.length} selected` : "Select all"}</label>
              {many && pick("p").length > 0 && <select aria-label="Day" className="field !min-h-10 !w-auto !py-1.5" value={day} onChange={(e) => setDay(e.target.value)}><option value="">Every day</option>{r.days.map((d) => <option key={d} value={d}>{oneDay(d)}</option>)}</select>}
              <button type="button" className="btn btn-primary !min-h-10" disabled={!sel.length || busy} onClick={() => mark(true)}>Present</button>
              <button type="button" className="btn btn-ghost !min-h-10" disabled={!sel.length || busy} onClick={() => mark(false)}>Absent</button>
              {pick("p").length > 0 && pick("r").length === 0 && <button type="button" className="px-2 text-sm font-semibold text-[#8f1a11] underline underline-offset-4" onClick={remove}>Remove</button>}
              <input className="field !min-h-10 !w-full sm:!ml-auto sm:!w-56" type="search" placeholder="Find a name" aria-label="Find a name" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <ul className="max-h-[30rem] divide-y divide-line overflow-y-auto overscroll-contain rounded-2xl border border-line">
              {shown.map((x) => (
                <li key={x.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5">
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#067a2e]" checked={sel.includes(x.id)} onChange={(e) => setSel(e.target.checked ? [...sel, x.id] : sel.filter((y) => y !== x.id))} />
                    <span className="min-w-0 flex-1"><b className="font-semibold">{x.name}</b>{x.portal && <span className="ml-2 rounded-full bg-mist px-2 py-0.5 text-xs font-medium text-ink2">Registered online</span>}<span className="block truncate text-sm text-ink2">{x.sub.filter(Boolean).join(", ")}</span></span>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${x.here ? "bg-go-soft text-go-deep" : x.absent ? "bg-[#fff1ef] text-[#8f1a11]" : "bg-mist text-ink2"}`}>{x.here ? (many && !x.portal && x.days.length < r.days.length ? `${x.days.length} of ${r.days.length} days` : "Present") : x.absent ? "Absent" : "Not marked"}</span>
                  </label>
                </li>
              ))}
              {shown.length === 0 && <li className="px-4 py-5 text-ink2">Nobody on the list matches this search.</li>}
            </ul>
            {hit.length > shown.length && <button type="button" className="link justify-self-start text-sm" onClick={() => setAll(true)}>Show all {hit.length}</button>}
          </>
        )}
      </div>
    </Section>
  );
}

function AddPeople({ how, put, busy, fail }: { how: "one" | "paste" | "file"; put: (l: NewPerson[], present: boolean) => void; busy: boolean; fail: (t: string) => void }) {
  const [text, setText] = useState("");
  const [one, setOne] = useState<NewPerson>({ name: "" });
  const [rows, setRows] = useState<NewPerson[] | null>(null);
  const [present, setPresent] = useState(true);
  const list = how === "one" ? (one.name.trim().length >= 2 ? [one] : []) : how === "paste" ? peopleFromText(text) : (rows ?? []);
  async function read(file?: File) {
    if (!file) return;
    if (!/\.(xlsx|csv)$/i.test(file.name)) return fail("Choose an Excel file (.xlsx) or a CSV file.");
    try {
      const t = peopleFromTable(/\.csv$/i.test(file.name) ? parseCsv((await file.text()).replace(/^﻿/, "")) : await readFileTable(file));
      if (t.error) return fail(t.error);
      setRows(t.rows);
    } catch {
      fail("This file could not be read. Save it again as .xlsx or .csv and try once more.");
    }
  }
  function template() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿Name,Organisation,Detail,Mobile,Email\r\n"], { type: "text/csv" }));
    a.download = "GRAAS participants.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  const inp = (k: keyof NewPerson, label: string) => <label className={lbl}>{label}<input className="field" maxLength={160} value={one[k] ?? ""} onChange={(e) => setOne({ ...one, [k]: e.target.value })} /></label>;
  return (
    <form className="grid gap-4 rounded-2xl border border-line p-4 sm:p-5" onSubmit={(e) => { e.preventDefault(); if (list.length) put(list, present); }}>
      {how === "one" && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{inp("name", "Name")}{inp("organisation", "Organisation")}{inp("detail", "Class, branch or designation")}{inp("phone", "Mobile")}{inp("email", "Email")}</div>}
      {how === "paste" && <label className={lbl}>One person on each line: name, organisation, mobile or email<textarea className="field min-h-40" value={text} onChange={(e) => setText(e.target.value)} placeholder={"Asha Patil, Sample College, 9800000000\nRohan More, Sample College"} /></label>}
      {how === "file" && (
        <div className="grid grid-cols-1 gap-3">
          <label className={lbl}>Excel or CSV file with the headings Name, Organisation, Detail, Mobile and Email<input type="file" accept=".xlsx,.csv" className="field !h-auto !py-2.5" onChange={(e) => read(e.target.files?.[0])} /></label>
          <button type="button" className="link justify-self-start text-sm" onClick={template}>Download an empty list to fill in</button>
        </div>
      )}
      {how !== "one" && list.length > 0 && <p className="text-ink2"><b className="font-semibold text-ink">{list.length} {list.length === 1 ? "person" : "people"} found:</b> {list.slice(0, 4).map((p) => p.name).join(", ")}{list.length > 4 ? " and others" : ""}.</p>}
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-primary !min-h-11" disabled={!list.length || busy}>{busy ? "Adding…" : list.length > 1 ? `Add ${list.length} people` : "Add"}</button>
        <label className="flex items-center gap-2.5 text-[0.95rem] font-medium"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={present} onChange={(e) => setPresent(e.target.checked)} />They were present</label>
      </div>
    </form>
  );
}

/* ---------- photos ---------- */
function Photos({ o, reload }: { o: Opened; reload: () => void }) {
  const r = o.record, photos = o.files.filter((f) => f.kind === "photo");
  const urls = useUrls(photos.map((f) => f.path));
  const [ok, setOk] = useState(r.photo_ok);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<Say>(null);
  const input = useRef<HTMLInputElement>(null);
  async function consent(v: boolean) {
    setOk(v);
    const d = await rpc("record_save", { p_id: r.id, p: { ...formOf(o), photo_ok: v } });
    if (!d.ok) {
      setOk(!v);
      return setMsg({ ok: false, text: d.error });
    }
    reload();
  }
  async function add(list: FileList | null) {
    const files = [...(list ?? [])].slice(0, 20), bad: string[] = [];
    let done = 0;
    for (const [i, file] of files.entries()) {
      setBusy(`Adding photo ${i + 1} of ${files.length}`);
      const p = await readyPicture(file);
      if (typeof p === "string") {
        bad.push(p);
        continue;
      }
      const path = `${r.id}/photo-${Date.now()}${i}.jpg`;
      const up = await browserClient().storage.from("activity-files").upload(path, p.blob, { contentType: "image/jpeg", cacheControl: "3600" });
      const d = up.error ? { ok: false, error: `${file.name}: could not be uploaded.` } : await rpc("record_file_add", { p_id: r.id, p_kind: "photo", p_path: path, p_w: p.w, p_h: p.h });
      if (d.ok) done++;
      else {
        bad.push(d.error);
        if (!up.error) await browserClient().storage.from("activity-files").remove([path]);
      }
    }
    setBusy("");
    if (input.current) input.current.value = "";
    setMsg(bad.length ? { ok: false, text: `${done ? `${done} added. ` : ""}${bad.join(" ")}` } : { ok: true, text: `${done} ${done === 1 ? "photo" : "photos"} added. Write a short caption under each one.` });
    reload();
  }
  async function remove(f: RecFile) {
    if (!window.confirm("Remove this photo from the record?")) return;
    const d = await rpc("record_file_remove", { p_file: f.id });
    if (d.ok) await browserClient().storage.from("activity-files").remove([d.path]);
    setMsg(d.ok ? null : { ok: false, text: d.error });
    reload();
  }
  return (
    <Section n={3} title="Photos" text="Four to eight good ones are enough: the group, people at work, the trainer, the result." done={r.photos > 0}>
      <div className="grid grid-cols-1 gap-4">
        <label className="flex items-start gap-3 rounded-2xl bg-mist p-4"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#067a2e]" checked={ok} onChange={(e) => consent(e.target.checked)} /><span><b className="font-semibold">The people in these photos agreed to be shown in GRAAS documents.</b> For students under 18, the school or a parent agreed.</span></label>
        {photos.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {photos.map((f) => (
              <li key={f.id} className="grid content-start gap-2">
                <div className="relative aspect-[3/2] overflow-hidden rounded-2xl bg-mist">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {urls[f.path] && <img src={urls[f.path]} alt={f.caption ?? "Photo of the activity"} className="h-full w-full object-cover" />}
                  {f.cover && <span className="absolute left-2.5 top-2.5 rounded-full bg-ink px-2.5 py-0.5 text-xs font-semibold text-white">Main photo</span>}
                </div>
                <input className="field !min-h-10 !py-2 text-[0.95rem]" maxLength={140} defaultValue={f.caption ?? ""} placeholder="Caption" aria-label="Caption" onBlur={async (e) => { if (e.target.value.trim() !== (f.caption ?? "")) { await rpc("record_file_save", { p_file: f.id, p_caption: e.target.value }); reload(); } }} />
                <div className="flex gap-4 px-1 text-sm font-semibold">
                  {!f.cover && <button type="button" className="underline decoration-go decoration-2 underline-offset-4" onClick={async () => { await rpc("record_file_save", { p_file: f.id, p_cover: true }); reload(); }}>Make it the main photo</button>}
                  <button type="button" className="text-ink2 underline underline-offset-4" onClick={() => remove(f)}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Note m={msg} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" disabled={!ok || !!busy} onClick={() => input.current?.click()}>{busy || "Add photos"}</button>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" tabIndex={-1} aria-label="Choose photos" onChange={(e) => add(e.target.files)} />
          {!ok && <p className="text-sm text-ink2">Tick the box above first.</p>}
        </div>
      </div>
    </Section>
  );
}

/* ---------- the signed sheet ---------- */
function Sheets({ o, reload }: { o: Opened; reload: () => void }) {
  const r = o.record, files = o.files.filter((f) => f.kind === "sheet");
  const urls = useUrls(files.map((f) => f.path));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Say>(null);
  const input = useRef<HTMLInputElement>(null);
  async function add(file?: File) {
    if (!file) return;
    const pdf = file.type === "application/pdf";
    if (!pdf && !/^image\/(jpeg|png)$/.test(file.type)) return setMsg({ ok: false, text: "Choose a PDF, or a JPG or PNG picture of the sheet." });
    if (pdf && file.size > 5 * 1024 * 1024) return setMsg({ ok: false, text: "The PDF is larger than 5 MB. Scan it in a smaller size." });
    setBusy(true);
    const p = pdf ? { blob: file as Blob, w: null, h: null } : await readyPicture(file);
    if (typeof p === "string") {
      setBusy(false);
      return setMsg({ ok: false, text: p });
    }
    const path = `${r.id}/sheet-${Date.now()}.${pdf ? "pdf" : "jpg"}`;
    const up = await browserClient().storage.from("activity-files").upload(path, p.blob, { contentType: pdf ? "application/pdf" : "image/jpeg" });
    const d = up.error ? { ok: false, error: "The file could not be uploaded. Please try again." } : await rpc("record_file_add", { p_id: r.id, p_kind: "sheet", p_path: path, p_caption: file.name.slice(0, 120), p_w: p.w, p_h: p.h });
    if (!d.ok && !up.error) await browserClient().storage.from("activity-files").remove([path]);
    setBusy(false);
    if (input.current) input.current.value = "";
    setMsg(d.ok ? { ok: true, text: "The sheet is saved with this record." } : { ok: false, text: d.error });
    reload();
  }
  return (
    <Section n={4} title="Signed attendance sheet" text="Optional. A scan or photo of the paper sheet, kept as proof. It is never shown in the profile." done={files.length > 0}>
      <div className="grid grid-cols-1 gap-3">
        {files.map((f) => (
          <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
            <span className="min-w-0 truncate font-medium">{f.caption ?? "Attendance sheet"}</span>
            <span className="flex gap-4 text-sm font-semibold">
              {urls[f.path] && <a className="underline decoration-go decoration-2 underline-offset-4" href={urls[f.path]} target="_blank" rel="noopener noreferrer">Open</a>}
              <button type="button" className="text-ink2 underline underline-offset-4" onClick={async () => { if (!window.confirm("Remove this sheet?")) return; const d = await rpc("record_file_remove", { p_file: f.id }); if (d.ok) await browserClient().storage.from("activity-files").remove([d.path]); reload(); }}>Remove</button>
            </span>
          </div>
        ))}
        <Note m={msg} />
        <button type="button" className="btn btn-ghost justify-self-start" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Uploading…" : "Add a sheet"}</button>
        <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" tabIndex={-1} aria-label="Choose the attendance sheet" onChange={(e) => add(e.target.files?.[0])} />
      </div>
    </Section>
  );
}

function Remove({ id, onDone }: { id: string; onDone: () => void }) {
  const [err, setErr] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-4 px-1 text-sm">
      <button type="button" className="font-semibold text-[#8f1a11] underline underline-offset-4" onClick={async () => { if (!window.confirm("Remove this activity from the records and the profile?")) return; const d = await rpc("record_remove", { p_id: id }); if (d.ok) onDone(); else setErr(d.error); }}>Remove this activity</button>
      {err && <span role="alert" className="text-[#8f1a11]">{err}</span>}
    </div>
  );
}
