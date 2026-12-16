"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { phoneText } from "@/lib/format";
import "@fontsource/ibm-plex-serif/400.css";
import "@fontsource/ibm-plex-serif/400-italic.css";
import "@fontsource/ibm-plex-serif/600.css";
import type { ReactNode } from "react";
import { shortDate } from "@/lib/money";
import { usePhoto } from "./Details";
import { CardShell, INK, Lockup, Portrait, RobotArm, SERIF, Seal, bandD, cu, mu, pu, rosetteD, useDoc, type DocProps } from "./DocKit";
import Qr from "./Qr";
import { SchoolCertificate, SchoolIdBack, SchoolIdFront, SchoolParticipation, SchoolPledge } from "./SchoolDocs";

/*
 * Member ID card and certificate, in the design Sagar approved on 25 Nov 2026 (formal set):
 * the official GRAAS logo unchanged, a six-axis robot arm drawn in line art, a fine-line (guilloche) border,
 * a round seal carrying the logo, and no signatures. Everything is drawn from the member's current
 * profile and membership type. Sizes are container units, so the same design prints at true size:
 * the card at 85.6 x 54 mm and the certificate on A4 landscape.
 */

let frameCache: { bands: string; corners: string; bg: string } | null = null;
export function certFrame() {
  if (frameCache) return frameCache;
  frameCache = {
    bands: bandD(13, 11.5, 284, 11.5, 2.3, 7, 4) + bandD(13, 198.5, 284, 198.5, 2.3, 7, 4) + bandD(11.5, 13, 11.5, 197, 2.3, 7, 4) + bandD(285.5, 13, 285.5, 197, 2.3, 7, 4),
    corners: [[11.5, 11.5], [285.5, 11.5], [11.5, 198.5], [285.5, 198.5]].map(([x, y]) => rosetteD(x, y, 3.4, 0.9, 8, 5, 240)).join(""),
    bg: rosetteD(148.5, 112, 62, 6, 18, 14) + rosetteD(148.5, 112, 44, 4, 14, 10),
  };
  return frameCache;
}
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
    <div className="print-area print-id grid gap-6 lg:grid-cols-2">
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


export function Certificate(props: DocProps) {
  const { m, p, audience, isOrg, title, rows, url, photo, typeName, school } = useDoc(props);
  if (school) return <SchoolCertificate {...props} />;
  const f = certFrame();
  const issued = m.activated_at ?? m.starts_on;
  const details = isOrg ? [`Represented by ${p.full_name}${p.designation ? `, ${p.designation}` : ""}`] : rows.filter((r) => r.label !== "City").map((r) => r.value);
  const an = audience === "industry" || audience === "institution" ? "an" : "a";
  const k = { fontSize: mu(2.35), color: "#5a616b" } as const;
  const v = { fontSize: mu(3.1) } as const;
  return (
    <div className="overflow-x-auto pb-2">
      {/* Only while the certificate is on screen: print it on A4 landscape, edge to edge. */}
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

            {/* membership record, top left */}
            <div className="absolute bg-white" style={{ left: mu(25), top: mu(25), width: mu(52), border: `${mu(0.3)} solid ${INK}` }}>
              <div style={{ padding: `${mu(1.6)} ${mu(2.4)}`, borderBottom: `${mu(0.25)} solid #e2e4e9` }}>
                <p style={k}>Membership number</p>
                <p className="readout font-medium" style={{ fontSize: mu(3.4) }}>
                  {m.member_no}
                </p>
              </div>
              <div className="grid grid-cols-2">
                <div style={{ padding: `${mu(1.6)} ${mu(2.4)}`, borderRight: `${mu(0.25)} solid #e2e4e9` }}>
                  <p style={k}>Valid from</p>
                  <p className="readout font-medium" style={v}>
                    {shortDate(m.starts_on)}
                  </p>
                </div>
                <div style={{ padding: `${mu(1.6)} ${mu(2.4)}` }}>
                  <p style={k}>Valid until</p>
                  <p className="readout font-medium" style={v}>
                    {m.ends_on ? shortDate(m.ends_on) : "No end date"}
                  </p>
                </div>
              </div>
            </div>

            {/* photo or logo, top right */}
            <div className="absolute bg-white" style={{ right: mu(25), top: mu(22), width: mu(27), height: mu(33), border: `${mu(0.35)} solid ${INK}`, padding: mu(1.1) }}>
              <Portrait url={photo} name={title} org={isOrg} style={{ width: "100%", height: "100%", fontSize: mu(9) }} />
            </div>

            {/* the Society */}
            <div className="absolute inset-x-0 text-center" style={{ top: mu(23) }}>
              <Lockup u={mu} scale={1.45} />
              <div className="flex items-center justify-center" style={{ gap: mu(2), marginTop: mu(4) }}>
                <span style={{ width: mu(24), height: mu(0.25), background: "#b7babf" }} />
                <span className="rounded-full bg-go" style={{ width: mu(1.8), height: mu(1.8) }} />
                <span style={{ width: mu(24), height: mu(0.25), background: "#b7babf" }} />
              </div>
            </div>

            {/* the statement */}
            <div className="absolute inset-x-0 text-center" style={{ top: mu(58), fontFamily: SERIF }}>
              <h2 className="font-semibold" style={{ fontSize: mu(12.5), letterSpacing: "-0.01em", lineHeight: 1 }}>
                Certificate of Membership
              </h2>
              <p className="italic text-ink2" style={{ fontSize: mu(4.6), marginTop: mu(7) }}>
                This is to certify that
              </p>
              <p className="mx-auto font-semibold" style={{ fontSize: mu(title.length > 34 ? 8.5 : 11), marginTop: mu(3), lineHeight: 1.05, maxWidth: mu(205) }}>
                {title}
              </p>
              <div className="mx-auto bg-ink" style={{ width: mu(150), height: mu(0.3), marginTop: mu(3.2) }} />
              <p className="mx-auto text-ink2" style={{ fontSize: mu(4.3), lineHeight: 1.5, width: mu(200), marginTop: mu(4.5) }}>
                has been admitted as {an} <b className="font-semibold text-ink">{typeName}</b> of the Global Robotics And Automation Society and is entitled to the rights and privileges of membership, subject to the Membership rules of the Society.
              </p>
              {details.length > 0 && (
                <p className="flex flex-wrap items-center justify-center font-medium" style={{ fontFamily: "var(--font-sans)", fontSize: mu(3.5), marginTop: mu(3.2), gap: mu(2.4) }}>
                  {details.map((d, i) => (
                    <span key={d} className="contents">
                      {i > 0 && <span className="inline-block rounded-full bg-go" style={{ width: mu(1.3), height: mu(1.3) }} />}
                      <span>{d}</span>
                    </span>
                  ))}
                </p>
              )}
            </div>

            {/* robot arm, bottom left */}
            <RobotArm sw={1.9} style={{ position: "absolute", left: mu(21), bottom: mu(19.6), width: mu(62) }} />

            {/* seal, centre */}
            <div className="absolute inset-x-0 text-center" style={{ bottom: mu(20) }}>
              <Seal id={`seal-cert-${m.id}`} style={{ width: mu(38), height: mu(38), display: "block", margin: "0 auto" }} />
              <p className="text-slate7" style={{ fontSize: mu(2.5), marginTop: mu(1.2) }}>
                Issued {shortDate(issued)}, digitally, by the Global Robotics And Automation Society
              </p>
            </div>

            {/* verify, bottom right */}
            <div className="absolute flex items-end" style={{ right: mu(25), bottom: mu(24), gap: mu(3) }}>
              <div className="text-right" style={{ paddingBottom: mu(0.6) }}>
                <p className="font-semibold" style={{ fontSize: mu(3) }}>
                  Scan to verify
                </p>
                <p style={{ ...k, marginTop: mu(0.6) }}>
                  or visit graas.org.in/verify
                  <br />
                  and enter the membership number
                </p>
              </div>
              <Qr value={url} size={240} style={{ width: mu(25), height: mu(25), display: "block", border: `${mu(0.25)} solid #e2e4e9` }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Chapter certificate (A4 landscape), same frame as the member certificate ---------- */

export function ChapterCertificate({ c }: { c: any }) {
  const f = certFrame();
  const origin = typeof window === "undefined" ? "https://graas.org.in" : window.location.origin;
  const url = `${origin}/m/${c.code}`;
  const branch = c.kind === "college" ? (c.branch === "Other" ? c.branch_other : c.branch) : null;
  const typeName = c.kind === "school" ? "School Chapter" : "College Chapter";
  const k = { fontSize: mu(2.35), color: "#5a616b" } as const;
  const v = { fontSize: mu(3.1) } as const;
  const title: string = c.institution ?? "";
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
              <div style={{ padding: `${mu(1.6)} ${mu(2.4)}`, borderBottom: `${mu(0.25)} solid #e2e4e9` }}>
                <p style={k}>Chapter number</p>
                <p className="readout font-medium" style={{ fontSize: mu(3.4) }}>
                  {c.code}
                </p>
              </div>
              <div className="grid grid-cols-2">
                <div style={{ padding: `${mu(1.6)} ${mu(2.4)}`, borderRight: `${mu(0.25)} solid #e2e4e9` }}>
                  <p style={k}>Valid from</p>
                  <p className="readout font-medium" style={v}>
                    {shortDate(c.approved_at)}
                  </p>
                </div>
                <div style={{ padding: `${mu(1.6)} ${mu(2.4)}` }}>
                  <p style={k}>Valid until</p>
                  <p className="readout font-medium" style={v}>
                    {c.valid_until ? shortDate(c.valid_until) : "No end date"}
                  </p>
                </div>
              </div>
            </div>

            <div className="absolute flex items-center justify-center bg-white" style={{ right: mu(25), top: mu(22), width: mu(30), height: mu(33), border: `${mu(0.35)} solid ${INK}`, padding: mu(2) }}>
              <Seal id={`seal-chap-${c.id}`} ring={false} style={{ width: "100%", height: "auto", display: "block" }} />
            </div>

            <div className="absolute inset-x-0 text-center" style={{ top: mu(23) }}>
              <Lockup u={mu} scale={1.45} />
              <div className="flex items-center justify-center" style={{ gap: mu(2), marginTop: mu(4) }}>
                <span style={{ width: mu(24), height: mu(0.25), background: "#b7babf" }} />
                <span className="rounded-full bg-go" style={{ width: mu(1.8), height: mu(1.8) }} />
                <span style={{ width: mu(24), height: mu(0.25), background: "#b7babf" }} />
              </div>
            </div>

            <div className="absolute inset-x-0 text-center" style={{ top: mu(58), fontFamily: SERIF }}>
              <h2 className="font-semibold" style={{ fontSize: mu(12.5), letterSpacing: "-0.01em", lineHeight: 1 }}>
                Certificate of Membership
              </h2>
              <p className="italic text-ink2" style={{ fontSize: mu(4.6), marginTop: mu(7) }}>
                This is to certify that
              </p>
              <p className="mx-auto font-semibold" style={{ fontSize: mu(title.length > 40 ? 7.5 : title.length > 30 ? 9 : 11), marginTop: mu(3), lineHeight: 1.05, maxWidth: mu(205) }}>
                {title}
              </p>
              <div className="mx-auto bg-ink" style={{ width: mu(150), height: mu(0.3), marginTop: mu(3.2) }} />
              <p className="mx-auto text-ink2" style={{ fontSize: mu(4.3), lineHeight: 1.5, width: mu(205), marginTop: mu(4.5) }}>
                {branch ? (
                  <>
                    through its <b className="font-semibold text-ink">{branch}</b> department,{" "}
                  </>
                ) : null}
                has been admitted as a <b className="font-semibold text-ink">{typeName}</b> of the Global Robotics And Automation Society, with the rights and duties of a chapter under the Membership rules of the Society.
              </p>
              <p className="flex flex-wrap items-center justify-center font-medium" style={{ fontFamily: "var(--font-sans)", fontSize: mu(3.5), marginTop: mu(3.2), gap: mu(2.4) }}>
                <span>Coordinator: {c.head_name}{c.head_designation ? `, ${c.head_designation}` : ""}</span>
                {c.city && (
                  <>
                    <span className="inline-block rounded-full bg-go" style={{ width: mu(1.3), height: mu(1.3) }} />
                    <span>{c.city}{c.state && c.state !== "Outside India" ? `, ${c.state}` : ""}</span>
                  </>
                )}
              </p>
            </div>

            <RobotArm sw={1.9} style={{ position: "absolute", left: mu(21), bottom: mu(19.6), width: mu(62) }} />

            <div className="absolute inset-x-0 text-center" style={{ bottom: mu(20) }}>
              <Seal id={`seal-chapcert-${c.id}`} style={{ width: mu(38), height: mu(38), display: "block", margin: "0 auto" }} />
              <p className="text-slate7" style={{ fontSize: mu(2.5), marginTop: mu(1.2) }}>
                Issued {shortDate(c.approved_at)}, digitally, by the Global Robotics And Automation Society
              </p>
            </div>

            <div className="absolute flex items-end" style={{ right: mu(25), bottom: mu(24), gap: mu(3) }}>
              <div className="text-right" style={{ paddingBottom: mu(0.6) }}>
                <p className="font-semibold" style={{ fontSize: mu(3) }}>
                  Scan to verify
                </p>
                <p style={{ ...k, marginTop: mu(0.6) }}>
                  or visit graas.org.in/verify
                  <br />
                  and enter the chapter number
                </p>
              </div>
              <Qr value={url} size={240} style={{ width: mu(25), height: mu(25), display: "block", border: `${mu(0.25)} solid #e2e4e9` }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Pledge certificate (A4 portrait): pledge completion and membership confirmation ---------- */

let portraitCache: { bands: string; corners: string; bg: string } | null = null;
function portraitFrame() {
  if (portraitCache) return portraitCache;
  portraitCache = {
    bands: bandD(13, 11.5, 197, 11.5, 2.3, 7, 4) + bandD(13, 285.5, 197, 285.5, 2.3, 7, 4) + bandD(11.5, 13, 11.5, 284, 2.3, 7, 4) + bandD(198.5, 13, 198.5, 284, 2.3, 7, 4),
    corners: [[11.5, 11.5], [198.5, 11.5], [11.5, 285.5], [198.5, 285.5]].map(([x, y]) => rosetteD(x, y, 3.4, 0.9, 8, 5, 240)).join(""),
    bg: rosetteD(105, 165, 58, 6, 18, 14) + rosetteD(105, 165, 40, 4, 14, 10),
  };
  return portraitCache;
}

export function PledgeCertificate(props: DocProps & { pledge: { title: string; intro: string; points: string[] } }) {
  const { m, p, isOrg, title, url, photo, typeName, school } = useDoc(props);
  if (school) return <SchoolPledge {...props} />;
  const f = portraitFrame();
  const pledged = p.pledged_at ? String(p.pledged_at).slice(0, 10) : m.starts_on;
  const k = { fontSize: pu(2.3), color: "#5a616b" } as const;
  const an = /^[AEIOU]/i.test(typeName) ? "an" : "a";
  const pts = props.pledge.points;
  const fs = pts.join(" ").length > 640 ? 2.95 : 3.25;
  return (
    <div className="overflow-x-auto pb-2">
      <style>{"@media print { @page { size: A4 portrait; margin: 0; } }"}</style>
      <div className="print-area print-cert-p mx-auto min-w-[560px] max-w-[820px]">
        <div style={{ containerType: "inline-size" }}>
          <div className="cert-sheet relative aspect-[210/297] w-full overflow-hidden bg-white text-ink shadow-[var(--shadow-card)] ring-1 ring-line">
            <svg viewBox="0 0 210 297" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              <path d={f.bg} fill="none" stroke={INK} strokeWidth="0.12" opacity="0.07" />
              <rect x="7" y="7" width="196" height="283" fill="none" stroke={INK} strokeWidth="0.6" />
              <path d={f.bands} fill="none" stroke="#5a616b" strokeWidth="0.22" />
              <rect x="16" y="16" width="178" height="265" fill="none" stroke={INK} strokeWidth="0.35" />
              <rect x="17.4" y="17.4" width="175.2" height="262.2" fill="none" stroke="#02ae3e" strokeWidth="0.3" />
              {[[11.5, 11.5], [198.5, 11.5], [11.5, 285.5], [198.5, 285.5]].map(([x, y]) => (
                <g key={`${x}-${y}`}>
                  <circle cx={x} cy={y} r="5" fill="#fff" stroke={INK} strokeWidth="0.35" />
                  <circle cx={x} cy={y} r="1" fill="#02ae3e" />
                </g>
              ))}
              <path d={f.corners} fill="none" stroke={INK} strokeWidth="0.18" />
            </svg>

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
              <p className="font-medium uppercase text-go-deep" style={{ fontFamily: "var(--font-sans)", fontSize: pu(2.6), letterSpacing: "0.16em", marginTop: pu(3) }}>
                and membership confirmation
              </p>
              <p className="italic text-ink2" style={{ fontSize: pu(4), marginTop: pu(7) }}>
                This is to certify that
              </p>
              <p className="mx-auto font-semibold" style={{ fontSize: pu(title.length > 30 ? 7 : 8.8), marginTop: pu(2.5), lineHeight: 1.05, maxWidth: pu(160) }}>
                {title}
              </p>
              <div className="mx-auto bg-ink" style={{ width: pu(120), height: pu(0.3), marginTop: pu(3) }} />
              <p className="mx-auto text-ink2" style={{ fontSize: pu(3.7), lineHeight: 1.5, width: pu(160), marginTop: pu(4) }}>
                {an} <b className="font-semibold text-ink">{typeName}</b> of the Global Robotics And Automation Society, has taken the GRAAS Member Pledge on{" "}
                <b className="font-semibold text-ink">{shortDate(pledged)}</b>. This certificate confirms the membership, valid {m.ends_on ? <>until <b className="font-semibold text-ink">{shortDate(m.ends_on)}</b></> : "with no end date"}.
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
            <RobotArm sw={1.9} style={{ position: "absolute", left: pu(21), bottom: pu(19.5), width: pu(42) }} />
            <div className="absolute inset-x-0 text-center" style={{ bottom: pu(20) }}>
              <Seal id={`seal-pledge-${m.id}`} style={{ width: pu(30), height: pu(30), display: "block", margin: "0 auto" }} />
              <p className="text-slate7" style={{ fontSize: pu(2.2), marginTop: pu(1) }}>
                Issued digitally by the Global Robotics And Automation Society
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
  const f = certFrame();
  const origin = typeof window === "undefined" ? "https://graas.org.in" : window.location.origin;
  const k = { fontSize: mu(2.35), color: "#5a616b" } as const;
  const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }).format(new Date(e.starts_at));
  const certNo = `GRAAS-PC-${regId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  // The code opens the check page for this certificate itself: the name on it, the event and the date.
  const url = `${origin}/verify?id=${certNo}`;
  const img = usePhoto(photo?.id, photo?.stamp);
  if (school) return <SchoolParticipation name={name} memberNo={memberNo} e={e} certNo={certNo} day={day} url={url} photo={img} regId={regId} study={school} />;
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
              <div style={{ padding: `${mu(1.6)} ${mu(2.4)}`, borderBottom: `${mu(0.25)} solid #e2e4e9` }}>
                <p style={k}>Certificate number</p>
                <p className="readout font-medium" style={{ fontSize: mu(3.1) }}>
                  {certNo}
                </p>
              </div>
              <div style={{ padding: `${mu(1.6)} ${mu(2.4)}` }}>
                <p style={k}>{memberNo ? "Membership number" : "Event"}</p>
                <p className="readout font-medium" style={{ fontSize: mu(3.1) }}>
                  {memberNo ?? e.ref}
                </p>
              </div>
            </div>
            {photo && (
              <div className="absolute bg-white" style={{ right: mu(25), top: mu(22), width: mu(27), height: mu(33), border: `${mu(0.35)} solid ${INK}`, padding: mu(1.1) }}>
                <Portrait url={img} name={name} org={false} style={{ width: "100%", height: "100%", fontSize: mu(9) }} />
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
              <h2 className="font-semibold" style={{ fontSize: mu(12), letterSpacing: "-0.01em", lineHeight: 1 }}>
                Certificate of Participation
              </h2>
              <p className="italic text-ink2" style={{ fontSize: mu(4.6), marginTop: mu(7) }}>
                This is to certify that
              </p>
              <p className="mx-auto font-semibold" style={{ fontSize: mu(name.length > 34 ? 8.5 : 11), marginTop: mu(3), lineHeight: 1.05, maxWidth: mu(205) }}>
                {name}
              </p>
              <div className="mx-auto bg-ink" style={{ width: mu(150), height: mu(0.3), marginTop: mu(3.2) }} />
              <p className="mx-auto text-ink2" style={{ fontSize: mu(4.3), lineHeight: 1.5, width: mu(210), marginTop: mu(4.5) }}>
                participated in the {String(e.kind_label ?? "event").toLowerCase()} <b className="font-semibold text-ink">{e.title}</b>, held {e.mode === "online" ? "online" : `at ${[e.venue, e.city].filter(Boolean).join(", ")}`} on{" "}
                <b className="font-semibold text-ink">{day}</b>, organised by {e.host?.name && e.host.name !== "GRAAS" ? `${e.host.name} with ` : ""}the Global Robotics And Automation Society.
              </p>
              {e.speaker_name && (
                <p className="font-medium" style={{ fontFamily: "var(--font-sans)", fontSize: mu(3.4), marginTop: mu(3.2) }}>
                  {e.kind === "competition" ? "Judge" : "Speaker"}: {e.speaker_name}
                  {e.speaker_title ? `, ${e.speaker_title}` : ""}
                </p>
              )}
            </div>
            <RobotArm sw={1.9} style={{ position: "absolute", left: mu(21), bottom: mu(19.6), width: mu(62) }} />
            <div className="absolute inset-x-0 text-center" style={{ bottom: mu(20) }}>
              <Seal id={`seal-pc-${regId}`} style={{ width: mu(38), height: mu(38), display: "block", margin: "0 auto" }} />
              <p className="text-slate7" style={{ fontSize: mu(2.5), marginTop: mu(1.2) }}>
                Issued digitally by the Global Robotics And Automation Society
              </p>
            </div>
            <div className="absolute flex items-end" style={{ right: mu(25), bottom: mu(24), gap: mu(3) }}>
              <div className="text-right" style={{ paddingBottom: mu(0.6) }}>
                <p className="font-semibold" style={{ fontSize: mu(3) }}>
                  Scan to verify
                </p>
                <p style={{ ...k, marginTop: mu(0.6) }}>
                  graas.org.in/verify
                </p>
              </div>
              <Qr value={url} size={240} style={{ width: mu(25), height: mu(25), display: "block", border: `${mu(0.25)} solid #e2e4e9` }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
