"use client";

import type { ReactNode } from "react";
import { Sheet, type Art } from "@/components/member/CertKit";
import { INK, Portrait, mu } from "@/components/member/DocKit";
import { shortDate } from "@/lib/money";
import { LEVEL_NAME, type ProLevel } from "@/lib/prolab";

/* Certificates for awards, quizzes, the Skill Series and the Robo Lab at engineering level, on the same sheet as every GRAAS certificate (CertKit.tsx).
   Learning certificates have a signal-wave border, awards a garland of leaves. The QR opens the check page for that
   certificate. */

type Doc = { no: string; plate: string; art: Art; seal: string; heading: string; intro?: string; name: string; line: ReactNode; record: [string, string | null | undefined][]; facts?: (string | null | undefined | false)[]; photo?: string | null; dense?: boolean };

function EngageCertificate({ no, plate, art, seal, heading, intro, name, line, record, facts, photo, dense }: Doc) {
  const origin = typeof window === "undefined" ? "https://graas.org.in" : window.location.origin;
  return (
    <Sheet
      id={no}
      family={art === "laurel" ? "award" : "learning"}
      art={art}
      plate={plate}
      seal={seal}
      heading={heading}
      intro={intro}
      name={name}
      record={[["Certificate number", no], ...record]}
      facts={facts}
      dense={dense}
      corner={
        photo ? (
          <div className="absolute bg-white" style={{ right: mu(25), top: mu(22), width: mu(27), height: mu(33), border: `${mu(0.35)} solid ${INK}`, padding: mu(1.1) }}>
            <Portrait url={photo} name={name} org={false} style={{ width: "100%", height: "100%", fontSize: mu(9) }} />
          </div>
        ) : null
      }
      url={`${origin}/verify?id=${no}`}
      hint="certificate number"
      foot="Issued digitally by the Global Robotics And Automation Society."
    >
      {line}
    </Sheet>
  );
}

export type Award = { id: string; award_no: string; title: string; category: string; citation: string | null; awarded_on: string; points: number; name: string; for: "person" | "chapter"; withdrawn_at?: string | null };
export function AwardCertificate({ w, photo }: { w: Award; photo?: string | null }) {
  return (
    <EngageCertificate
      no={w.award_no}
      plate="GRAAS Award"
      art="laurel"
      seal="HONOUR"
      heading={w.title}
      intro="Presented to"
      name={w.name}
      // A long category goes under the sentence, so the box stays clear of the title.
      record={[["Date", shortDate(w.awarded_on)], ["Award", w.category.length > 13 ? null : w.category]]}
      facts={[w.category.length > 13 && w.category]}
      dense={(w.citation ?? "").length > 150}
      photo={w.for === "person" ? photo : null}
      line={w.citation || "for an outstanding contribution to robotics, automation and the GRAAS community."}
    />
  );
}

export function QuizCertificate({ name, title, r, memberNo, photo }: { name: string; title: string; r: { certificate_no: string; merit: boolean; submitted_at: string }; memberNo?: string | null; photo?: string | null }) {
  return (
    <EngageCertificate
      no={r.certificate_no}
      plate="GRAAS Quiz"
      art="quiz"
      seal={r.merit ? "MERIT" : "PARTICIPATION"}
      heading={r.merit ? "Certificate of Merit" : "Certificate of Participation"}
      name={name}
      record={[memberNo ? ["Membership number", memberNo] : ["Date", shortDate(r.submitted_at)]]}
      photo={photo}
      line={
        <>
          {r.merit ? "showed strong knowledge in the GRAAS quiz " : "took part in the GRAAS quiz "}
          <b className="font-semibold text-ink">{title}</b>, held online by the Global Robotics And Automation Society on <b className="whitespace-nowrap font-semibold text-ink">{shortDate(r.submitted_at)}</b>.
        </>
      }
    />
  );
}

export function SkillCertificate({ name, no, on, memberNo, college, photo }: { name: string; no: string; on: string | null; memberNo?: string | null; college?: string | null; photo?: string | null }) {
  return (
    <EngageCertificate
      no={no}
      plate="GRAAS Skill Series"
      art="steps"
      seal="SKILL SERIES"
      heading="Certificate of Completion"
      name={name}
      record={[memberNo ? ["Membership number", memberNo] : ["Date", on ? shortDate(on) : null]]}
      facts={[college, on && `Completed on ${shortDate(on)}`]}
      photo={photo}
      line={
        <>
          has completed all five parts of the <b className="font-semibold text-ink">GRAAS Skill Series</b>: robots and motion, sensing and vision, PLC and automation, drives and electronics, and robot software.
        </>
      }
    />
  );
}

export function ProLabCertificate({ name, no, on, memberNo, college, photo, level }: { name: string; no: string; on: string | null; memberNo?: string | null; college?: string | null; photo?: string | null; level: ProLevel }) {
  return (
    <EngageCertificate
      no={no}
      plate="GRAAS Robo Lab"
      art="bench"
      seal="ROBO LAB"
      heading="Certificate of Completion"
      name={name}
      record={[memberNo ? ["Membership number", memberNo] : ["Date", on ? shortDate(on) : null]]}
      facts={[college, on && `Completed on ${shortDate(on)}`]}
      photo={photo}
      line={
        <>
          has completed all five benches of the <b className="font-semibold text-ink">GRAAS Robo Lab</b>, {LEVEL_NAME[level]}: robot arm reach, motor control, PLC logic, machine vision and robot cell planning.
        </>
      }
    />
  );
}
