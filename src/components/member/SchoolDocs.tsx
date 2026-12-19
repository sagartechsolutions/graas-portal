"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { CSSProperties, ReactNode } from "react";
import { phoneText } from "@/lib/format";
import { shortDate } from "@/lib/money";
import { CardShell, INK, Lockup, Portrait, Seal, cu, mu, pu, useDoc, type DocProps } from "./DocKit";
import Qr from "./Qr";

/*
 * School students' own documents (16 Dec 2026, Sagar: "for school students the membership certificate and other
 * certificates should be a different format"; later the same day: no dark areas, outlines only, because dark colour is
 * costly to print). A different family from the formal set, drawn in lines on white: a wave of green, amber and navy
 * lines beside the student's round photo, a friendly robot in the same line art, and the member type "School Student"
 * stated on every document. Everything sits inside the 8 mm an ordinary printer cannot reach. Same rules as the formal set: the official logo unchanged, no signatures, a QR that verifies at
 * graas.org.in, container units so each one prints at true size on A4 (or card size).
 */

const GO = "#02ae3e";
const DEEP = "#067a2e";
const SUN = "#ffc53d"; // the one accent that belongs only to the school set
const FINE = "#c9ced6"; // light lines: frames, tracks, contours

/** A friendly robot waving hello. `flag` puts a small pennant in its other hand. */
function Buddy({ style, line = INK, flag = true }: { style?: CSSProperties; line?: string; flag?: boolean }) {
  const s = { stroke: line, strokeWidth: 4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  return (
    <svg viewBox="0 0 240 262" style={style} aria-hidden="true">
      {/* antenna */}
      <path d="M120 44V26" {...s} fill="none" />
      <circle cx="120" cy="17" r="9" fill={GO} {...s} />
      {/* ears */}
      <rect x="54" y="68" width="14" height="30" rx="6" fill={SUN} {...s} />
      <rect x="172" y="68" width="14" height="30" rx="6" fill={SUN} {...s} />
      {/* head and face */}
      <rect x="66" y="44" width="108" height="80" rx="24" fill="#fff" {...s} />
      <rect x="79" y="59" width="82" height="50" rx="16" fill="#fff" stroke={line} strokeWidth="3" />
      <circle cx="102" cy="79" r="7.5" fill={GO} stroke={line} strokeWidth="2.6" />
      <circle cx="138" cy="79" r="7.5" fill={GO} stroke={line} strokeWidth="2.6" />
      <circle cx="104.2" cy="76.8" r="2.2" fill="#fff" />
      <circle cx="140.2" cy="76.8" r="2.2" fill="#fff" />
      <path d="M109 94c6 6 16 6 22 0" fill="none" stroke={line} strokeWidth="3.6" strokeLinecap="round" />
      {/* neck */}
      <rect x="106" y="124" width="28" height="12" fill="#fff" {...s} />
      {/* waving arm */}
      <path d="M174 158c18-4 30-18 33-38" fill="none" {...s} strokeWidth={15} />
      <path d="M174 158c18-4 30-18 33-38" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      <path d="M198 116a12 12 0 1 1 20 1" fill="none" {...s} strokeWidth={7} />
      {/* other arm, with the pennant */}
      <path d="M66 158c-16 4-24 16-26 34" fill="none" {...s} strokeWidth={15} />
      <path d="M66 158c-16 4-24 16-26 34" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      {flag && (
        <>
          <path d="M39 214V132" fill="none" {...s} />
          <path d="M39 134 4 146l35 13Z" fill={GO} {...s} strokeWidth={3.5} />
        </>
      )}
      <circle cx="39" cy="197" r="9" fill="#fff" {...s} />
      {/* body */}
      <rect x="66" y="136" width="108" height="76" rx="20" fill="#fff" {...s} />
      <rect x="84" y="152" width="50" height="34" rx="9" fill="#fff" stroke={line} strokeWidth="3" />
      <path d="M92 175l9-11 9 7 14-13" fill="none" stroke={DEEP} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="151" cy="158" r="5" fill={SUN} stroke={line} strokeWidth="2.6" />
      <circle cx="151" cy="174" r="5" fill={GO} stroke={line} strokeWidth="2.6" />
      <path d="M86 198h66" stroke="#b7babf" strokeWidth="4" strokeLinecap="round" />
      {/* base and wheels */}
      <path d="M82 212h76l10 18H72Z" fill="#fff" {...s} />
      <circle cx="90" cy="236" r="18" fill="#fff" {...s} strokeWidth={5} />
      <circle cx="90" cy="236" r="6" fill="#fff" stroke={line} strokeWidth="3" />
      <circle cx="150" cy="236" r="18" fill="#fff" {...s} strokeWidth={5} />
      <circle cx="150" cy="236" r="6" fill="#fff" stroke={line} strokeWidth="3" />
    </svg>
  );
}

/** Toothed wheel outline, for the quiet background. */
function gearD(cx: number, cy: number, r: number, teeth: number, h: number) {
  const n = teeth * 4;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, rr = i % 4 < 2 ? r + h : r;
    d += (i ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(2) + " " + (cy + rr * Math.sin(a)).toFixed(2);
  }
  return d + "Z";
}

/** Circuit tracks on the photo side: straight runs with one bend and a pad at the end. */
const TRACKS = ["M16 202v-22l8-8v-16", "M26 202v-11l7-7v-17", "M62 202v-19l7-7v-18", "M52 202v-9l6-6v-15", "M41 202v-17", "M16 8v9M23 8v5M66 8v5M73 8v10"];
const PADS: [number, number][] = [[24, 154], [33, 165], [69, 156.5], [58, 170.5], [41, 183], [16, 19], [23, 15], [66, 15], [73, 20]];

/** The wave down the sheet. `dx` moves it sideways and `k` flattens it, so copies of it fan out like contour lines. */
const wave = (x: number, dx: number, k = 1) =>
  `M${[[0, 0], [12, 48], [-11, 92], [0, 132], [8, 162], [-3, 188], [3, 210]].map(([a, y], i) => `${i === 1 ? "C" : ""}${(x + dx + a * k).toFixed(2)} ${y}`).join(" ")}`;
/** The same wave lying across the top of an upright sheet. */
const crest = (y: number, dy: number, k = 1) =>
  `M${[[0, 7], [30, -1], [56, 8], [96, -2], [132, -11], [168, 14], [210, 0]].map(([x, b], i) => `${i === 1 ? "C" : ""}${x} ${(y + dy + b * k).toFixed(2)}`).join(" ")}`;

/* ---------- the landscape sheet shared by the membership and participation certificates ---------- */

function Photo({ url, name, u, size }: { url: string | null; name: string; u: (n: number) => string; size: number }) {
  return (
    <div className="relative" style={{ width: u(size), height: u(size) }}>
      {/* an orbit with three small stops, then a green line, then the photo */}
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <circle cx="50" cy="50" r="48" fill="none" stroke={FINE} strokeWidth="0.9" strokeDasharray="1.6 2.6" strokeLinecap="round" />
        <circle cx="50" cy="50" r="43" fill="#fff" stroke={GO} strokeWidth="2.2" />
        {([[-52, GO], [28, SUN], [158, INK]] as [number, string][]).map(([a, c]) => (
          <circle key={a} cx={50 + 48 * Math.cos((a * Math.PI) / 180)} cy={50 + 48 * Math.sin((a * Math.PI) / 180)} r="2.6" fill="#fff" stroke={c} strokeWidth="1.6" />
        ))}
      </svg>
      <Portrait url={url} name={name} org={false} style={{ position: "absolute", inset: "10%", borderRadius: "50%", fontSize: u(size * 0.3) }} />
    </div>
  );
}

/** The member type, as an outlined label. */
function TypePill({ u, size, style }: { u: (n: number) => string; size: number; style?: CSSProperties }) {
  return (
    <p className="relative rounded-full bg-white font-bold" style={{ border: `${u(size * 0.19)} solid ${SUN}`, color: INK, fontSize: u(size), padding: `${u(size * 0.28)} ${u(size * 1.3)}`, ...style }}>
      School Student
    </p>
  );
}

function Fact({ u, label, children, grow = 1 }: { u: (n: number) => string; label: string; children: ReactNode; grow?: number }) {
  // Long school names get smaller letters instead of being cut.
  const size = typeof children === "string" && children.length > 110 ? 2.9 : typeof children === "string" && children.length > 62 ? 3.25 : 3.9;
  return (
    <div className="min-w-0 bg-white text-left" style={{ flex: `${grow} 1 0`, border: `${u(0.35)} solid ${FINE}`, borderRadius: u(2.4), padding: `${u(2.3)} ${u(3.4)}` }}>
      <p style={{ fontSize: u(2.7), color: "#5a616b" }}>{label}</p>
      <p className="font-semibold" style={{ fontSize: u(size), lineHeight: 1.2, marginTop: u(0.6), display: "-webkit-box", WebkitLineClamp: size < 3.9 ? 3 : 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
        {children}
      </p>
    </div>
  );
}

function Landscape({ photo, name, title, line, facts, panel, seal, issued, url, verify }: { photo: string | null; name: string; title: string; line: ReactNode; facts: ReactNode; panel: [string, string][]; seal: string; issued: string; url: string; verify: string }) {
  return (
    <div className="overflow-x-auto pb-2">
      {/* Only while the certificate is on screen: print it on A4 landscape, edge to edge. */}
      <style>{"@media print { @page { size: A4 landscape; margin: 0; } }"}</style>
      <div className="print-area print-cert min-w-[720px]" data-pdf={`GRAAS ${title} ${name}`}>
        <div style={{ containerType: "inline-size" }}>
          <div className="cert-sheet relative aspect-[297/210] w-full overflow-hidden bg-white text-ink shadow-[var(--shadow-card)] ring-1 ring-line">
            <svg viewBox="0 0 297 210" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              <defs>
                <clipPath id={`${seal}-frame`}>
                  <rect x="8" y="8" width="281" height="194" rx="7" />
                </clipPath>
              </defs>
              <g clipPath={`url(#${seal}-frame)`} fill="none">
                {/* quiet gears rolling along the foot of the frame, clear of every word */}
                <g stroke="#d9dde3" strokeWidth="0.6">
                  <path d={gearD(157, 203, 11, 12, 2.6)} />
                  <circle cx="157" cy="203" r="5" />
                  <path d={gearD(222, 203.5, 9, 10, 2.3)} />
                  <circle cx="222" cy="203.5" r="4" />
                </g>
                {/* circuit tracks beside the photo */}
                <g stroke={FINE} strokeWidth="0.45" strokeLinejoin="round">
                  {TRACKS.map((d) => (
                    <path key={d} d={d} />
                  ))}
                </g>
                {PADS.map(([x, y], i) => (
                  <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" fill="#fff" stroke={[GO, SUN, "#8e919a"][i % 3]} strokeWidth="0.7" />
                ))}
                {/* the wave: fine contours, then navy, green and amber lines */}
                <g stroke={FINE} strokeWidth="0.25">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <path key={i} d={wave(84, -i * 1.15, 1 - i * 0.17)} />
                  ))}
                </g>
                <path d={wave(84, 0)} stroke={INK} strokeWidth="0.5" />
                <path d={wave(84, 2.6)} stroke={GO} strokeWidth="1.6" />
                <path d={wave(84, 5.2)} stroke={SUN} strokeWidth="1" />
              </g>
              {/* the frame, with green corners */}
              <rect x="8" y="8" width="281" height="194" rx="7" fill="none" stroke={INK} strokeWidth="0.45" />
              <path d="M8 34V15a7 7 0 0 1 7-7H34M263 8h19a7 7 0 0 1 7 7v19M289 176v19a7 7 0 0 1-7 7h-19M34 202H15a7 7 0 0 1-7-7v-19" fill="none" stroke={GO} strokeWidth="1.3" strokeLinecap="round" />
            </svg>

            {/* panel: logo, photo, type and numbers, robot */}
            <div className="absolute flex flex-col items-center text-center" style={{ left: mu(8), top: 0, width: mu(74), height: "100%", paddingTop: mu(25) }}>
              <Lockup u={mu} scale={1.16} />
              <div style={{ marginTop: mu(7) }}>
                <Photo url={photo} name={name} u={mu} size={52} />
              </div>
              <TypePill u={mu} size={3.7} style={{ marginTop: mu(4) }} />
              <dl style={{ marginTop: mu(5), display: "grid", gap: mu(2) }}>
                {panel.map(([k, v]) => (
                  <div key={k}>
                    <dt style={{ fontSize: mu(2.45), color: "#5a616b" }}>{k}</dt>
                    <dd className="readout font-medium" style={{ fontSize: mu(3.6) }}>
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* the statement */}
            <div className="absolute text-center" style={{ left: mu(100), right: mu(15), top: mu(20) }}>
              <p className="font-semibold" style={{ fontSize: mu(3.8), color: DEEP, letterSpacing: "0.02em" }}>
                Global Robotics And Automation Society
              </p>
              <h2 className="font-bold tracking-[-0.02em]" style={{ fontSize: mu(13.6), lineHeight: 1.04, marginTop: mu(3.4) }}>
                {title}
              </h2>
              <div className="flex items-center justify-center" style={{ gap: mu(1.6), marginTop: mu(5) }}>
                {[GO, SUN, INK].map((c, i) => (
                  <span key={c} style={{ width: mu(i === 0 ? 20 : i === 1 ? 7 : 3), height: mu(1.3), borderRadius: mu(1), background: c }} />
                ))}
              </div>
              <p className="text-ink2" style={{ fontSize: mu(4.9), marginTop: mu(8.5) }}>
                This certificate is proudly given to
              </p>
              <p className="font-bold tracking-[-0.015em]" style={{ fontSize: mu(name.length > 32 ? 9 : name.length > 24 ? 11 : 13.6), lineHeight: 1.1, marginTop: mu(3), color: DEEP }}>
                {name}
              </p>
              <div className="mx-auto text-ink2" style={{ fontSize: mu(4.7), lineHeight: 1.5, marginTop: mu(4.6), maxWidth: mu(174), textWrap: "balance" }}>
                {line}
              </div>
              <div className="flex" style={{ gap: mu(3), marginTop: mu(8) }}>
                {facts}
              </div>
            </div>

            {/* robot, seal and check */}
            <div className="absolute flex items-end justify-between" style={{ left: mu(101), right: mu(17), bottom: mu(15.5) }}>
              <Buddy style={{ width: mu(45), display: "block" }} />
              <div className="text-center">
                <Seal id={seal} style={{ width: mu(33), height: mu(33), display: "block", margin: "0 auto" }} />
                <p className="text-slate7" style={{ fontSize: mu(2.4), marginTop: mu(1.2) }}>
                  {issued}
                </p>
              </div>
              <div className="text-center">
                <Qr value={url} size={240} style={{ width: mu(26), height: mu(26), display: "block", margin: "0 auto", border: `${mu(0.3)} solid #d9dde3`, borderRadius: mu(1.6), padding: mu(1) }} />
                <p className="text-slate7" style={{ fontSize: mu(2.4), marginTop: mu(1.2), lineHeight: 1.3 }}>
                  {verify}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SchoolCertificate(props: DocProps) {
  const { m, p, title, url, photo } = useDoc(props);
  return (
    <Landscape
      photo={photo}
      name={title}
      title="Certificate of Membership"
      line={
        <>
          as a <b className="whitespace-nowrap font-semibold text-ink">School Student Member</b> of GRAAS, to build, code and explore robots with friends and teachers.
        </>
      }
      facts={
        <>
          <Fact u={mu} label="Member type" grow={1.05}>
            School Student
          </Fact>
          <Fact u={mu} label="Class" grow={0.7}>
            {p.study_year ?? "School"}
          </Fact>
          <Fact u={mu} label="School" grow={2.2}>
            {[p.organisation ?? m.organisation, p.city].filter(Boolean).join(", ")}
          </Fact>
        </>
      }
      panel={[
        ["Membership number", m.member_no],
        ["Valid from", shortDate(m.starts_on)],
        ["Valid until", m.ends_on ? shortDate(m.ends_on) : "No end date"],
      ]}
      seal={`seal-school-${m.id}`}
      issued={`Issued ${shortDate(m.activated_at ?? m.starts_on)}, digitally`}
      url={url}
      verify="Scan to verify, or visit graas.org.in/verify"
    />
  );
}

/** For events: the same family, with what the student took part in. */
export function SchoolParticipation({ name, memberNo, e, certNo, day, url, photo, regId, study }: { name: string; memberNo?: string | null; e: any; certNo: string; day: string; url: string; photo: string | null; regId: string; study: { study_year?: string | null; organisation?: string | null } }) {
  const place = e.mode === "online" ? "online" : `at ${[e.venue, e.city].filter(Boolean).join(", ")}`;
  return (
    <Landscape
      photo={photo}
      name={name}
      title="Certificate of Participation"
      line={
        <>
          for taking part in the {String(e.kind_label ?? "event").toLowerCase()} <b className="font-semibold text-ink">{e.title}</b>, held {place} on <b className="font-semibold text-ink">{day}</b>
          {e.host?.name && e.host.name !== "GRAAS" ? `, organised by ${e.host.name} with GRAAS` : ", organised by GRAAS"}.
        </>
      }
      facts={
        <>
          <Fact u={mu} label="Member type" grow={1.05}>
            School Student
          </Fact>
          {study.study_year && (
            <Fact u={mu} label="Class" grow={0.7}>
              {study.study_year}
            </Fact>
          )}
          <Fact u={mu} label="School" grow={2.2}>
            {study.organisation ?? "—"}
          </Fact>
        </>
      }
      panel={[["Certificate number", certNo], ...(memberNo ? ([["Membership number", memberNo]] as [string, string][]) : []), ...(e.speaker_name ? ([[e.kind === "competition" ? "Judge" : "Speaker", e.speaker_name]] as [string, string][]) : [])]}
      seal={`seal-school-pc-${regId}`}
      issued="Issued digitally"
      url={url}
      verify="Scan to verify, or visit graas.org.in/verify"
    />
  );
}

/** For the GRAAS Robo Lab: everyone who completes the five series gets it. No marks are printed: nobody fails. */
export function LabCertificate({ lab, ...props }: DocProps & { lab: { certificate_no: string | null; completed_at: string | null } }) {
  const { m, p, title, url, photo } = useDoc(props);
  const on = lab.completed_at ? new Date(lab.completed_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : null;
  return (
    <Landscape
      photo={photo}
      name={title}
      title="Certificate of Participation"
      line={
        <>
          for completing all five series of the <b className="whitespace-nowrap font-semibold text-ink">GRAAS Robo Lab</b>: building a robot, sensors, circuits, coding and the robot arm.
        </>
      }
      facts={
        <>
          <Fact u={mu} label="Member type" grow={1.05}>
            School Student
          </Fact>
          <Fact u={mu} label="Class" grow={0.7}>
            {p.study_year ?? "School"}
          </Fact>
          <Fact u={mu} label="School" grow={2.2}>
            {[p.organisation ?? m.organisation, p.city].filter(Boolean).join(", ")}
          </Fact>
        </>
      }
      panel={[
        ["Certificate number", lab.certificate_no ?? ""],
        ["Membership number", m.member_no],
        ["Completed on", on ? shortDate(on) : ""],
      ]}
      seal={`seal-school-lab-${m.id}`}
      issued="Issued digitally"
      url={url}
      verify="Scan to verify, or visit graas.org.in/verify"
    />
  );
}

/* ---------- pledge certificate, A4 portrait ---------- */

export function SchoolPledge(props: DocProps & { pledge: { title: string; intro: string; points: string[] } }) {
  const { m, p, title, url, photo } = useDoc(props);
  const pledged = p.pledged_at ? String(p.pledged_at).slice(0, 10) : m.starts_on;
  const pts = props.pledge.points;
  const tight = pts.join(" ").length > 640 || pts.length > 7;
  const cell = { fontSize: pu(2.35), color: "#5a616b" } as const;
  return (
    <div className="overflow-x-auto pb-2">
      <style>{"@media print { @page { size: A4 portrait; margin: 0; } }"}</style>
      <div className="print-area print-cert-p mx-auto min-w-[560px] max-w-[820px]" data-pdf={`GRAAS pledge certificate ${title}`}>
        <div style={{ containerType: "inline-size" }}>
          <div className="cert-sheet relative aspect-[210/297] w-full overflow-hidden bg-white text-ink shadow-[var(--shadow-card)] ring-1 ring-line">
            <svg viewBox="0 0 210 297" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              <defs>
                <clipPath id={`pledge-frame-${m.id}`}>
                  <rect x="8" y="8" width="194" height="281" rx="7" />
                </clipPath>
              </defs>
              <g clipPath={`url(#pledge-frame-${m.id})`} fill="none">
                <g stroke="#d9dde3" strokeWidth="0.6">
                  <path d={gearD(185, 101, 10, 12, 2.6)} />
                  <circle cx="185" cy="101" r="4.6" />
                  <path d={gearD(80, 290, 12, 12, 3)} />
                  <circle cx="80" cy="290" r="5.5" />
                </g>
                <g stroke={FINE} strokeWidth="0.45" strokeLinejoin="round">
                  <path d="M104 8v6l8 8h13M116 8v4l5 5h9M8 63h22l5-5h12M202 18h-9M202 26h-6M108 62h12l6-6h10" />
                </g>
                {([[126.5, 22], [131.5, 17], [48.5, 58], [191.5, 18], [194.5, 26], [137.5, 56]] as [number, number][]).map(([x, y], i) => (
                  <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" fill="#fff" stroke={[GO, SUN, "#8e919a"][i % 3]} strokeWidth="0.7" />
                ))}
                <g stroke={FINE} strokeWidth="0.25">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <path key={i} d={crest(72, -i * 1.1, 1 - i * 0.18)} />
                  ))}
                </g>
                <path d={crest(72, 0)} stroke={INK} strokeWidth="0.5" />
                <path d={crest(72, 2.6)} stroke={GO} strokeWidth="1.6" />
                <path d={crest(72, 5.2)} stroke={SUN} strokeWidth="1" />
              </g>
              <rect x="8" y="8" width="194" height="281" rx="7" fill="none" stroke={INK} strokeWidth="0.45" />
              <path d="M8 34V15a7 7 0 0 1 7-7H34M176 8h19a7 7 0 0 1 7 7v19M202 263v19a7 7 0 0 1-7 7h-19M34 289H15a7 7 0 0 1-7-7v-19" fill="none" stroke={GO} strokeWidth="1.3" strokeLinecap="round" />
            </svg>

            {/* header: logo, numbers, photo */}
            <div className="absolute" style={{ left: pu(17), top: pu(19) }}>
              <Lockup u={pu} scale={1.25} />
              <div className="flex" style={{ gap: pu(8), marginTop: pu(7) }}>
                <div>
                  <p style={cell}>Membership number</p>
                  <p className="readout font-medium" style={{ fontSize: pu(3.4) }}>
                    {m.member_no}
                  </p>
                </div>
                <div>
                  <p style={cell}>Valid until</p>
                  <p className="readout font-medium" style={{ fontSize: pu(3.4) }}>
                    {m.ends_on ? shortDate(m.ends_on) : "No end date"}
                  </p>
                </div>
              </div>
            </div>
            <div className="absolute flex flex-col items-center" style={{ right: pu(18), top: pu(15) }}>
              <Photo url={photo} name={title} u={pu} size={47} />
              <TypePill u={pu} size={3.1} style={{ marginTop: pu(-4.2) }} />
            </div>

            {/* title and statement */}
            <div className="absolute" style={{ left: pu(17), right: pu(17), top: pu(91) }}>
              <p className="font-semibold" style={{ fontSize: pu(3), color: DEEP }}>
                Pledge and membership confirmation
              </p>
              <h2 className="font-bold tracking-[-0.02em]" style={{ fontSize: pu(11), lineHeight: 1.02, marginTop: pu(1.4) }}>
                Certificate of Pledge
              </h2>
              <p className="font-bold" style={{ fontSize: pu(title.length > 30 ? 6.8 : 8.6), color: DEEP, lineHeight: 1.1, marginTop: pu(5.5) }}>
                {title}
              </p>
              <p className="text-ink2" style={{ fontSize: pu(3.9), lineHeight: 1.5, marginTop: pu(2.4) }}>
                {[p.study_year, p.organisation ?? m.organisation].filter(Boolean).join(", ")}
                {p.study_year || p.organisation ? ". " : ""}A <b className="font-semibold text-ink">School Student Member</b> of the Global Robotics And Automation Society, who took the GRAAS Member Pledge on <b className="font-semibold text-ink">{shortDate(pledged)}</b>.
              </p>
            </div>

            {/* the pledge */}
            <div className="absolute" style={{ left: pu(17), right: pu(17), top: pu(146), border: `${pu(0.45)} solid ${FINE}`, background: "#fff", borderRadius: pu(4), padding: `${pu(5)} ${pu(6.5)} ${pu(5.5)}` }}>
              <p className="font-semibold" style={{ fontSize: pu(4) }}>
                {props.pledge.intro}
              </p>
              <ol style={{ marginTop: pu(3.2), display: "grid", gap: pu(tight ? 2 : 3.1) }}>
                {pts.map((x, i) => (
                  <li key={x} className="flex items-start" style={{ gap: pu(3), fontSize: pu(tight ? 3.2 : 3.65), lineHeight: 1.4 }}>
                    <span className="readout flex shrink-0 items-center justify-center rounded-full font-semibold" style={{ width: pu(5.4), height: pu(5.4), fontSize: pu(2.7), border: `${pu(0.5)} solid ${i % 2 ? SUN : GO}`, background: "#fff", color: INK, marginTop: pu(-0.4) }}>
                      {i + 1}
                    </span>
                    <span className="text-ink2">
                      <b className="font-semibold text-ink">{x.split(" ")[0]}</b> {x.split(" ").slice(1).join(" ")}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {/* robot, seal, check */}
            <div className="absolute flex items-end justify-between" style={{ left: pu(18), right: pu(18), bottom: pu(14) }}>
              <Buddy style={{ width: pu(38), display: "block" }} />
              <div className="text-center">
                <Seal id={`seal-school-pledge-${m.id}`} style={{ width: pu(28), height: pu(28), display: "block", margin: "0 auto" }} />
                <p className="text-slate7" style={{ fontSize: pu(2.2), marginTop: pu(1) }}>
                  Issued digitally by GRAAS
                </p>
              </div>
              <div className="text-center">
                <Qr value={url} size={220} style={{ width: pu(23), height: pu(23), display: "block", margin: "0 auto", border: `${pu(0.3)} solid #d9dde3`, borderRadius: pu(1.4), padding: pu(0.9) }} />
                <p className="text-slate7" style={{ fontSize: pu(2.2), marginTop: pu(1), lineHeight: 1.3 }}>
                  Scan to verify
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- ID card, 85.6 x 54 mm ---------- */

const cardWave = (dx: number, k = 1) =>
  `M${[[0, 0], [4.5, 14], [-3.5, 26], [0.5, 38], [2.5, 45], [-0.5, 50], [1, 54]].map(([a, y], i) => `${i === 1 ? "C" : ""}${(29 + dx + a * k).toFixed(2)} ${y}`).join(" ")}`;
const cardCrest = (dy: number) => `M0 ${46.5 + dy}C20 ${43 + dy} 34 ${49 + dy} 52 ${46 + dy} 66 ${43.5 + dy} 76 ${47 + dy} 85.6 ${44.5 + dy}`;

export function SchoolIdFront(props: DocProps) {
  const { m, p, title, photo } = useDoc(props);
  const school = p.organisation ?? m.organisation ?? "";
  const k = { fontSize: cu(1.6), color: "#5a616b" } as const;
  return (
    <CardShell>
      <svg viewBox="0 0 85.6 54" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <g fill="none">
          <g stroke={FINE} strokeWidth="0.22">
            <path d="M3.5 0v5l2.5 2.5v2.5M8 0v3l2 2M25 0v4l-2.5 2.5v2M4 54v-5l2.5-2.5v-2.5M23 54v-3.5l2.5-2.5v-3" />
            <path d={gearD(80, 4, 8, 12, 1.8)} stroke="#e6e9ed" strokeWidth="0.3" />
          </g>
          <g stroke={FINE} strokeWidth="0.12">
            {[1, 2, 3, 4].map((i) => (
              <path key={i} d={cardWave(-i * 0.45, 1 - i * 0.2)} />
            ))}
          </g>
          <path d={cardWave(0)} stroke={INK} strokeWidth="0.25" />
          <path d={cardWave(1.1)} stroke={GO} strokeWidth="0.75" />
          <path d={cardWave(2.2)} stroke={SUN} strokeWidth="0.5" />
        </g>
      </svg>
      <div className="absolute flex flex-col items-center text-center" style={{ left: 0, top: 0, width: cu(28.5), height: "100%", paddingTop: cu(8) }}>
        <Photo url={photo} name={title} u={cu} size={23.5} />
        <TypePill u={cu} size={1.85} style={{ marginTop: cu(1.6) }} />
        <p className="readout font-medium" style={{ fontSize: cu(1.95), marginTop: cu(2.2) }}>
          {m.member_no}
        </p>
      </div>
      <div className="absolute" style={{ left: cu(36), right: cu(4), top: cu(4) }}>
        <Lockup u={cu} scale={0.58} />
        <p className="font-bold tracking-[-0.015em]" style={{ fontSize: cu(title.length > 38 ? 2.7 : title.length > 24 ? 3.3 : 4), lineHeight: 1.12, marginTop: cu(4.2), display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
          {title}
        </p>
        <dl style={{ marginTop: cu(2.4), display: "grid", gap: cu(1.5) }}>
          <div>
            <dt style={k}>School</dt>
            <dd className="font-semibold" style={{ fontSize: cu(school.length > 56 ? 1.8 : 2.15), lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
              {school || "—"}
            </dd>
          </div>
          <div className="flex" style={{ gap: cu(6) }}>
            <div>
              <dt style={k}>Class</dt>
              <dd className="font-semibold" style={{ fontSize: cu(2.15) }}>
                {p.study_year ?? "—"}
              </dd>
            </div>
            <div>
              <dt style={k}>Valid until</dt>
              <dd className="readout font-medium" style={{ fontSize: cu(2.15) }}>
                {m.ends_on ? shortDate(m.ends_on) : "No end date"}
              </dd>
            </div>
          </div>
        </dl>
      </div>
      <Buddy flag={false} style={{ position: "absolute", right: cu(2.6), bottom: cu(2), width: cu(11.5) }} />
    </CardShell>
  );
}

export function SchoolIdBack(props: DocProps) {
  const { m, p, url } = useDoc(props);
  const contact = props.org?.email || "connect@graas.org.in";
  const guardian = p.guardian_name && p.guardian_phone;
  const k = { fontSize: cu(1.6), color: "#5a616b" } as const;
  return (
    <CardShell>
      <svg viewBox="0 0 85.6 54" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <g fill="none">
          <path d={cardCrest(-2.2)} stroke={SUN} strokeWidth="0.5" />
          <path d={cardCrest(-1.1)} stroke={GO} strokeWidth="0.75" />
          <path d={cardCrest(0)} stroke={INK} strokeWidth="0.25" />
        </g>
      </svg>
      <div className="absolute" style={{ left: cu(4.5), top: cu(4.5), width: cu(24), height: cu(24), border: `${cu(0.3)} solid #d9dde3`, borderRadius: cu(1.6), padding: cu(1) }}>
        <Qr value={url} size={200} style={{ width: "100%", height: "100%", display: "block" }} />
      </div>
      <div className="absolute" style={{ left: cu(32), right: cu(4.5), top: cu(4.2) }}>
        <p className="font-bold" style={{ fontSize: cu(2.7), lineHeight: 1.2 }}>
          Scan to check this card
        </p>
        <p className="text-ink2" style={{ fontSize: cu(1.75), marginTop: cu(0.5) }}>
          or visit graas.org.in/verify
        </p>
        <p className="readout font-medium" style={{ fontSize: cu(2.9), marginTop: cu(1.3), lineHeight: 1.2 }}>
          {m.member_no}
        </p>
        <dl style={{ marginTop: cu(1.5), display: "grid", gap: cu(0.9), lineHeight: 1.25 }}>
          {guardian && (
            <div>
              <dt style={k}>Parent or guardian</dt>
              <dd className="font-semibold" style={{ fontSize: cu(2), lineHeight: 1.25 }}>
                {p.guardian_name}, {phoneText(p.guardian_phone)}
              </dd>
            </div>
          )}
          <div>
            <dt style={k}>Member since</dt>
            <dd className="readout font-medium" style={{ fontSize: cu(2) }}>
              {shortDate(m.starts_on)}
            </dd>
          </div>
        </dl>
      </div>
      <p className="absolute text-ink2" style={{ left: cu(4.5), right: cu(4.5), top: cu(33.6), fontSize: cu(1.6), lineHeight: 1.4 }}>
        This card belongs to the Global Robotics And Automation Society and is valid only with a current membership. If you find it, please return it to {contact}.
      </p>
      <div className="absolute flex items-center justify-between" style={{ left: cu(4.5), right: cu(4.5), bottom: cu(1.7) }}>
        <Lockup u={cu} scale={0.4} full={false} />
        <p className="readout" style={{ fontSize: cu(1.9) }}>
          graas.org.in
        </p>
      </div>
    </CardShell>
  );
}
