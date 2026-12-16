"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LogoMark } from "@/components/site/Logo";
import Loader from "@/components/site/Loader";
import { Drawing } from "@/components/member/CertKit";
import { pu } from "@/components/member/DocKit";
import Qr from "@/components/member/Qr";
import { MISSION, ORG, VISION } from "@/lib/site";
import { MODE, dayText, oneDay, placeText, rpc, useUrls, type Rec, type RecFile } from "./lib";
import Paper, { COL, Figures, Text, Title, photoRows, t, tableBlocks, type Block } from "./Paper";

type Data = { as_of: string; org: any; members: any; chapters: any[]; organisations: any[]; experts: any[]; certificates: Record<string, number>; records: (Rec & { files: RecFile[] })[] };
type Opts = { intro: string; to: string; signer: string; signerAs: string; photos: number; parts: Record<string, boolean> };
const PARTS: [string, string][] = [["about", "About GRAAS"], ["figures", "GRAAS in figures"], ["register", "List of all activities"], ["activities", "Events and training with photos"], ["chapters", "Chapters"], ["network", "Member organisations and experts"]];
const START: Opts = { intro: "", to: "", signer: "", signerAs: "", photos: 3, parts: Object.fromEntries(PARTS.map(([k]) => [k, true])) };
const KEY = "graas-profile-options";
const DOES: [string, string][] = [
  ["Learning", "Live lectures, workshops and training with engineers and faculty, quizzes, a Skill Series, and the GRAAS Robo Lab at school, engineering and professional level."],
  ["Chapters", "College chapters branch by branch, and school chapters, each with its own coordinator and online console."],
  ["Competitions", "Robot challenges, hackathons and contests between colleges and between schools."],
  ["Industry", "Companies post jobs, internships and real problems, give guest lectures and host visits."],
  ["Conference", "GRAASCON, where students, faculty and industry share what they have built."],
  ["Verification", "Every member ID, chapter and certificate carries a QR code that anyone can check at graas.org.in/verify."],
];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const now = () => new Date(Date.now() + 5.5 * 3600e3);
const span = (k: string): [string | null, string | null] => {
  const n = now(), y = n.getUTCFullYear(), fy = n.getUTCMonth() >= 3 ? y : y - 1;
  return k === "fy" ? [`${fy}-04-01`, null] : k === "lastfy" ? [`${fy - 1}-04-01`, `${fy}-03-31`] : k === "year" ? [`${y}-01-01`, null] : [null, null];
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lbl = "grid gap-1.5 text-[0.95rem] font-medium content-start";

/** The society as a document, made from its own records. Figures are counted at the moment it is opened; a part with nothing to show is left out. */
export default function GraasProfile({ toRecords }: { toRecords?: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [period, setPeriod] = useState("all");
  const [own, setOwn] = useState<[string, string]>(["", iso(now())]);
  const [o, setO] = useState<Opts>(START);
  const [pages, setPages] = useState(0);
  const [from, to] = period === "own" ? own : span(period);
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
        if (s) setO((x) => ({ ...x, ...s, to: "", parts: { ...x.parts, ...s.parts } }));
      } catch {}
    });
  }, []);
  useEffect(() => {
    let live = true;
    Promise.resolve().then(async () => {
      setBusy(true);
      const x = await rpc("graas_profile", { p_from: from || null, p_to: to || null });
      if (!live) return;
      setBusy(false);
      if (x.ok) {
        setD(x);
        setErr("");
      } else setErr(x.error);
    });
    return () => {
      live = false;
    };
  }, [from, to]);
  const set = (x: Partial<Opts>) => setO((y) => {
    const n = { ...y, ...x };
    try {
      localStorage.setItem(KEY, JSON.stringify(n));
    } catch {}
    return n;
  });
  const paths = useMemo(() => [...new Set((d?.records ?? []).flatMap((r) => r.files.slice(0, 6).map((f) => f.path)))], [d]);
  const urls = useUrls(paths);
  const heroPic = d?.records.flatMap((r) => r.files.slice(0, 1)).find((f) => !f.w || !f.h || f.w >= f.h) ?? d?.records.flatMap((r) => r.files)[0];
  const span2 = period === "all" ? "" : `${from ? oneDay(from) : "the start"} to ${oneDay(to || (d?.as_of ?? iso(now())))}`;

  const { blocks, heads } = useMemo(() => {
    const heads: Record<string, ReactNode> = {}, out: Block[] = [];
    if (!d) return { blocks: out, heads };
    const add = (key: string, node: ReactNode, x: Partial<Block> = {}) => out.push({ key, node, ...x });
    const R = d.records, c = d.certificates, m = d.members, people = R.reduce((n, r) => n + r.participants, 0);
    const contact = (
      <div className="grid items-center" style={{ gridTemplateColumns: "1fr auto", gap: pu(10), borderTop: `${pu(0.5)} solid #000e21`, paddingTop: pu(4) }}>
        <div style={{ ...t(3.4), lineHeight: 1.6 }}>
          <p className="font-semibold" style={t(4.2)}>{ORG.name}</p>
          {d.org?.address && <p>{d.org.address}</p>}
          <p>{["graas.org.in", d.org?.email, d.org?.phone].filter(Boolean).join(", ")}</p>
          {d.org?.registration_no && <p>Registration number {d.org.registration_no}</p>}
        </div>
        <Qr value="https://graas.org.in" size={110} style={{ width: pu(22), height: pu(22) }} />
      </div>
    );
    if (o.parts.about) {
      add("about", <Title>About GRAAS</Title>, { fresh: true, keep: true });
      add("lead", <Text lead>{o.intro.trim() || `The ${ORG.name} connects school and college students, teachers, professionals, institutions and industry, so that skills, projects and opportunities move between them.`}</Text>, { gap: 6 });
      add("vm", (
        <div className="grid grid-cols-2" style={{ gap: pu(8) }}>
          {[["Vision", VISION.text], ["Mission", MISSION.text.join(" ")]].map(([h, x]) => <div key={h}><h3 className="font-semibold" style={{ ...t(4.2), marginBottom: pu(1.8) }}>{h}</h3><Text>{x}</Text></div>)}
        </div>
      ), { gap: 8 });
      add("does", (
        <div>
          <h3 className="font-semibold" style={{ ...t(4.2), marginBottom: pu(1.5) }}>What GRAAS does</h3>
          <dl>{DOES.map(([h, x]) => <div key={h} className="grid" style={{ gridTemplateColumns: `${pu(34)} 1fr`, gap: pu(4), padding: `${pu(2.5)} 0`, borderTop: `${pu(0.2)} solid #d5d8de`, ...t(3.45), lineHeight: 1.5 }}><dt className="font-semibold">{h}</dt><dd style={{ color: "#28303d" }}>{x}</dd></div>)}</dl>
        </div>
      ), { gap: 9 });
      add("contact", contact, { gap: 12 });
    }
    const figs: [number, string][] = [[R.length, R.length === 1 ? "event or training held" : "events and trainings held"], [people, people === 1 ? "participant in them" : "participants in them"], [R.reduce((n, r) => n + r.days.length, 0) > R.length ? R.reduce((n, r) => n + r.days.length, 0) : 0, "days of activity"], [d.chapters.length, d.chapters.length === 1 ? "chapter" : "chapters"], [m.total, "active members"], [c.events + c.quizzes + c.learning + c.awards, "certificates issued"], [m.cities > 1 ? m.cities : 0, "cities with members"], [d.experts.length, d.experts.length === 1 ? "expert" : "experts"]];
    if (o.parts.figures && figs.some(([n]) => n > 0)) {
      add("ft", <Title note={`As on ${oneDay(d.as_of)}${span2 ? `. Activities from ${span2}` : ""}`}>GRAAS in figures</Title>, { gap: 13, keep: true });
      add("figs", <Figures items={figs} />, { gap: 7 });
      const split: [string, [string, number][]][] = [
        ["Members", [["College students", m.students], ["School students", m.school_students], ["Professionals and faculty", m.professionals], ["Institutions", m.institutions], ["Companies", m.industries]]],
        ["Activities", [["In person", R.filter((r) => r.mode === "offline").length], ["Online", R.filter((r) => r.mode === "online").length], ["In person and online", R.filter((r) => r.mode === "hybrid").length]]],
        ["Certificates", [["For events", c.events], ["For quizzes", c.quizzes], ["For Robo Lab and Skill Series", c.learning], ["Awards", c.awards]]],
      ];
      const cols = split.map(([h, l]) => [h, l.filter(([, n]) => n > 0)] as [string, [string, number][]]).filter(([, l]) => l.length > 1);
      if (cols.length) add("split", (
        <div className="grid" style={{ gridTemplateColumns: `repeat(${cols.length}, 1fr)`, gap: pu(8) }}>
          {cols.map(([h, l]) => <div key={h}><h3 className="font-semibold" style={{ ...t(3.6), paddingBottom: pu(1.5), borderBottom: `${pu(0.35)} solid #000e21` }}>{h}</h3>{l.map(([k, n]) => <p key={k} className="flex justify-between" style={{ ...t(3.25), gap: pu(3), padding: `${pu(1.6)} 0`, borderBottom: `${pu(0.2)} solid #e2e4e9` }}><span>{k}</span><b className="font-semibold tabular-nums">{n.toLocaleString("en-IN")}</b></p>)}</div>)}
        </div>
      ), { gap: 9 });
    }
    if (o.parts.register && (R.length > 1 || R.some((r) => !r.files.length && !r.summary))) {
      add("rt", <Title note={span2 || undefined}>All activities</Title>, { gap: 13, keep: true });
      out.push(...tableBlocks("reg", [["Date", 36], ["Activity", 70], ["Held at", COL - 133.5], ["Participants", 20, true]], R.map((r) => [dayText(r.days), <><b className="font-medium">{r.title}</b><span className="block" style={{ color: "#4a515c" }}>{r.kind_label}</span></>, placeText(r), r.participants || ""]), heads));
    }
    // An activity gets its own entry once it has a report or a photo. Until then it stands only in the list.
    const told = R.filter((r) => r.files.length || r.summary);
    if (o.parts.activities && told.length) {
      add("at", <Title note={span2 || undefined}>Events and training</Title>, { gap: 13, keep: true });
      told.forEach((r, i) => {
        const pics = r.files.slice(0, o.photos).map((f) => ({ ...f, url: urls[f.path] })), rows = photoRows(pics);
        add(`a-${i}`, (
          <div className="grid" style={{ gridTemplateColumns: `${pu(39)} 1fr`, gap: pu(6) }}>
            <div style={{ ...t(3.2), lineHeight: 1.5, color: "#4a515c" }}>
              <p className="font-semibold text-[#000e21]">{dayText(r.days)}</p>
              <p>{r.kind_label}, {MODE[r.mode].toLowerCase()}</p>
              {r.mode !== "online" && <p>{placeText(r)}</p>}
              {r.participants > 0 && <p style={{ marginTop: pu(2) }}><b className="block font-semibold leading-none text-[#067a2e]" style={t(7)}>{r.participants.toLocaleString("en-IN")}</b>{r.participants === 1 ? "participant" : "participants"}</p>}
            </div>
            <div>
              <h3 className="font-semibold tracking-tight" style={{ ...t(4.9), lineHeight: 1.25 }}>{r.title}</h3>
              <p style={{ ...t(3.25), color: "#4a515c", margin: `${pu(1.2)} 0 ${pu(2.2)}`, lineHeight: 1.45 }}>{cap([r.trainer && `led by ${[r.trainer, r.trainer_title].filter(Boolean).join(", ")}`, r.partner && `with ${r.partner}`, r.organiser && r.organiser !== "GRAAS" && r.organiser !== r.trainer && `organised by ${r.organiser}`, r.audience && `for ${r.audience}`].filter(Boolean).join("; "))}</p>
              {r.summary && <Text>{r.summary}</Text>}
              {r.outcomes && <div style={{ marginTop: pu(2) }}><Text><b className="font-semibold">Outcome: </b>{r.outcomes}</Text></div>}
            </div>
          </div>
        ), { gap: i ? 14 : 6, rule: i > 0, keep: rows.length > 0 });
        rows.forEach((n, j) => add(`a-${i}-${j}`, n, { gap: j ? 3 : 4.5 }));
      });
    }
    if (o.parts.chapters && d.chapters.length) {
      add("ct", <Title note={`As on ${oneDay(d.as_of)}`}>Chapters</Title>, { gap: 13, keep: true });
      out.push(...tableBlocks("chap", [["Institution", 74], ["Branch", 38], ["City", 32], ["Since", COL - 151.5]], d.chapters.map((x) => [x.institution, x.kind === "school" ? "School chapter" : x.branch, [x.city, x.state].filter(Boolean).join(", "), x.since ? oneDay(x.since) : ""]), heads));
    }
    if (o.parts.network && (d.organisations.length || d.experts.length)) {
      if (d.organisations.length) {
        add("nt", <Title>Member organisations</Title>, { gap: 13, keep: true });
        out.push(...tableBlocks("orgs", [["Name", 118], ["Membership", COL - 120.5]], d.organisations.map((x) => [x.name, x.kind === "institution" ? "Institution" : "Company"]), heads));
      }
      if (d.experts.length) {
        add("et", <Title>Experts</Title>, { gap: 13, keep: true });
        out.push(...tableBlocks("exp", [["Name", 58], ["Field and organisation", COL - 60.5]], d.experts.map((x) => [x.name, [x.headline, x.organisation].filter(Boolean).filter((v, i, l) => i === 0 || !String(l[0]).includes(v)).join(", ")]), heads));
      }
    }
    if (!o.parts.about) add("contact", contact, { gap: 14 });
    if (o.signer.trim()) add("sign", <div style={{ ...t(3.4), lineHeight: 1.5, paddingTop: pu(18) }}><div style={{ borderTop: `${pu(0.35)} solid #000e21`, paddingTop: pu(1.8), width: pu(70) }}><b className="block font-semibold">{o.signer}</b>{[o.signerAs, "GRAAS"].filter(Boolean).join(", ")}</div></div>, { gap: 6 });
    return { blocks: out, heads };
  }, [d, o, urls, span2]);

  const cover = useMemo(() => d && (
    <div className="absolute inset-0">
      <div className="absolute flex items-center" style={{ left: pu(17), top: pu(17), gap: pu(4) }}>
        <LogoMark style={{ width: pu(21), height: "auto", display: "block" }} />
        <p style={{ ...t(4.1), lineHeight: 1.25 }}><b className="block font-semibold" style={t(8.6)}>GRAAS</b>{ORG.name}</p>
      </div>
      <div className="absolute inset-x-0 overflow-hidden" style={{ top: pu(50), height: pu(136) }}>
        {heroPic && urls[heroPic.path] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={urls[heroPic.path]} alt="" className="h-full w-full object-cover" style={{ objectPosition: "50% 35%" }} />
        ) : (
          <div className="grid-faint absolute inset-0 bg-[#f5f6f8]"><Drawing art="bench" u={pu} k={1.95} left={30} bottom={18} /></div>
        )}
        <span className="absolute inset-x-0 bottom-0 bg-[#02ae3e]" style={{ height: pu(1.8) }} />
      </div>
      <div className="absolute" style={{ left: pu(17), right: pu(17), top: pu(200) }}>
        <h1 className="font-semibold tracking-tight" style={{ ...t(19), lineHeight: 1.02 }}>Profile and activities</h1>
        <p style={{ ...t(5), color: "#4a515c", marginTop: pu(4) }}>{span2 || `As on ${oneDay(d.as_of)}`}</p>
        {o.to.trim() && <p style={{ ...t(4.4), marginTop: pu(8) }}>Prepared for <b className="font-semibold">{o.to}</b></p>}
      </div>
      <p className="absolute flex justify-between" style={{ left: pu(17), right: pu(17), bottom: pu(13), ...t(3.2), color: "#4a515c" }}><span>graas.org.in</span><span>{[d.org?.email, d.org?.phone].filter(Boolean).join("   ")}</span></p>
    </div>
  ), [d, o.to, urls, heroPic, span2]);

  if (err) return <p role="alert" className="rounded-xl bg-[#fff1ef] px-4 py-3 font-medium text-[#8f1a11]">{err}</p>;
  if (!d) return <Loader size="card" label="Making the profile" />;
  const bare = d.records.filter((r) => !r.files.length || !r.summary).length;
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[20rem_minmax(0,1fr)]">
      <aside className="card grid content-start gap-5 p-5 print:hidden xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto">
        <div className="grid gap-2">
          <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={() => window.print()}>{busy ? "Updating…" : `Save as PDF${pages ? `, ${pages} pages` : ""}`}</button>
          <p className="text-sm text-ink2">Made from the records as they are now. In the print window choose Save as PDF, then send the file.</p>
        </div>
        {(bare > 0 || d.records.length === 0) && (
          <div className="rounded-xl bg-[#fff4e5] px-4 py-3 text-[0.95rem] text-[#8a4b00]">
            {d.records.length === 0 ? "No activity is on record for this period yet, so the pages with events and photos are left out." : `${bare} of ${d.records.length} activities still ${bare === 1 ? "needs" : "need"} photos or a report.`}
            {toRecords && <button type="button" className="mt-1.5 block font-semibold underline underline-offset-4" onClick={toRecords}>Open the activity records</button>}
          </div>
        )}
        <label className={lbl}>Period of the activities
          <select className="field" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="all">From the beginning</option><option value="fy">This financial year</option><option value="lastfy">Last financial year</option><option value="year">This calendar year</option><option value="own">Choose the dates</option></select>
        </label>
        {period === "own" && <div className="grid grid-cols-2 gap-3"><label className={lbl}>From<input type="date" className="field" value={own[0]} onChange={(e) => setOwn([e.target.value, own[1]])} /></label><label className={lbl}>To<input type="date" className="field" value={own[1]} onChange={(e) => setOwn([own[0], e.target.value])} /></label></div>}
        <label className={lbl}>Prepared for (optional)<input className="field" maxLength={90} value={o.to} onChange={(e) => set({ to: e.target.value })} placeholder="Company or college" /></label>
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-[0.95rem] font-medium">What to include</legend>
          {PARTS.map(([k, x]) => <label key={k} className="flex min-h-9 items-center gap-2.5 text-[0.95rem]"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={o.parts[k]} onChange={(e) => set({ parts: { ...o.parts, [k]: e.target.checked } })} />{x}</label>)}
        </fieldset>
        <label className={lbl}>Photos for each activity<select className="field" value={o.photos} onChange={(e) => set({ photos: Number(e.target.value) })}><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={6}>Up to 6</option></select></label>
        <label className={lbl}>First paragraph (optional)<textarea className="field min-h-24" maxLength={500} value={o.intro} onChange={(e) => set({ intro: e.target.value })} placeholder="Leave empty to use the text from the website" /></label>
        <div className="grid grid-cols-1 gap-3"><label className={lbl}>Signed by (optional)<input className="field" maxLength={80} value={o.signer} onChange={(e) => set({ signer: e.target.value })} /></label>{o.signer && <label className={lbl}>Their position<input className="field" maxLength={80} value={o.signerAs} onChange={(e) => set({ signerAs: e.target.value })} /></label>}</div>
      </aside>
      <Paper blocks={blocks} heads={heads} cover={cover} busy={busy} frame={{ title: "Profile and activities", foot: ["graas.org.in", d.org?.email, d.org?.phone].filter(Boolean).join(", ") }} name={`GRAAS Profile ${oneDay(d.as_of)}`} onPages={setPages} />
    </div>
  );
}
