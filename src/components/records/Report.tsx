"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState, type ReactNode } from "react";
import { pu } from "@/components/member/DocKit";
import { phoneText } from "@/lib/format";
import { shortDate } from "@/lib/money";
import { MODE, dayText, oneDay, useUrls, type Opened } from "./lib";
import Paper, { COL, Facts, Figures, Text, Title, photoRows, t, tableBlocks, type Block } from "./Paper";

const Opt = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
  <label className="flex min-h-10 items-center gap-2.5 text-[0.95rem] font-medium"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={on} onChange={(e) => set(e.target.checked)} />{label}</label>
);

/** Everybody who was there: portal registrations marked present, and the names that were typed or imported. */
export function attendees(o: Opened) {
  return [
    ...o.registrations.filter((r: any) => r.status === "attended").map((r: any) => ({ name: r.name, organisation: r.organisation, detail: r.member_no, phone: r.phone, email: r.email, days: o.record.days })),
    ...o.people.filter((p) => p.days.length > 0),
  ].sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/** One activity as a finished report: details, report text, attendance, photos, list of participants, signatures. */
export default function Report({ o, foot, onClose }: { o: Opened; foot: string; onClose: () => void }) {
  const r = o.record;
  const [list, setList] = useState(true);
  const [contact, setContact] = useState(false);
  const [sign, setSign] = useState(true);
  const [pages, setPages] = useState(0);
  const photos = useMemo(() => o.files.filter((f) => f.kind === "photo"), [o.files]);
  const urls = useUrls(photos.map((f) => f.path));
  const there = useMemo(() => attendees(o), [o]);
  const { blocks, heads } = useMemo(() => {
    const heads: Record<string, ReactNode> = {}, out: Block[] = [];
    const add = (key: string, node: ReactNode, x: Partial<Block> = {}) => out.push({ key, node, ...x });
    add("top", (
      <div>
        <p className="font-medium" style={{ ...t(3.7), color: "#067a2e" }}>Activity report</p>
        <h1 className="font-semibold tracking-tight" style={{ ...t(9.6), lineHeight: 1.12, marginTop: pu(1.5), maxWidth: pu(COL - 12) }}>{r.title}</h1>
        <p style={{ ...t(4), color: "#4a515c", marginTop: pu(2.5) }}>{r.kind_label}, {dayText(r.days)}</p>
      </div>
    ));
    add("facts", <Facts items={[["Date", dayText(r.days)], ["Time", r.timing], ["Held", MODE[r.mode]], ["Duration", r.hours ? `${Number(r.hours)} ${Number(r.hours) === 1 ? "hour" : "hours"}` : null], ["Place", r.mode === "online" ? null : [r.venue, r.city, r.state].filter(Boolean).join(", ")], ["Organised by", r.organiser], ["Together with", r.partner], ["Led by", [r.trainer, r.trainer_title].filter(Boolean).join(", ")], ["For", r.audience], ["Reference", r.ref]]} />, { gap: 7 });
    const figs: [number, string][] = [[r.participants, r.participants === 1 ? "participant" : "participants"], [r.days.length > 1 ? r.days.length : 0, "days"], [r.registered > r.participants ? r.registered : 0, "registered"]];
    if (figs.some(([n]) => n > 0)) add("figs", <Figures items={figs} />, { gap: 8 });
    if (photos.length) photoRows([{ ...photos[0], url: urls[photos[0].path] }]).forEach((n, i) => add(`lead-${i}`, n, { gap: 8 }));
    if (r.summary) {
      add("st", <Title>Report</Title>, { gap: 10, keep: true });
      r.summary.split(/\n{2,}/).forEach((p, i) => add(`s-${i}`, <Text>{p}</Text>, { gap: i ? 3 : 4 }));
    }
    if (r.outcomes) {
      add("ot", <Title>Outcome</Title>, { gap: 10, keep: true });
      r.outcomes.split(/\n{2,}/).forEach((p, i) => add(`o-${i}`, <Text>{p}</Text>, { gap: i ? 3 : 4 }));
    }
    if (r.days.length > 1 && there.length) {
      add("dt", <Title>Attendance by day</Title>, { gap: 10, keep: true });
      out.push(...tableBlocks("days", [["Day", 60], ["Date", 60], ["Present", COL - 125, true]], r.days.map((d, i) => [`Day ${i + 1}`, oneDay(d), there.filter((p) => p.days.includes(d)).length]), heads));
    }
    if (photos.length > 1) {
      add("pt", <Title note={`${photos.length} on record`}>Photos</Title>, { gap: 10, keep: true });
      const rest = photos.slice(1).map((f) => ({ ...f, url: urls[f.path] }));
      for (let i = 0; i < rest.length; i += 2) add(`p-${i}`, photoRows(rest.slice(i, i + 2))[0], { gap: 4 });
    }
    if (sign) add("sign", (
      <div className="grid grid-cols-2" style={{ gap: pu(26), paddingTop: pu(22), ...t(3.2), color: "#4a515c" }}>
        {["Coordinator or trainer", "For GRAAS"].map((x) => <div key={x} style={{ borderTop: `${pu(0.35)} solid #000e21`, paddingTop: pu(2) }}><b className="block font-semibold text-[#000e21]">{x}</b>Name, signature and date</div>)}
      </div>
    ), { gap: 4 });
    if (list && there.length) {
      add("lt", <Title note={`${there.length} present`}>List of participants</Title>, { fresh: true, keep: true });
      // Only the columns that hold something, sharing the width of the page.
      const all: [string, number, (p: (typeof there)[number]) => ReactNode][] = [["Name", 5, (p) => p.name], ["Organisation", 6, (p) => p.organisation], ...(contact ? ([["Mobile", 3, (p) => p.phone && phoneText(p.phone)], ["Email", 5, (p) => p.email]] as typeof all) : ([["Detail", 4, (p) => p.detail]] as typeof all))];
      const use = all.filter(([, , get]) => there.some(get)), part = (COL - 9 - 2.5 * use.length) / use.reduce((n, [, w]) => n + w, 0);
      out.push(...tableBlocks("people", [["No.", 9, true], ...use.map(([h, w]) => [h, w * part] as [string, number])], there.map((p, i) => [i + 1, ...use.map(([, , get]) => get(p))]), heads));
    }
    return { blocks: out, heads };
  }, [r, photos, urls, there, list, contact, sign]);
  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button type="button" className="btn btn-ghost !min-h-10" onClick={onClose}>Back to the record</button>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          {there.length > 0 && <Opt on={list} set={setList} label="List of participants" />}
          {list && there.some((p) => p.phone || p.email) && <Opt on={contact} set={setContact} label="With mobile and email" />}
          <Opt on={sign} set={setSign} label="Space for signatures" />
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>Save as PDF{pages ? `, ${pages} ${pages === 1 ? "page" : "pages"}` : ""}</button>
        </div>
      </div>
      {contact && <p className="rounded-xl bg-[#fff4e5] px-4 py-3 text-[0.95rem] text-[#8a4b00] print:hidden">This copy shows mobile numbers and email addresses. Send it only to people who need them.</p>}
      <Paper blocks={blocks} heads={heads} frame={{ title: "Activity report", foot: `${foot}. Printed on ${shortDate(new Date().toISOString())}` }} name={`GRAAS report ${r.ref} ${r.title}`.replace(/[^\w\s-]/g, "").slice(0, 90)} onPages={setPages} />
    </div>
  );
}
