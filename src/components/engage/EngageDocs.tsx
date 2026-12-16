"use client";

import type { ReactNode } from "react";
import { INK, Lockup, Portrait, RobotArm, SERIF, Seal, mu } from "@/components/member/DocKit";
import { certFrame } from "@/components/member/MemberDocs";
import Qr from "@/components/member/Qr";
import { shortDate } from "@/lib/money";

/* Certificates for awards, quizzes and the skill series: one sheet, A4 landscape, outlines on white so they cost
   little ink, the same frame as the member certificate. The QR opens the check page for that certificate. */

type Sheet = { no: string; heading: string; intro?: string; name: string; line: ReactNode; on?: string | null; second?: [string, string] | null; photo?: string | null; person?: boolean; crest?: "award" | "seal" };

export function EngageCertificate({ no, heading, intro = "This is to certify that", name, line, on, second, photo, person = true, crest = "seal" }: Sheet) {
  const f = certFrame();
  const origin = typeof window === "undefined" ? "https://graas.org.in" : window.location.origin;
  const k = { fontSize: mu(2.35), color: "#5a616b" } as const;
  return (
    <div className="overflow-x-auto pb-2">
      <style>{"@media print { @page { size: A4 landscape; margin: 0; } }"}</style>
      <div className="print-area print-cert min-w-[720px]">
        <div style={{ containerType: "inline-size" }}>
          <div className="cert-sheet relative aspect-[297/210] w-full overflow-hidden bg-white text-ink shadow-[var(--shadow-card)] ring-1 ring-line">
            <svg viewBox="0 0 297 210" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              <path d={f.bg} fill="none" stroke={INK} strokeWidth="0.12" opacity="0.08" />
              <rect x="7" y="7" width="283" height="196" fill="none" stroke={INK} strokeWidth="0.6" />
              <path d={f.bands} fill="none" stroke="#5a616b" strokeWidth="0.22" />
              <rect x="16" y="16" width="265" height="178" fill="none" stroke={INK} strokeWidth="0.35" />
              <rect x="17.4" y="17.4" width="262.2" height="175.2" fill="none" stroke="#02ae3e" strokeWidth="0.3" />
              {[[11.5, 11.5], [285.5, 11.5], [11.5, 198.5], [285.5, 198.5]].map(([x, y]) => (
                <g key={`${x}-${y}`}>
                  <circle cx={x} cy={y} r="5" fill="#fff" stroke={INK} strokeWidth="0.35" />
                  <circle cx={x} cy={y} r="1" fill="#02ae3e" />
                </g>
              ))}
              <path d={f.corners} fill="none" stroke={INK} strokeWidth="0.18" />
            </svg>
            <div className="absolute bg-white" style={{ left: mu(25), top: mu(25), width: mu(54), border: `${mu(0.3)} solid ${INK}` }}>
              <div style={{ padding: `${mu(1.6)} ${mu(2.4)}`, borderBottom: second || on ? `${mu(0.25)} solid #e2e4e9` : undefined }}>
                <p style={k}>Certificate number</p>
                <p className="readout font-medium" style={{ fontSize: mu(3.1) }}>{no}</p>
              </div>
              <div className={second && on ? (second[1].length > 13 ? "divide-y divide-[#e2e4e9]" : "grid grid-cols-2") : ""}>
                {on && (
                  <div style={{ padding: `${mu(1.6)} ${mu(2.4)}` }}>
                    <p style={k}>Date</p>
                    <p className="readout font-medium" style={{ fontSize: mu(2.9) }}>{shortDate(on)}</p>
                  </div>
                )}
                {second && (
                  <div style={{ padding: `${mu(1.6)} ${mu(2.4)}`, borderLeft: on && second[1].length <= 13 ? `${mu(0.25)} solid #e2e4e9` : undefined }}>
                    <p style={k}>{second[0]}</p>
                    <p className="readout font-medium" style={{ fontSize: mu(2.9) }}>{second[1]}</p>
                  </div>
                )}
              </div>
            </div>
            {person && photo && (
              <div className="absolute bg-white" style={{ right: mu(25), top: mu(22), width: mu(27), height: mu(33), border: `${mu(0.35)} solid ${INK}`, padding: mu(1.1) }}>
                <Portrait url={photo} name={name} org={false} style={{ width: "100%", height: "100%", fontSize: mu(9) }} />
              </div>
            )}
            <div className="absolute inset-x-0 text-center" style={{ top: mu(23) }}>
              <Lockup u={mu} scale={1.45} />
              <div className="flex items-center justify-center" style={{ gap: mu(2), marginTop: mu(4) }}>
                <span style={{ width: mu(24), height: mu(0.25), background: "#b7babf" }} />
                <span className="rounded-full bg-go" style={{ width: mu(1.8), height: mu(1.8) }} />
                <span style={{ width: mu(24), height: mu(0.25), background: "#b7babf" }} />
              </div>
            </div>
            <div className="absolute inset-x-0 text-center" style={{ top: mu(58), fontFamily: SERIF }}>
              <h2 className="mx-auto font-semibold" style={{ fontSize: mu(heading.length > 34 ? 8.6 : heading.length > 26 ? 10 : 12), letterSpacing: "-0.01em", lineHeight: 1.05, maxWidth: mu(220) }}>{heading}</h2>
              <p className="italic text-ink2" style={{ fontSize: mu(4.6), marginTop: mu(6) }}>{intro}</p>
              <p className="mx-auto font-semibold" style={{ fontSize: mu(name.length > 46 ? 7 : name.length > 34 ? 8.5 : 11), marginTop: mu(3), lineHeight: 1.05, maxWidth: mu(215) }}>{name}</p>
              <div className="mx-auto bg-ink" style={{ width: mu(150), height: mu(0.3), marginTop: mu(3.2) }} />
              <div className="mx-auto text-ink2" style={{ fontSize: mu(4.2), lineHeight: 1.45, width: mu(205), marginTop: mu(4) }}>{line}</div>
            </div>
            {crest === "award" ? <Laurel /> : <RobotArm sw={1.9} style={{ position: "absolute", left: mu(21), bottom: mu(19.6), width: mu(62) }} />}
            <div className="absolute inset-x-0 text-center" style={{ bottom: mu(20) }}>
              <Seal id={`seal-${no}`} style={{ width: mu(36), height: mu(36), display: "block", margin: "0 auto" }} />
              <p className="text-slate7" style={{ fontSize: mu(2.5), marginTop: mu(1.2) }}>Issued digitally by the Global Robotics And Automation Society</p>
            </div>
            <div className="absolute flex items-end" style={{ right: mu(25), bottom: mu(24), gap: mu(3) }}>
              <div className="text-right" style={{ paddingBottom: mu(0.6) }}>
                <p className="font-semibold" style={{ fontSize: mu(3) }}>Scan to verify</p>
                <p style={{ ...k, marginTop: mu(0.6) }}>graas.org.in/verify</p>
              </div>
              <Qr value={`${origin}/verify?id=${no}`} size={240} style={{ width: mu(25), height: mu(25), display: "block", border: `${mu(0.25)} solid #e2e4e9` }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A trophy cup between two laurel branches, in outline. */
function Laurel() {
  const leaf = (side: 1 | -1) =>
    Array.from({ length: 7 }, (_, i) => {
      const t = (i / 6) * 1.9 + 0.35, x = 60 - side * Math.sin(t) * 46, y = 62 + Math.cos(t) * 46;
      return <ellipse key={`${side}${i}`} cx={x} cy={y} rx="9.5" ry="3.9" transform={`rotate(${side * (-(t * 180) / Math.PI + 58)} ${x} ${y})`} />;
    });
  return (
    <svg viewBox="0 0 120 124" aria-hidden="true" style={{ position: "absolute", left: mu(30), bottom: mu(21), width: mu(42) }} fill="none" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
      {leaf(1)}
      {leaf(-1)}
      <path d="M42 34h36v16c0 12-8 20-18 20s-18-8-18-20z" fill="#fff" />
      <path d="M42 39h-9c0 11 4 17 11 18M78 39h9c0 11-4 17-11 18M60 70v10M50 88c0-5 4-8 10-8s10 3 10 8zM45 88h30v6H45z" />
      <path d="m60 41 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" stroke="#02ae3e" />
    </svg>
  );
}

export type Award = { id: string; award_no: string; title: string; category: string; citation: string | null; awarded_on: string; points: number; name: string; for: "person" | "chapter"; withdrawn_at?: string | null };
export function AwardCertificate({ w, photo }: { w: Award; photo?: string | null }) {
  return (
    <EngageCertificate
      no={w.award_no}
      heading={w.title}
      intro="Presented to"
      name={w.name}
      on={w.awarded_on}
      second={["Award", w.category]}
      photo={photo}
      person={w.for === "person"}
      crest="award"
      line={w.citation || "in recognition of outstanding contribution to robotics, automation and the GRAAS community."}
    />
  );
}

export function QuizCertificate({ name, title, r, memberNo, photo }: { name: string; title: string; r: { certificate_no: string; merit: boolean; submitted_at: string }; memberNo?: string | null; photo?: string | null }) {
  return (
    <EngageCertificate
      no={r.certificate_no}
      heading={r.merit ? "Certificate of Merit" : "Certificate of Participation"}
      name={name}
      on={r.submitted_at}
      second={memberNo ? ["Member number", memberNo] : null}
      photo={photo}
      line={
        <>
          {r.merit ? "showed strong knowledge in the GRAAS quiz " : "took part in the GRAAS quiz "}
          <b className="font-semibold text-ink">{title}</b>, conducted online by the Global Robotics And Automation Society.
        </>
      }
    />
  );
}

export function SkillCertificate({ name, no, on, memberNo, college, photo }: { name: string; no: string; on: string | null; memberNo?: string | null; college?: string | null; photo?: string | null }) {
  return (
    <EngageCertificate
      no={no}
      heading="GRAAS Skill Series"
      name={name}
      on={on}
      second={memberNo ? ["Member number", memberNo] : null}
      photo={photo}
      line={
        <>
          {college ? `of ${college} ` : ""}completed all five parts of the <b className="font-semibold text-ink">GRAAS Skill Series</b>: robots and motion, sensing and vision, PLC and automation, drives and electronics, and robot software.
        </>
      }
    />
  );
}
