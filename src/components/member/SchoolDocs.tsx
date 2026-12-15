"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { CSSProperties, ReactNode } from "react";
import { phoneText } from "@/lib/format";
import { shortDate } from "@/lib/money";
import { CardShell, INK, Lockup, Portrait, Seal, cu, mu, pu, useDoc, type DocProps } from "./DocKit";
import Qr from "./Qr";

/*
 * School students' own documents (16 Dec 2026, Sagar: "for school students the membership certificate and other
 * certificates should be a different format"). A different family from the formal set: a navy wave panel with the
 * student's round photo, a friendly robot in the same line art, and the member type "School Student" stated on every
 * document. Same rules as the formal set: the official logo unchanged, no signatures, a QR that verifies at
 * graas.org.in, container units so each one prints at true size on A4 (or card size).
 */

const GO = "#02ae3e";
const DEEP = "#067a2e";
const SUN = "#ffc53d"; // the one accent that belongs only to the school set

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
      <rect x="79" y="59" width="82" height="50" rx="16" fill={INK} />
      <circle cx="102" cy="80" r="8" fill="#5ee08a" />
      <circle cx="138" cy="80" r="8" fill="#5ee08a" />
      <circle cx="104.5" cy="77.5" r="2.6" fill="#fff" />
      <circle cx="140.5" cy="77.5" r="2.6" fill="#fff" />
      <path d="M108 95c6 6 18 6 24 0" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      {/* neck */}
      <rect x="106" y="124" width="28" height="12" fill="#dfe3e8" {...s} />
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
      <rect x="84" y="152" width="50" height="34" rx="9" fill="#e7f6ec" stroke={line} strokeWidth="3" />
      <path d="M92 175l9-11 9 7 14-13" fill="none" stroke={DEEP} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="151" cy="158" r="5" fill={SUN} stroke={line} strokeWidth="2.6" />
      <circle cx="151" cy="174" r="5" fill={GO} stroke={line} strokeWidth="2.6" />
      <path d="M86 198h66" stroke="#b7babf" strokeWidth="4" strokeLinecap="round" />
      {/* base and wheels */}
      <path d="M82 212h76l10 18H72Z" fill="#dfe3e8" {...s} />
      <circle cx="90" cy="236" r="19" fill={INK} />
      <circle cx="90" cy="236" r="7" fill="#fff" />
      <circle cx="150" cy="236" r="19" fill={INK} />
      <circle cx="150" cy="236" r="7" fill="#fff" />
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

/** Circuit tracks on the navy panel: straight runs with one bend and a pad at the end. */
const TRACKS = [
  "M5 0V9M11 0v5M73 0v6M79 0v11",
  "M6 210v-32l9-9v-18", "M19 210v-14l8-8v-20", "M61 210v-22l8-8v-24", "M47 210v-12l6-6v-16", "M33 210v-20",
];
const PADS: [number, number][] = [[5, 10], [11, 6], [73, 7], [79, 12], [15, 150], [27, 167], [69, 155], [53, 175], [33, 189]];

/* ---------- the landscape sheet shared by the membership and participation certificates ---------- */

function Photo({ url, name, u, size }: { url: string | null; name: string; u: (n: number) => string; size: number }) {
  return (
    <div className="relative" style={{ width: u(size), height: u(size), borderRadius: "50%", padding: u(size * 0.035), background: GO }}>
      <div style={{ width: "100%", height: "100%", borderRadius: "50%", padding: u(size * 0.03), background: "#fff" }}>
        <Portrait url={url} name={name} org={false} style={{ width: "100%", height: "100%", borderRadius: "50%", fontSize: u(size * 0.3) }} />
      </div>
    </div>
  );
}

function Fact({ u, label, children, grow = 1 }: { u: (n: number) => string; label: string; children: ReactNode; grow?: number }) {
  // Long school names get smaller letters instead of being cut.
  const size = typeof children === "string" && children.length > 110 ? 2.9 : typeof children === "string" && children.length > 62 ? 3.25 : 3.9;
  return (
    <div className="min-w-0 bg-white text-left" style={{ flex: `${grow} 1 0`, border: `${u(0.3)} solid #d9dde3`, borderRadius: u(2.4), padding: `${u(2.3)} ${u(3.4)}` }}>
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
      <div className="print-area print-cert min-w-[720px]">
        <div style={{ containerType: "inline-size" }}>
          <div className="cert-sheet relative aspect-[297/210] w-full overflow-hidden bg-white text-ink shadow-[var(--shadow-card)] ring-1 ring-line">
            <svg viewBox="0 0 297 210" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              {/* quiet gears behind the text */}
              <g fill="none" stroke={INK} opacity="0.055" strokeWidth="0.9">
                <path d={gearD(262, 34, 27, 14, 5)} />
                <circle cx="262" cy="34" r="12" />
                <path d={gearD(222, 14, 12, 10, 3.5)} />
                <path d={gearD(112, 196, 17, 12, 4)} />
                <circle cx="112" cy="196" r="7" />
              </g>
              {/* the panel: sun, green and navy waves */}
              <path d="M0 0H91C103 48 80 92 91 132 99 162 88 188 94 210H0Z" fill={SUN} />
              <path d="M0 0H88.5C100.5 48 77.5 92 88.5 132 96.5 162 85.5 188 91.5 210H0Z" fill={GO} />
              <path d="M0 0H84C96 48 73 92 84 132 92 162 81 188 87 210H0Z" fill={INK} />
              <g fill="none" stroke="#fff" strokeWidth="0.45" opacity="0.2">
                {TRACKS.map((d) => (
                  <path key={d} d={d} />
                ))}
              </g>
              {PADS.map(([x, y], i) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" fill={i % 3 === 0 ? GO : i % 3 === 1 ? SUN : "#fff"} opacity={i % 3 === 2 ? 0.45 : 0.9} />
              ))}
              {/* a fine frame on the open side */}
              <path d="M101 8H283a6 6 0 0 1 6 6V196a6 6 0 0 1-6 6H103" fill="none" stroke="#d9dde3" strokeWidth="0.5" />
              <path d="M270 8h13a6 6 0 0 1 6 6v13M289 183v13a6 6 0 0 1-6 6h-13" fill="none" stroke={GO} strokeWidth="1.1" strokeLinecap="round" />
            </svg>

            {/* panel: logo, photo, type and numbers, robot */}
            <div className="absolute flex flex-col items-center text-center text-white" style={{ left: 0, top: 0, width: mu(82), height: "100%", paddingTop: mu(17) }}>
              <Lockup u={mu} scale={1.2} tone="light" />
              <div style={{ marginTop: mu(9) }}>
                <Photo url={photo} name={name} u={mu} size={48} />
              </div>
              <p className="rounded-full font-bold" style={{ marginTop: mu(5), background: SUN, color: INK, fontSize: mu(3.7), padding: `${mu(1.3)} ${mu(5)}` }}>
                School Student
              </p>
              <dl style={{ marginTop: mu(5.5), display: "grid", gap: mu(2.2) }}>
                {panel.map(([k, v]) => (
                  <div key={k}>
                    <dt style={{ fontSize: mu(2.45), color: "rgba(255,255,255,.68)" }}>{k}</dt>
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
              <div className="mx-auto text-ink2" style={{ fontSize: mu(4.7), lineHeight: 1.5, marginTop: mu(4.6), maxWidth: mu(174) }}>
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
          who is a <b className="font-semibold text-ink">School Student Member</b> of GRAAS, learning to build, code and explore robots with students, teachers and engineers across the Society.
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

/* ---------- pledge certificate, A4 portrait ---------- */

export function SchoolPledge(props: DocProps & { pledge: { title: string; intro: string; points: string[] } }) {
  const { m, p, title, url, photo } = useDoc(props);
  const pledged = p.pledged_at ? String(p.pledged_at).slice(0, 10) : m.starts_on;
  const pts = props.pledge.points;
  const tight = pts.join(" ").length > 640 || pts.length > 7;
  const cell = { fontSize: pu(2.35), color: "rgba(255,255,255,.7)" } as const;
  return (
    <div className="overflow-x-auto pb-2">
      <style>{"@media print { @page { size: A4 portrait; margin: 0; } }"}</style>
      <div className="print-area print-cert-p mx-auto min-w-[560px] max-w-[820px]">
        <div style={{ containerType: "inline-size" }}>
          <div className="cert-sheet relative aspect-[210/297] w-full overflow-hidden bg-white text-ink shadow-[var(--shadow-card)] ring-1 ring-line">
            <svg viewBox="0 0 210 297" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              <g fill="none" stroke={INK} opacity="0.05" strokeWidth="0.9">
                <path d={gearD(188, 190, 24, 14, 5)} />
                <circle cx="188" cy="190" r="10" />
                <path d={gearD(14, 236, 18, 12, 4)} />
                <circle cx="14" cy="236" r="7" />
              </g>
              <path d="M0 0H210V75C168 89 132 64 96 73 56 83 30 74 0 82Z" fill={SUN} />
              <path d="M0 0H210V72.5C168 86.5 132 61.5 96 70.5 56 80.5 30 71.5 0 79.5Z" fill={GO} />
              <path d="M0 0H210V68C168 82 132 57 96 66 56 76 30 67 0 75Z" fill={INK} />
              <g fill="none" stroke="#fff" strokeWidth="0.45" opacity="0.18">
                <path d="M0 58H34l6-6h22M0 66h14M210 10h-12M210 62h-10M104 0v12l8 8h14M118 0v5l7 7h12M96 60h14l7-7h14" />
              </g>
              {([[62, 52], [14, 66], [197, 10], [199, 62], [127, 20], [138, 12], [132, 53]] as [number, number][]).map(([x, y], i) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" fill={i % 2 ? SUN : GO} />
              ))}
              <path d="M8 92V283a6 6 0 0 0 6 6H196a6 6 0 0 0 6-6V92" fill="none" stroke="#d9dde3" strokeWidth="0.5" />
              <path d="M8 270v13a6 6 0 0 0 6 6h13M183 289h13a6 6 0 0 0 6-6v-13" fill="none" stroke={GO} strokeWidth="1.1" strokeLinecap="round" />
            </svg>

            {/* header: logo, numbers, photo */}
            <div className="absolute text-white" style={{ left: pu(15), top: pu(14) }}>
              <Lockup u={pu} scale={1.25} tone="light" />
              <div className="flex" style={{ gap: pu(8), marginTop: pu(8) }}>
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
            <div className="absolute flex flex-col items-center" style={{ right: pu(17), top: pu(18) }}>
              <Photo url={photo} name={title} u={pu} size={46} />
              <p className="relative rounded-full font-bold" style={{ marginTop: pu(-4.5), background: SUN, color: INK, fontSize: pu(3.1), padding: `${pu(1.1)} ${pu(4)}` }}>
                School Student
              </p>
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
            <div className="absolute" style={{ left: pu(17), right: pu(17), top: pu(146), background: "#f3faf5", borderRadius: pu(4), padding: `${pu(5)} ${pu(6.5)} ${pu(5.5)}` }}>
              <p className="font-semibold" style={{ fontSize: pu(4) }}>
                {props.pledge.intro}
              </p>
              <ol style={{ marginTop: pu(3.2), display: "grid", gap: pu(tight ? 2 : 3.1) }}>
                {pts.map((x, i) => (
                  <li key={x} className="flex items-start" style={{ gap: pu(3), fontSize: pu(tight ? 3.2 : 3.65), lineHeight: 1.4 }}>
                    <span className="readout flex shrink-0 items-center justify-center rounded-full font-semibold" style={{ width: pu(5.4), height: pu(5.4), fontSize: pu(2.7), background: i % 2 ? SUN : INK, color: i % 2 ? INK : "#fff", marginTop: pu(-0.4) }}>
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

const CARD_WAVE = "M0 0H29.5C34 14 26 26 30 38 32 45 29 50 30.5 54H0Z";

export function SchoolIdFront(props: DocProps) {
  const { m, p, title, photo } = useDoc(props);
  const school = p.organisation ?? m.organisation ?? "";
  const k = { fontSize: cu(1.6), color: "#5a616b" } as const;
  return (
    <CardShell>
      <svg viewBox="0 0 85.6 54" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path d={CARD_WAVE} fill={SUN} transform="translate(2.2 0)" />
        <path d={CARD_WAVE} fill={GO} transform="translate(1.3 0)" />
        <path d={CARD_WAVE} fill={INK} />
        <g fill="none" stroke="#fff" strokeWidth="0.25" opacity="0.22">
          <path d="M3 0v8l3 3v5M8 0v4l3 3v3M25 0v7l-3 3v4M3 54v-6l3-3v-4M22 54v-4l3-3v-5" />
        </g>
        <path d={gearD(80, 4, 8, 12, 1.8)} fill="none" stroke={INK} strokeWidth="0.35" opacity="0.07" />
      </svg>
      <div className="absolute flex flex-col items-center text-center text-white" style={{ left: 0, top: 0, width: cu(28.5), height: "100%", paddingTop: cu(7.5) }}>
        <Photo url={photo} name={title} u={cu} size={21} />
        <p className="rounded-full font-bold" style={{ marginTop: cu(2.4), background: SUN, color: INK, fontSize: cu(1.85), padding: `${cu(0.6)} ${cu(2)}` }}>
          School Student
        </p>
        <p className="readout font-medium" style={{ fontSize: cu(1.95), marginTop: cu(2.6) }}>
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
        <path d="M0 44C20 40.5 34 46.5 52 43.5 66 41 76 44.5 85.6 42V54H0Z" fill={SUN} />
        <path d="M0 45C20 41.5 34 47.5 52 44.5 66 42 76 45.5 85.6 43V54H0Z" fill={GO} />
        <path d="M0 46.5C20 43 34 49 52 46 66 43.5 76 47 85.6 44.5V54H0Z" fill={INK} />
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
      <div className="absolute flex items-center justify-between text-white" style={{ left: cu(4.5), right: cu(4.5), bottom: cu(1.7) }}>
        <Lockup u={cu} scale={0.4} tone="light" full={false} />
        <p className="readout" style={{ fontSize: cu(1.9) }}>
          graas.org.in
        </p>
      </div>
    </CardShell>
  );
}
