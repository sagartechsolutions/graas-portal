"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { phoneText } from "@/lib/format";
import "@fontsource/ibm-plex-serif/400.css";
import "@fontsource/ibm-plex-serif/400-italic.css";
import "@fontsource/ibm-plex-serif/600.css";
import type { ReactNode } from "react";
import { shortDate } from "@/lib/money";
import { useLogo, usePhoto } from "./Details";
import { Drawing, Frame, Sheet, type Art, type Family } from "./CertKit";
import { CardShell, INK, Lockup, Portrait, RobotArm, SERIF, Seal, cu, mu, pu, useDoc, type DocProps } from "./DocKit";
import Qr from "./Qr";
import { SchoolCertificate, SchoolIdBack, SchoolIdFront, SchoolParticipation, SchoolPledge } from "./SchoolDocs";

/*
 * Member ID card and certificate, in the design Sagar approved on 25 Nov 2026 (formal set):
 * the official GRAAS logo unchanged, a six-axis robot arm drawn in line art, a fine-line (guilloche) border,
 * a round seal carrying the logo, and no signatures. Everything is drawn from the member's current
 * profile and membership type. Sizes are container units, so the same design prints at true size:
 * the card at 85.6 x 54 mm and the certificate on A4 landscape.
 * Since 17 Dec 2026 each kind of certificate has its own border, drawing and name plate (CertKit.tsx); individuals keep
 * the approved design. The wording is one short sentence: what the holder is, and what that is for.
 */

function Strip({ left, right, h }: { left: ReactNode; right: ReactNode; h: number }) {
  return (
    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-ink text-white" style={{ height: cu(h), padding: `0 ${cu(4.5)}`, borderTop: `${cu(0.7)} solid #02ae3e` }}>
      {left}
      {right}
    </div>
  );
}

export function IdFront(props: DocProps) {
  const { m, isOrg, title, rows, photo, typeName, school } = useDoc(props);
  if (school) return <SchoolIdFront {...props} />;
  const shown = rows.filter((r) => r.label !== "City").slice(0, 3);
  return (
    <CardShell>
      <RobotArm stroke="#dde1e6" fill="transparent" detail="#eceef1" accent="#cdeed8" sw={2.2} style={{ position: "absolute", right: cu(3), bottom: cu(9.6), width: cu(30) }} />
      <div className="absolute" style={{ left: cu(4.5), top: cu(3.6) }}>
        <Lockup u={cu} scale={0.62} full={false} />
      </div>
      <div className="absolute text-right" style={{ right: cu(4.5), top: cu(4.4) }}>
        <p className="font-semibold" style={{ fontSize: cu(1.9) }}>
          Member ID card
        </p>
        <p className="text-slate7" style={{ fontSize: cu(1.55), marginTop: cu(0.5) }}>
          Global Robotics And Automation Society
        </p>
      </div>
      <div className="absolute bg-line" style={{ left: cu(4.5), right: cu(4.5), top: cu(12.6), height: cu(0.25) }} />
      <div className="absolute bg-white" style={{ left: cu(4.5), top: cu(15), width: cu(20.5), height: cu(25), border: `${cu(0.25)} solid ${INK}`, padding: cu(0.6) }}>
        <Portrait url={photo} name={title} org={isOrg} style={{ width: "100%", height: "100%", fontSize: cu(7) }} />
      </div>
      <div className="absolute" style={{ left: cu(28.5), right: cu(4), top: cu(15.2) }}>
        <p className="font-semibold tracking-[-0.015em]" style={{ fontSize: cu(title.length > 28 ? 3.2 : 3.9), lineHeight: 1.1, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
          {title}
        </p>
        <p className="inline-block rounded-full bg-go-soft font-semibold text-go-deep" style={{ marginTop: cu(1), fontSize: cu(1.7), padding: `${cu(0.35)} ${cu(1.6)}` }}>
          {typeName}
        </p>
        <dl className="grid items-baseline" style={{ gridTemplateColumns: `${cu(isOrg ? 13 : 10.5)} 1fr`, rowGap: cu(0.8), marginTop: cu(1.6) }}>
          {shown.map((r) => (
            <div key={r.label} className="contents">
              <dt className="text-slate7" style={{ fontSize: cu(1.55) }}>
                {r.label === "Represented by" ? "Contact" : r.label}
              </dt>
              <dd className="truncate font-medium" style={{ fontSize: cu(2.1) }}>
                {r.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <Strip
        h={9}
        left={
          <div>
            <p className="text-white/60" style={{ fontSize: cu(1.4) }}>
              Membership number
            </p>
            <p className="readout font-medium" style={{ fontSize: cu(2.5), marginTop: cu(0.2) }}>
              {m.member_no}
            </p>
          </div>
        }
        right={
          <div className="text-right">
            <p className="text-white/60" style={{ fontSize: cu(1.4) }}>
              Valid until
            </p>
            <p className="readout font-medium" style={{ fontSize: cu(2.5), marginTop: cu(0.2) }}>
              {m.ends_on ? shortDate(m.ends_on) : "No end date"}
            </p>
          </div>
        }
      />
    </CardShell>
  );
}

export function IdBack(props: DocProps) {
  const { m, p, url, school } = useDoc(props);
  if (school) return <SchoolIdBack {...props} />;
  const org = props.org ?? {};
  const contact = org.email || "connect@graas.org.in";
  const guardian = p.guardian_name && p.guardian_phone ? `${p.guardian_name}, ${phoneText(p.guardian_phone)}` : null;
  const host = (typeof window === "undefined" ? "graas.org.in" : window.location.host).replace(/^www\./, "");
  return (
    <CardShell>
      <div className="absolute" style={{ left: cu(4.5), top: cu(4.5), width: cu(23), height: cu(23), border: `${cu(0.25)} solid #e2e4e9`, padding: cu(0.8) }}>
        <Qr value={url} size={200} style={{ width: "100%", height: "100%", display: "block" }} />
      </div>
      <div className="absolute" style={{ left: cu(31), right: cu(4.5), top: cu(4.6) }}>
        <p className="font-semibold" style={{ fontSize: cu(2.6) }}>
          Scan to verify this membership
        </p>
        <p className="text-ink2" style={{ fontSize: cu(1.75), marginTop: cu(0.5) }}>
          or visit {host}/verify and enter the number
        </p>
        <p className="readout font-medium" style={{ fontSize: cu(2.9), marginTop: cu(2.2) }}>
          {m.member_no}
        </p>
        <dl className="grid" style={{ gridTemplateColumns: "auto 1fr", columnGap: cu(2.4), rowGap: cu(0.7), marginTop: cu(1.8), fontSize: cu(1.75) }}>
          <dt className="text-slate7">Member since</dt>
          <dd className="readout">{shortDate(m.starts_on)}</dd>
          {guardian && (
            <>
              <dt className="text-slate7">Parent or guardian</dt>
              <dd className="font-medium">{guardian}</dd>
            </>
          )}
        </dl>
      </div>
      <div className="absolute flex items-center justify-between border-t border-line" style={{ left: cu(4.5), right: cu(4.5), bottom: cu(9), gap: cu(3), paddingTop: cu(1.4) }}>
        <p className="text-ink2" style={{ fontSize: cu(1.5), lineHeight: 1.4 }}>
          This card is the property of the Global Robotics And Automation Society and is valid only with a current membership. If found, please return it to {contact}.
        </p>
        <Seal id={`seal-card-${m.id}`} ring={false} style={{ width: cu(11.5), height: cu(11.5), flex: "none" }} />
      </div>
      <Strip
        h={6.5}
        left={<Lockup u={cu} scale={0.42} tone="light" full={false} />}
        right={
          <p className="readout" style={{ fontSize: cu(2) }}>
            graas.org.in
          </p>
        }
      />
    </CardShell>
  );
}

/** Both sides, side by side on wide screens and stacked on phones; printed at true card size with cutting edges. */
export function IdCards(props: DocProps) {
  return (
    <div className="print-area print-id grid gap-6 lg:grid-cols-2" data-pdf={`GRAAS member ID ${props.a.membership?.member_no ?? ""}`}>
      <figure className="grid gap-2">
        <IdFront {...props} />
        <figcaption className="text-sm text-ink2 print:hidden">Front</figcaption>
      </figure>
      <figure className="grid gap-2">
        <IdBack {...props} />
        <figcaption className="text-sm text-ink2 print:hidden">Back</figcaption>
      </figure>
    </div>
  );
}

/* ---------- Certificate (A4 landscape, 297 x 210 mm) ---------- */


/** What each kind of membership is for, in one line. */
const PURPOSE: Record<string, string> = {
  student: "to learn, build and innovate in robotics and automation.",
  professional: "to practise, share and advance robotics and automation.",
  institution: "to bring robotics and automation into teaching, research and practice.",
  industry: "to connect industry with talent, skills and research in robotics and automation.",
};
const LOOK: Record<string, { family: Family; art: Art; heading: string; seal: string }> = {
  institution: { family: "institution", art: "campus", heading: "Certificate of Institutional Membership", seal: "INSTITUTION" },
  industry: { family: "industry", art: "factory", heading: "Certificate of Industry Membership", seal: "INDUSTRY" },
};
const PERSON = { family: "person" as Family, art: "arm" as Art, heading: "Certificate of Membership", seal: "MEMBERSHIP" };
const an = (x: string) => (/^[AEIOU]/i.test(x) ? "an" : "a");
const SOCIETY = "Global Robotics And Automation Society";

/** Photo of a person (upright) or logo of an organisation (wide), top right. */
function Picture({ url, name, org = false }: { url: string | null; name: string; org?: boolean }) {
  return (
    <div className="absolute bg-white" style={{ right: mu(25), top: mu(org ? 23.5 : 22), width: mu(org ? 42 : 27), height: mu(org ? 30 : 33), border: `${mu(0.35)} solid ${INK}`, padding: mu(1.1) }}>
      <Portrait url={url} name={name} org={org} style={{ width: "100%", height: "100%", fontSize: mu(9) }} />
    </div>
  );
}

/** Admin preview only: shows where the logo or photo will stand. It is never printed. */
const Missing = ({ what, org = false }: { what: string; org?: boolean }) => (
  <div className="absolute grid place-items-center bg-[#fff8ec] text-center font-medium text-[#8a4b00] print:hidden" style={{ right: mu(25), top: mu(org ? 23.5 : 22), width: mu(org ? 42 : 27), height: mu(org ? 30 : 33), border: `${mu(0.45)} dashed #d08a1d`, padding: mu(2), fontSize: mu(3), lineHeight: 1.35 }}>
    <span>{what}<br />not added yet</span>
  </div>
);

export function Certificate(props: DocProps) {
  const { m, p, audience, isOrg, title, rows, url, photo, typeName, school } = useDoc(props);
  if (school) return <SchoolCertificate {...props} />;
  const look = LOOK[audience] ?? PERSON;
  return (
    <Sheet
      id={`cert-${m.id}`}
      family={look.family}
      art={look.art}
      plate={typeName}
      seal={look.seal}
      heading={look.heading}
      name={title}
      record={[["Membership number", m.member_no], ["Valid from", shortDate(m.starts_on)], ["Valid until", m.ends_on ? shortDate(m.ends_on) : "No end date"]]}
      corner={<Picture url={photo} name={title} org={isOrg} />}
      facts={isOrg ? [`Represented by ${p.full_name}${p.designation ? `, ${p.designation}` : ""}`, p.city] : rows.filter((r) => r.label !== "City").map((r) => r.value)}
      url={url}
      hint="membership number"
      foot={`Issued digitally on ${shortDate(m.activated_at ?? m.starts_on)}. Valid while the membership is active.`}
    >
      has been admitted to the {SOCIETY} as {an(typeName)} <b className="whitespace-nowrap font-semibold text-ink">{typeName}</b>, {PURPOSE[audience] ?? PURPOSE.student}
    </Sheet>
  );
}

/* ---------- Chapter certificate, and the certificate of its coordinator (A4 landscape) ---------- */

const branchOf = (c: any): string | null => (c.kind === "college" ? (c.branch === "Other" ? c.branch_other : c.branch) : null);
const placeOf = (c: any) => [c.city, c.state && c.state !== "Outside India" ? c.state : null].filter(Boolean).join(", ");
const siteOrigin = () => (typeof window === "undefined" ? "https://graas.org.in" : window.location.origin);

export function ChapterCertificate({ c, preview = false }: { c: any; preview?: boolean }) {
  const branch = branchOf(c);
  const school = c.kind === "school";
  const typeName = school ? "School Chapter" : "College Chapter";
  const logo = useLogo(c.logo_path);
  return (
    <Sheet
      id={`chap-${c.id}`}
      family="chapter"
      art="network"
      plate={typeName}
      seal="CHAPTER"
      heading="Certificate of Chapter Recognition"
      name={c.institution ?? ""}
      record={[["Chapter number", c.code], ["Valid from", shortDate(c.approved_at)], ["Valid until", c.valid_until ? shortDate(c.valid_until) : "No end date"]]}
      corner={
        // With a logo, the coordinator is named under the sentence instead.
        c.logo_path ? <Picture url={logo} name={c.institution ?? ""} org /> :
        <>
        {preview && <Missing what={`Logo of the ${school ? "school" : "college"}`} org />}
        <div className={`absolute bg-white ${preview ? "hidden print:block" : ""}`} style={{ right: mu(25), top: mu(25), width: mu(54), minHeight: mu(25), border: `${mu(0.3)} solid ${INK}`, padding: `${mu(1.6)} ${mu(2.4)}` }}>
          <p style={{ fontSize: mu(2.35), color: "#5a616b" }}>Chapter coordinator</p>
          <p className="font-semibold" style={{ fontSize: mu(String(c.head_name ?? "").length > 24 ? 3.2 : 3.6), lineHeight: 1.25, marginTop: mu(0.8) }}>{c.head_name}</p>
          {c.head_designation && <p className="text-ink2" style={{ fontSize: mu(2.9), lineHeight: 1.3, marginTop: mu(0.7) }}>{c.head_designation}</p>}
        </div>
        </>
      }
      facts={[c.logo_path && c.head_name ? `Coordinator: ${c.head_name}${c.head_designation ? `, ${c.head_designation}` : ""}` : null, placeOf(c)]}
      url={`${siteOrigin()}/m/${c.code}`}
      hint="chapter number"
      foot={`Issued digitally on ${shortDate(c.certificate_issued_at ?? c.approved_at)}. Valid while the chapter is active.`}
    >
      is recognised as a <b className="whitespace-nowrap font-semibold text-ink">{typeName}</b> of the {SOCIETY}
      {branch ? (
        <>
          , led by its <b className="font-semibold text-ink">{branch}</b> department
        </>
      ) : null}
      , to bring robotics and automation to its students.
    </Sheet>
  );
}

export type CoordinatorCert = { no: string; issued_at: string; name: string; designation?: string | null };
export function CoordinatorCertificate({ c, cert, preview = false }: { c: any; cert: CoordinatorCert; preview?: boolean }) {
  const branch = branchOf(c);
  const photo = usePhoto(c.head_user, c.coordinator?.photo_at);
  return (
    <Sheet
      id={`coord-${c.id}`}
      family="chapter"
      art="lead"
      plate="Chapter Coordinator"
      seal="COORDINATOR"
      heading="Certificate of Appointment"
      name={cert.name}
      record={[["Certificate number", cert.no], ["Issued on", shortDate(cert.issued_at)], ["Valid until", c.valid_until ? shortDate(c.valid_until) : "No end date"]]}
      corner={photo ? <Picture url={photo} name={cert.name} /> : preview && !c.coordinator?.photo_at ? <Missing what="Photo of the coordinator" /> : null}
      facts={[cert.designation, placeOf(c), c.code]}
      url={`${siteOrigin()}/verify?id=${cert.no}`}
      hint="certificate number"
      foot={`Issued digitally by the ${SOCIETY}. Valid while in office.`}
    >
      is appointed <b className="font-semibold text-ink">Coordinator</b> of the GRAAS {branch ? <b className="font-semibold text-ink">{branch}</b> : "school"} chapter at <b className="font-semibold text-ink">{c.institution}</b>, to guide its students and lead its learning, projects and events.
    </Sheet>
  );
}

/* ---------- Pledge certificate (A4 portrait): pledge completion and membership confirmation ---------- */

export function PledgeCertificate(props: DocProps & { pledge: { title: string; intro: string; points: string[] } }) {
  const { m, p, isOrg, title, url, photo, typeName, school } = useDoc(props);
  if (school) return <SchoolPledge {...props} />;
  const look = LOOK[props.a.membership.plan.audience] ?? PERSON;
  const pledged = p.pledged_at ? String(p.pledged_at).slice(0, 10) : m.starts_on;
  const k = { fontSize: pu(2.3), color: "#5a616b" } as const;
  const pts = props.pledge.points;
  const fs = pts.join(" ").length > 640 ? 2.95 : 3.25;
  return (
    <div className="overflow-x-auto pb-2">
      <style>{"@media print { @page { size: A4 portrait; margin: 0; } }"}</style>
      <div className="print-area print-cert-p mx-auto min-w-[560px] max-w-[820px]" data-pdf={`GRAAS pledge certificate ${title}`}>
        <div style={{ containerType: "inline-size" }}>
          <div className="cert-sheet relative aspect-[210/297] w-full overflow-hidden bg-white text-ink shadow-[var(--shadow-card)] ring-1 ring-line">
            <Frame family={look.family} W={210} H={297} plate={typeName} />

            {/* record, top left */}
            <div className="absolute bg-white" style={{ left: pu(24), top: pu(24), width: pu(42), border: `${pu(0.3)} solid ${INK}` }}>
              <div style={{ padding: `${pu(1.4)} ${pu(2)}`, borderBottom: `${pu(0.25)} solid #e2e4e9` }}>
                <p style={k}>Membership number</p>
                <p className="readout font-medium" style={{ fontSize: pu(2.85) }}>
                  {m.member_no}
                </p>
              </div>
              <div style={{ padding: `${pu(1.4)} ${pu(2)}` }}>
                <p style={k}>Pledge taken</p>
                <p className="readout font-medium" style={{ fontSize: pu(2.85) }}>
                  {shortDate(pledged)}
                </p>
              </div>
            </div>

            {/* photo or logo, top right */}
            <div className="absolute bg-white" style={{ right: pu(24), top: pu(22), width: pu(23), height: pu(28), border: `${pu(0.35)} solid ${INK}`, padding: pu(0.9) }}>
              <Portrait url={photo} name={title} org={isOrg} style={{ width: "100%", height: "100%", fontSize: pu(8) }} />
            </div>

            {/* the Society */}
            <div className="absolute inset-x-0 text-center" style={{ top: pu(25) }}>
              <Lockup u={pu} scale={1.2} />
              <div className="flex items-center justify-center" style={{ gap: pu(2), marginTop: pu(3.5) }}>
                <span style={{ width: pu(18), height: pu(0.25), background: "#b7babf" }} />
                <span className="rounded-full bg-go" style={{ width: pu(1.6), height: pu(1.6) }} />
                <span style={{ width: pu(18), height: pu(0.25), background: "#b7babf" }} />
              </div>
            </div>

            {/* title and statement */}
            <div className="absolute inset-x-0 text-center" style={{ top: pu(60), fontFamily: SERIF }}>
              <h2 className="font-semibold" style={{ fontSize: pu(10.5), letterSpacing: "-0.01em", lineHeight: 1 }}>
                Certificate of Pledge
              </h2>
              <p className="text-ink2" style={{ fontSize: pu(4.2), marginTop: pu(2.6) }}>
                and confirmation of membership
              </p>
              <p className="italic text-ink2" style={{ fontSize: pu(4), marginTop: pu(7) }}>
                This is to certify that
              </p>
              <p className="mx-auto font-semibold" style={{ fontSize: pu(title.length > 30 ? 7 : 8.8), marginTop: pu(2.5), lineHeight: 1.05, maxWidth: pu(160), textWrap: "balance" }}>
                {title}
              </p>
              <div className="mx-auto bg-ink" style={{ width: pu(120), height: pu(0.3), marginTop: pu(3) }} />
              <p className="mx-auto text-ink2" style={{ fontSize: pu(3.7), lineHeight: 1.5, width: pu(160), marginTop: pu(4), textWrap: "balance" }}>
                {an(typeName)} <b className="whitespace-nowrap font-semibold text-ink">{typeName}</b> of the {SOCIETY}{isOrg ? `, represented by ${p.full_name}` : ""}, took the GRAAS Member Pledge on <b className="whitespace-nowrap font-semibold text-ink">{shortDate(pledged)}</b>. {m.ends_on ? <>Membership valid until <b className="whitespace-nowrap font-semibold text-ink">{shortDate(m.ends_on)}</b>.</> : "The membership has no end date."}
              </p>
            </div>

            {/* the pledge */}
            <div className="absolute bg-white" style={{ left: pu(28), right: pu(28), top: pu(136), border: `${pu(0.3)} solid #e2e4e9`, borderTop: `${pu(0.8)} solid #02ae3e`, padding: `${pu(5)} ${pu(7)} ${pu(5.5)}` }}>
              <p className="font-semibold" style={{ fontFamily: SERIF, fontSize: pu(4.4) }}>
                {props.pledge.title}
              </p>
              <p className="font-medium" style={{ fontSize: pu(3.3), marginTop: pu(1.8) }}>
                {props.pledge.intro}
              </p>
              <ul style={{ marginTop: pu(2.6), display: "grid", gap: pu(1.9) }}>
                {pts.map((x) => (
                  <li key={x} className="flex text-ink2" style={{ gap: pu(2.6), fontSize: pu(fs), lineHeight: 1.4 }}>
                    <span aria-hidden="true" className="shrink-0 rotate-45 bg-go" style={{ width: pu(1.6), height: pu(1.6), marginTop: pu(1.6) }} />
                    <span>
                      <b className="font-semibold text-ink">{x.split(" ")[0]}</b> {x.split(" ").slice(1).join(" ")}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* robot arm, seal, verify */}
            <Drawing art={look.art} u={pu} k={look.art === "arm" ? 0.68 : 0.6} left={21} bottom={19.5} />
            <div className="absolute inset-x-0 text-center" style={{ bottom: pu(20) }}>
              <Seal id={`seal-pledge-${m.id}`} word={look.seal} style={{ width: pu(30), height: pu(30), display: "block", margin: "0 auto" }} />
              <p className="text-slate7" style={{ fontSize: pu(2.2), marginTop: pu(1) }}>
                Issued digitally by the {SOCIETY}
              </p>
            </div>
            <div className="absolute flex flex-col items-end" style={{ right: pu(24), bottom: pu(23), gap: pu(1.5) }}>
              <Qr value={url} size={220} style={{ width: pu(21), height: pu(21), display: "block", border: `${pu(0.25)} solid #e2e4e9` }} />
              <p className="text-right" style={{ ...k, fontSize: pu(2.1) }}>
                Scan to verify, or visit
                <br />
                graas.org.in/verify
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Participation certificate (A4 landscape), for attendees of GRAAS events ---------- */

export function ParticipationCertificate({ name, memberNo, e, regId, photo, school }: { name: string; memberNo?: string | null; e: any; regId: string; photo?: { id: string; stamp: string | null }; school?: { study_year?: string | null; organisation?: string | null } | null }) {
  const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }).format(new Date(e.starts_at));
  const certNo = `GRAAS-PC-${regId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  // The code opens the check page for this certificate itself: the name on it, the event and the date.
  const url = `${siteOrigin()}/verify?id=${certNo}`;
  const img = usePhoto(photo?.id, photo?.stamp);
  if (school) return <SchoolParticipation name={name} memberNo={memberNo} e={e} certNo={certNo} day={day} url={url} photo={img} regId={regId} study={school} />;
  const kind = String(e.kind_label ?? "event");
  const where = e.mode === "online" ? "online" : `at ${[e.venue, e.city].filter(Boolean).join(", ")}`;
  return (
    <Sheet
      id={`pc-${regId}`}
      family="learning"
      art="stage"
      plate={kind}
      seal="PARTICIPATION"
      heading="Certificate of Participation"
      name={name}
      record={[["Certificate number", certNo], memberNo ? ["Membership number", memberNo] : ["Event", e.ref]]}
      corner={photo ? <Picture url={img} name={name} /> : null}
      facts={[e.speaker_name && `${e.kind === "competition" ? "Judge" : "Speaker"}: ${e.speaker_name}${e.speaker_title ? `, ${e.speaker_title}` : ""}`]}
      url={url}
      hint="certificate number"
      foot={`Issued digitally by the ${SOCIETY}.`}
      dense={`${e.title}${where}${e.host?.name ?? ""}`.length > 95}
    >
      took part in <b className="font-semibold text-ink">{e.title}</b>, {an(kind)} {kind.toLowerCase()} held {where} on{" "}
      <b className="font-semibold text-ink">{day}</b>, organised by {e.host?.name && e.host.name !== "GRAAS" ? `${e.host.name} with ` : ""}the {SOCIETY}.
    </Sheet>
  );
}
