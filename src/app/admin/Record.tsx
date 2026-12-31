"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import PasswordInput from "@/components/ui/PasswordInput";
import { useCallback, useEffect, useMemo, useState } from "react";
import { portal } from "@/lib/browser";
import { phoneHref, phoneText } from "@/lib/format";
import { STATUS_LABEL, effectiveStatus, inr, shortDate } from "@/lib/money";
import { isIndividual, isMinor, isSchoolStudent, usePhoto } from "@/components/member/Details";
import LoginSlips, { makeSlips, type Slip } from "@/components/member/LoginSlips";
import { Certificate, ChapterCertificate, CoordinatorCertificate, IdCards, ParticipationCertificate, PledgeCertificate } from "@/components/member/MemberDocs";
import { usePledge } from "@/components/member/Pledge";
import { LabCertificate } from "@/components/member/SchoolDocs";
import { ProLabCertificate, SkillCertificate } from "@/components/engage/EngageDocs";
import { SERIES } from "@/lib/lab";
import { LEVEL_NAME, PRO_PARTS, type ProLevel } from "@/lib/prolab";
import { LANGS } from "@/lib/lab-lang/card";
import ProfileView, { strength } from "@/components/member/ProfileView";
import Resume from "@/components/member/Resume";
import { Receipt, missingForCertificate } from "@/components/member/AccountApp";
import { Badge, Msg, STATUS_TONE, downloadCsv, istToday, lbl, navParams, sb, small, type Tone } from "./shared";
import { EditMember } from "./Manage";
import { Composer } from "./FollowUps";
import { DocRow } from "./Documents";
import { UserChanges } from "./Corrections";
import { TypeSelect } from "./TypeSelect";
import { inType } from "@/lib/numbers";
import { SortBox, SortTh, useSort, type SortCol } from "@/components/ui/Sort";
import Loader from "@/components/site/Loader";
import PrintSave from "@/components/ui/PrintSave";

/*
 * Full user record (14 Dec 2026, Sagar: "all details of all users should be accessible, from their documentation to
 * certificates, ID, everything"). One screen per account: details, every membership, the member ID card and every
 * certificate (ready to print), uploaded documents and photo, career profile and resume, payments and receipts,
 * events, opportunities, chapter, help requests, emails and WhatsApp, login and change history.
 * Data comes from public.staff_user_record (super admin and membership desk only); each opening is written to the
 * activity log. Files open through short-lived links under the existing storage rules.
 */

export const FULL_RECORD_ROLES = ["super_admin", "membership_desk"];

const when = (v: string | null | undefined) => (v ? new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "");
const words = (v: string | null | undefined) => (v ? v.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "");
const ROLE_NAME: Record<string, string> = { super_admin: "Super admin", membership_desk: "Membership desk", chapter_manager: "Chapter manager", event_manager: "Event manager", finance: "Finance", communications: "Communications", support: "Support", regional_coordinator: "Regional coordinator", moderator: "Moderator" };
const AUD_NAME: Record<string, string> = { student: "Student", professional: "Professional", institution: "Institution", industry: "Industry" };

function Item({ k, v, wide = false }: { k: string; v: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="text-xs text-ink2">{k}</dt>
      <dd className="break-words font-medium">{v === null || v === undefined || v === "" || v === false ? "—" : v}</dd>
    </div>
  );
}
function Plate({ title, note, children, className = "" }: { title: string; note?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`plate p-5 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-semibold">{title}</h4>
        {note && <span className="text-sm text-ink2">{note}</span>}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-ink2">{children}</p>;
}
function Grid({ children }: { children: React.ReactNode }) {
  return <dl className="grid grid-cols-2 gap-x-5 gap-y-3 text-[0.95rem] lg:grid-cols-3">{children}</dl>;
}

/* ---------- Membership: dates, staff note and the desk's actions (shared with Members) ---------- */

const ACTIONS: Record<string, { label: string; needs: "none" | "note" | "months"; hint: string; superOnly?: boolean; when: string[] }> = {
  approve: { label: "Approve application", needs: "none", hint: "The applicant can then pay.", when: ["pending_approval"] },
  reject: { label: "Reject application", needs: "note", hint: "Reason, shown to the applicant", when: ["pending_approval", "pending_payment"] },
  complimentary: { label: "Activate without payment", needs: "note", hint: "Why this membership is free of charge (kept on record)", superOnly: true, when: ["pending_approval", "pending_payment"] },
  suspend: { label: "Suspend", needs: "note", hint: "Reason, shown to the member", when: ["active"] },
  reinstate: { label: "Reinstate", needs: "none", hint: "The membership becomes active again.", when: ["suspended"] },
  extend: { label: "Extend validity", needs: "months", hint: "Why it is being extended (kept on record)", when: ["active", "suspended"] },
  cancel: { label: "Close membership", needs: "note", hint: "Reason, shown to the member", when: ["pending_approval", "pending_payment", "active", "suspended"] },
};

export function MembershipPanel({ row, role, onChanged }: { row: any; role: string; onChanged: (msg?: string) => void }) {
  const [act, setAct] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [months, setMonths] = useState("12");
  const [staffNote, setStaffNote] = useState(row.staff_note ?? "");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const canAct = role === "super_admin" || role === "membership_desk";
  const available = Object.entries(ACTIONS).filter(([, a]) => a.when.includes(row.status) && (!a.superOnly || role === "super_admin"));

  async function run(action: string, n: string | null = null, m: number | null = null) {
    setMsg(null);
    const { data, error } = await sb().rpc("staff_membership_action", { p_id: row.id, p_action: action, p_note: n, p_months: m });
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? error?.message ?? "That did not work." });
    setAct(null);
    setNote("");
    setMsg({ tone: "good", text: action === "note" ? "Note saved." : "Done." });
    onChanged();
  }

  async function makeSchool() {
    setMsg(null);
    const { data, error } = await sb().rpc("staff_make_school_student", { p_membership: row.id });
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "That did not work." });
    setMsg({ tone: "good", text: "Now a School Student. Check the class and school under Details." });
    onChanged();
  }

  return (
    <>
      <Plate title="Membership" note={row.plan?.name}>
        {msg && <div className="mb-3"><Msg tone={msg.tone}>{msg.text}</Msg></div>}
        <Grid>
          <Item k="Plan" v={row.plan?.name} />
          <Item
            k="Member number"
            v={
              row.member_no && (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="readout">{row.member_no}</span>
                  <a className="text-sm font-semibold underline" href={`/m/${row.member_no}`} target="_blank" rel="noreferrer">
                    GRAAS page
                  </a>
                </span>
              )
            }
          />
          {row.earlier_no && <Item k="Earlier number (still opens this record)" v={<span className="readout">{row.earlier_no}</span>} />}
          <Item k="Applied" v={shortDate(row.applied_at)} />
          <Item k="Verified" v={row.approved_at ? `${shortDate(row.approved_at)}${row.approved_by_email ? `, ${row.approved_by_email}` : ""}` : ""} />
          <Item k="Active from" v={shortDate(row.starts_on)} />
          <Item k="Valid until" v={row.status === "active" && !row.ends_on ? "No end date" : shortDate(row.ends_on)} />
          <Item k="Organisation on the application" v={row.organisation} />
          <Item k="Fee" v={row.is_complimentary ? "No fee charged" : ""} />
          <Item k="Reason on record" v={row.decision_reason} />
        </Grid>
        <label className={`${lbl} mt-4`}>
          Staff note (not shown to the member)
          <textarea className="field min-h-20" value={staffNote} onChange={(e) => setStaffNote(e.target.value)} disabled={!canAct} />
        </label>
        {canAct && (
          <button type="button" className={`${small} mt-2`} onClick={() => run("note", staffNote)}>
            Save note
          </button>
        )}
      </Plate>
      {canAct && (
        <div className="plate grid gap-4 p-5">
          <h4 className="font-semibold">Membership actions</h4>
          <div className="flex flex-wrap gap-2">
            {available.map(([k, a]) => (
              <button key={k} type="button" className={`${small} ${act === k ? "!border-ink" : ""}`} onClick={() => (a.needs === "none" ? run(k) : setAct(act === k ? null : k))}>
                {a.label}
              </button>
            ))}
            {row.plan?.code === "student-annual" && ["active", "pending_payment", "pending_approval"].includes(row.status) && (
              <button type="button" className={small} onClick={makeSchool} title="For a school student who was added as a Student by mistake. Free; the member number stays the same.">
                Change to School Student (free)
              </button>
            )}
            {available.length === 0 && <p className="text-sm text-ink2">This membership is closed. The person can apply again from their account.</p>}
          </div>
          {act && ACTIONS[act].needs !== "none" && (
            <div className="grid gap-3 rounded-2xl bg-cobalt-soft p-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
                {ACTIONS[act].needs === "months" && (
                  <label className={lbl}>
                    Months to add
                    <input className="field !min-h-10 w-28" type="number" min={1} max={60} value={months} onChange={(e) => setMonths(e.target.value)} />
                  </label>
                )}
                <label className={`${lbl} ${ACTIONS[act].needs === "months" ? "" : "sm:col-span-2"}`}>
                  {ACTIONS[act].hint}
                  <input className="field !min-h-10" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
                </label>
              </div>
              <button type="button" className="btn btn-go !min-h-10 !py-2" onClick={() => run(act, note, ACTIONS[act].needs === "months" ? Number(months) : null)}>
                {ACTIONS[act].label}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/* ---------- Tabs ---------- */

function Overview({ r, role, reload, go }: { r: any; role: string; reload: (m?: string) => void; go: (t: string) => void }) {
  const p = r.profile;
  const today = r.today ?? istToday();
  const m = r.memberships[0];
  const missing = m ? missingForCertificate({ profile: p, membership: m }) : [];
  const waiting = r.documents.filter((d: any) => d.verify_status === "requested").length;
  const paid = r.orders.filter((o: any) => o.status === "paid").reduce((s: number, o: any) => s + (o.total_paise ?? 0) - (o.refunded_paise ?? 0), 0);
  const tile = (label: string, value: React.ReactNode, tab?: string, note?: string) => (
    <button type="button" onClick={() => tab && go(tab)} className={`card p-4 text-left ${tab ? "card-lift" : "cursor-default"}`}>
      <span className="block text-sm text-ink2">{label}</span>
      <span className="readout mt-1 block text-xl font-medium">{value}</span>
      {note && <span className="mt-1.5 inline-flex rounded-full bg-[#fff4e5] px-2 py-0.5 text-xs font-semibold text-[#8a4b00]">{note}</span>}
    </button>
  );
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tile("Memberships", r.memberships.length, "overview")}
        {tile("Paid to GRAAS", inr(paid), "payments")}
        {tile("Documents", r.documents.length, "documents", waiting ? `${waiting} to check` : undefined)}
        {tile("Events", r.events.length + r.hosted.length, "activity")}
        {tile("Opportunities", r.applications.length + r.posted.length, "activity")}
        {tile("Messages sent", r.messages.length, "messages")}
      </div>
      {m && (
        <div className={`rounded-2xl px-4 py-3 text-[0.95rem] ${missing.length ? "bg-[#fff4e5] text-[#8a4b00]" : "bg-go-soft text-go-deep"}`}>
          {missing.length ? (
            <>
              <b className="font-semibold">Certificates are not issued to the member yet.</b> Missing: {missing.join(", ")}.{" "}
              <button type="button" className="font-semibold underline underline-offset-4" onClick={() => go("details")}>
                Fill in or correct details
              </button>
            </>
          ) : (
            <>
              <b className="font-semibold">Details are complete.</b> {effectiveStatus(m, today) === "active" ? "The member ID and certificates are issued." : "Certificates are issued while the membership is active."}{" "}
              <button type="button" className="font-semibold underline underline-offset-4" onClick={() => go("id")}>
                See the ID and certificates
              </button>
            </>
          )}
        </div>
      )}
      {m ? <MembershipPanel key={m.id + m.status + (m.ends_on ?? "")} row={m} role={role} onChanged={reload} /> : <Plate title="Membership"><Empty>This account has no membership. It may be a chapter login, an expert, a staff login, or someone who signed up and has not applied yet.</Empty></Plate>}
      {r.memberships.length > 1 && (
        <Plate title="Earlier memberships">
          <ul className="grid gap-2">
            {r.memberships.slice(1).map((x: any) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-2.5 text-[0.95rem]">
                <span>
                  {x.plan?.name}
                  {x.member_no ? <span className="readout">, {x.member_no}</span> : ""}, applied {shortDate(x.applied_at)}
                  {x.ends_on ? `, until ${shortDate(x.ends_on)}` : ""}
                  {x.decision_reason ? `. ${x.decision_reason}` : ""}
                </span>
                <Badge tone={STATUS_TONE[effectiveStatus(x, today)]}>{STATUS_LABEL[effectiveStatus(x, today)] ?? x.status}</Badge>
              </li>
            ))}
          </ul>
        </Plate>
      )}
      {r.changes.length > 0 && (
        <Plate title="Type change requests">
          <ul className="grid gap-2">
            {r.changes.map((c: any) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-2.5 text-[0.95rem]">
                <span>
                  {c.from_name} to {c.to_name}, {shortDate(c.created_at)}
                  {c.reason ? `. Reason: ${c.reason}` : ""}
                  {c.charge_paise ? `. Fee ${inr(c.charge_paise)}` : ""}
                  {c.staff_note ? `. Staff: ${c.staff_note}` : ""}
                </span>
                <Badge>{words(c.status)}</Badge>
              </li>
            ))}
          </ul>
        </Plate>
      )}
    </div>
  );
}

function Details({ r, reload }: { r: any; reload: (m?: string) => void }) {
  const p = r.profile;
  const m = r.memberships[0];
  const aud = m?.plan?.audience ?? "";
  const ce = r.chapter_entry;
  const age = (() => {
    if (!p.dob) return "";
    const [y, mo, d] = String(p.dob).split("-").map(Number);
    const t = new Date();
    return String(t.getFullYear() - y - (t.getMonth() + 1 < mo || (t.getMonth() + 1 === mo && t.getDate() < d) ? 1 : 0));
  })();
  const yes = (v: any, at?: string | null) => (v ? `Yes${at ? `, ${shortDate(at)}` : ""}` : "No");
  return (
    <div className="grid gap-5">
      <Plate title="Corrections" note="After approval the person cannot change these details or the photo">
        <UserChanges userId={p.id} onChanged={(t) => reload(t)} kinds={[["details", "Ask to correct details"], ["photo", m && aud !== "student" && aud !== "professional" ? "Ask for a new logo" : "Ask for a new photo"]]} />
      </Plate>
      <EditMember key={p.updated_at ?? ""} userId={p.id} p={p} school={isSchoolStudent(m, p)} onDone={(t) => reload(t)} />
      <Plate title="Person">
        <Grid>
          <Item k="Full name" v={p.full_name} />
          {p.login_id && <Item k="User ID" v={<span className="readout">{p.login_id}</span>} />}
          {p.login_id && <Item k="Contact email (may be shared)" v={p.contact_email && <a className="underline" href={`mailto:${p.contact_email}`}>{p.contact_email}</a>} />}
          {!p.login_id && <Item k="Email" v={p.email && <a className="underline" href={`mailto:${p.email}`}>{p.email}</a>} />}
          <Item k="Mobile" v={p.phone && <a className="underline" href={phoneHref(p.phone)}>{phoneText(p.phone)}</a>} />
          <Item k="Date of birth" v={p.dob ? `${shortDate(p.dob)}${age ? ` (age ${age})` : ""}` : ""} />
          <Item k="Gender" v={p.gender} />
          <Item k="Country" v={p.country} />
          <Item k="State or region" v={p.state} />
          <Item k="City" v={p.city} />
          <Item k="Website" v={p.website && <a className="underline" href={p.website} target="_blank" rel="noreferrer">{p.website}</a>} />
        </Grid>
      </Plate>
      <Plate title={aud === "student" ? "Study" : aud === "institution" || aud === "industry" ? "Organisation" : "Work and study"}>
        <Grid>
          <Item k={isSchoolStudent(m, p) ? "School" : aud === "student" ? "School or college" : "Organisation"} v={p.organisation} />
          {aud !== "student" && <Item k="Designation" v={p.designation} />}
          {(aud === "student" || p.course) && !isSchoolStudent(m, p) && <Item k="Course" v={p.course === "Other" ? `Other: ${p.course_other ?? ""}` : p.course} />}
          {(aud === "student" || p.branch) && !isSchoolStudent(m, p) && <Item k="Branch" v={p.branch === "Other" ? `Other: ${p.branch_other ?? ""}` : p.branch} />}
          {(aud === "student" || p.study_year) && <Item k={isSchoolStudent(m, p) ? "Class" : "Year or class"} v={p.study_year} />}
          <Item k="Member type" v={isSchoolStudent(m, p) ? "School Student" : (AUD_NAME[aud] ?? (m?.plan?.name || p.kind))} />
        </Grid>
      </Plate>
      {(p.guardian_name || p.guardian_phone || isMinor(p.dob)) && (
        <Plate title="Parent or guardian" note={isMinor(p.dob) ? "Under 18" : undefined}>
          <Grid>
            <Item k="Name" v={p.guardian_name} />
            <Item k="Mobile" v={p.guardian_phone && <a className="underline" href={phoneHref(p.guardian_phone)}>{phoneText(p.guardian_phone)}</a>} />
            <Item k="Consent given" v={p.guardian_consent_at ? when(p.guardian_consent_at) : "Not recorded"} />
          </Grid>
        </Plate>
      )}
      {isSchoolStudent(m, p) && r.lab && (
        <Plate title="GRAAS Robo Lab" note={`${Object.keys(r.lab.series ?? {}).length} of 5 series done`}>
          <Grid>
            {SERIES.map((s) => {
              const d = r.lab.series?.[s.id];
              return <Item key={s.id} k={LANGS.en.titles[s.id]} v={d ? `Done ${shortDate(d.completed_at)}, ${d.first_right} of ${d.asked} right the first time` : "Not yet"} />;
            })}
            <Item k="Certificate" v={r.lab.certificate_no ? `${r.lab.certificate_no}, ${shortDate(r.lab.completed_at)}` : "Opens after all five series"} />
            <Item k="Question of the day" v={`Answered on ${r.lab.days} ${r.lab.days === 1 ? "day" : "days"}`} />
          </Grid>
        </Plate>
      )}
      {!isSchoolStudent(m, p) && m && Object.keys(r.engagement?.pro_lab?.parts ?? {}).length > 0 && (
        <Plate title="GRAAS Robo Lab" note={`${Object.keys(r.engagement.pro_lab.parts).length} of 5 benches done, ${LEVEL_NAME[(r.engagement.pro_lab.level ?? "college") as ProLevel]}`}>
          <Grid>
            {PRO_PARTS.map((s) => {
              const d = r.engagement.pro_lab.parts[s.id];
              return <Item key={s.id} k={s.title} v={d ? `Done ${shortDate(d.completed_at)}, ${d.first_right} of ${d.asked} right the first time` : "Not yet"} />;
            })}
            <Item k="Certificate" v={r.engagement.pro_lab.certificate_no ? `${r.engagement.pro_lab.certificate_no}, ${shortDate(r.engagement.pro_lab.completed_at)}` : "Opens after all five benches"} />
          </Grid>
        </Plate>
      )}
      {(r.chapter || ce) && (
        <Plate title="Chapter student">
          <Grid>
            <Item k="Chapter" v={r.chapter ? `${r.chapter.label}${r.chapter.code ? ` (${r.chapter.code})` : ""}` : ""} />
            <Item k="Coordinator" v={r.chapter?.head_name} />
            <Item k="Roll number" v={ce?.roll_no} />
            <Item k="Seat" v={words(ce?.seat)} />
            <Item k="Status in the chapter" v={words(ce?.status)} />
            <Item k="Added" v={shortDate(ce?.created_at)} />
          </Grid>
        </Plate>
      )}
      <Plate title="Account and consent">
        <Grid>
          <Item k="Account created" v={when(p.created_at)} />
          <Item k="Terms accepted" v={when(p.accepted_terms_at)} />
          {!p.login_id && <Item k="Email confirmed" v={yes(p.email_verified_at, p.email_verified_at)} />}
          <Item k="Mobile confirmed" v={yes(p.phone_verified_at, p.phone_verified_at)} />
          <Item k="Pledge taken" v={p.pledged_at ? `${shortDate(p.pledged_at)}${p.pledge_version ? `, version ${p.pledge_version}` : ""}` : "No"} />
          <Item k="Photo or logo" v={p.photo_updated_at ? `Added ${shortDate(p.photo_updated_at)}` : "Not added"} />
          <Item k="WhatsApp updates" v={yes(p.wa_updates)} />
          <Item k="News by email" v={yes(p.email_news)} />
          <Item k="Invite code" v={p.referral_code} />
          <Item k="Invited by" v={p.referred_by ? `${p.referred_by}${r.referred_by_name ? ` (${r.referred_by_name})` : ""}` : ""} />
          <Item k="People this person invited" v={r.referrals.length ? r.referrals.map((x: any) => x.full_name).join(", ") : ""} wide />
        </Grid>
      </Plate>
    </div>
  );
}

function PrintBtn() {
  return <PrintSave admin />;
}

function IdAndCertificates({ r, org }: { r: any; org: any }) {
  const p = r.profile;
  const today = r.today ?? istToday();
  const idM = r.memberships.find((x: any) => x.member_no && ["active", "expired"].includes(effectiveStatus(x, today)));
  const live = r.memberships.find((x: any) => effectiveStatus(x, today) === "active");
  const a = idM ? { profile: p, membership: idM } : null;
  const missing = idM ? missingForCertificate({ profile: p, membership: idM }) : [];
  const pledge = usePledge(p.pledge_version);
  const attended = r.events.filter((x: any) => x.registration.attended_at && x.event.certificate);
  const chapters = r.chapters_led.filter((c: any) => c.status === "approved" && c.code);
  const items: { id: string; title: string; note: string; ok: boolean }[] = [
    { id: "id", title: "Member ID card", note: idM ? "Bank-card size, both sides" : "No member number yet", ok: !!idM },
    { id: "membership", title: "Membership certificate", note: live ? "A4 landscape" : "Needs an active membership", ok: !!live && !!a },
    { id: "pledge", title: "Pledge certificate", note: !p.pledged_at ? "Pledge not taken" : live ? "A4 portrait" : "Needs an active membership", ok: !!live && !!a && !!p.pledged_at },
    ...(live?.plan?.code === "school-student" ? [{ id: "lab", title: "Robo Lab certificate", note: r.lab?.certificate_no ? "A4 landscape" : `${Object.keys(r.lab?.series ?? {}).length} of 5 series done`, ok: !!r.lab?.certificate_no }] : []),
    ...(r.engagement?.pro_lab?.certificate_no ? [{ id: "prolab", title: "Robo Lab certificate", note: "A4 landscape", ok: true }] : []),
    ...(r.engagement?.skill?.certificate_no ? [{ id: "skill", title: "Skill Series certificate", note: "A4 landscape", ok: true }] : []),
    ...attended.map((x: any) => ({ id: `ev:${x.registration.id}`, title: "Event certificate", note: x.event.title, ok: true })),
    ...chapters.map((c: any) => ({ id: `ch:${c.id}`, title: "Chapter certificate", note: c.label, ok: true })),
    ...chapters.filter((c: any) => c.coordinator?.cert).map((c: any) => ({ id: `co:${c.id}`, title: "Coordinator certificate", note: c.label, ok: true })),
  ];
  const first = items.find((x) => x.ok)?.id ?? "id";
  const [doc, setDoc] = useState(first);
  const cur = items.find((x) => x.id === doc) ?? items[0];
  const photo = p.photo_updated_at ? { id: p.id, stamp: p.photo_updated_at } : undefined;
  const shot = usePhoto(p.id, p.photo_updated_at);
  const ev = doc.startsWith("ev:") ? attended.find((x: any) => `ev:${x.registration.id}` === doc) : null;
  const co = doc.startsWith("co:") ? chapters.find((c: any) => `co:${c.id}` === doc) : null;
  const ch = doc.startsWith("ch:") ? chapters.find((c: any) => `ch:${c.id}` === doc) : null;

  return (
    <div className="grid gap-5">
      <div className="grid gap-3 print:hidden sm:grid-cols-2 xl:grid-cols-4">
        {items.map((x) => (
          <button key={x.id} type="button" onClick={() => setDoc(x.id)} aria-pressed={doc === x.id} className={`card card-lift flex items-start gap-3 p-4 text-left ${doc === x.id ? "ring-2 ring-ink" : ""}`}>
            <span className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${x.ok ? "bg-go text-white" : "border-2 border-slate3 text-transparent"}`} aria-hidden="true">
              ✓
            </span>
            <span className="min-w-0">
              <b className="block font-semibold">{x.title}</b>
              <span className="block truncate text-sm text-ink2">{x.note}</span>
            </span>
          </button>
        ))}
      </div>
      {!cur.ok ? (
        <Plate title={cur.title}>
          <Empty>{cur.note}. {cur.id === "id" ? "The ID card appears once the membership is active and has a member number." : "Nothing to show yet."}</Empty>
        </Plate>
      ) : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <h3 className="text-xl font-semibold">{cur.title}</h3>
            <PrintBtn />
          </div>
          {(cur.id === "id" || cur.id === "membership" || cur.id === "pledge") && missing.length > 0 && (
            <div className="print:hidden">
              <Msg tone="warn">The member does not see this yet because their details are incomplete (missing: {missing.join(", ")}). What you print here carries the details as they are now.</Msg>
            </div>
          )}
          {cur.id === "id" && a && <IdCards a={a} org={org} />}
          {cur.id === "membership" && live && <Certificate a={{ profile: p, membership: live }} org={org} />}
          {cur.id === "pledge" && live && (pledge ? <PledgeCertificate a={{ profile: p, membership: live }} org={org} pledge={pledge} /> : <Loader size="card" label="Preparing the certificate" />)}
          {cur.id === "lab" && live && r.lab && <LabCertificate a={{ profile: p, membership: live }} org={org} lab={r.lab} />}
          {cur.id === "prolab" && <ProLabCertificate level={r.engagement.pro_lab.level ?? "college"} name={p.full_name} no={r.engagement.pro_lab.certificate_no} on={r.engagement.pro_lab.completed_at} memberNo={idM?.member_no} college={p.organisation} photo={shot} />}
          {cur.id === "skill" && <SkillCertificate name={p.full_name} no={r.engagement.skill.certificate_no} on={r.engagement.skill.completed_at} memberNo={idM?.member_no} college={p.organisation} photo={shot} />}
          {ev && <ParticipationCertificate name={p.full_name} memberNo={live?.member_no ?? null} e={ev.event} regId={ev.registration.id} photo={photo} school={isSchoolStudent(live ?? idM, p) ? { study_year: p.study_year, organisation: p.organisation } : null} />}
          {ch && <ChapterCertificate c={ch} />}
          {co && <CoordinatorCertificate c={co} cert={co.coordinator.cert} />}
        </div>
      )}
    </div>
  );
}

function Photo({ p }: { p: any }) {
  const url = usePhoto(p.id, p.photo_updated_at);
  async function download() {
    const { data } = await sb().storage.from("member-photos").createSignedUrl(`${p.id}/photo.jpg`, 600, { download: `${(p.full_name || "photo").replace(/[^A-Za-z0-9 _.-]/g, "").trim() || "photo"}.jpg` });
    if (data?.signedUrl) window.location.assign(data.signedUrl);
  }
  return (
    <Plate title="Photo or logo" note={p.photo_updated_at ? `Added ${shortDate(p.photo_updated_at)}` : undefined}>
      {url ? (
        <div className="flex flex-wrap items-end gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`Photo of ${p.full_name ?? "the member"}`} className="h-48 w-48 rounded-2xl object-cover ring-1 ring-line" />
          <div className="flex flex-wrap gap-2">
            <a className={small} href={url} target="_blank" rel="noreferrer">
              Open full size
            </a>
            <button type="button" className={small} onClick={download}>
              Download
            </button>
          </div>
        </div>
      ) : (
        <Empty>No photo or logo uploaded yet. The member adds it in their account; the ID card and certificates need it.</Empty>
      )}
    </Plate>
  );
}

function Letter({ c }: { c: any }) {
  const [err, setErr] = useState("");
  async function open(download: boolean) {
    const { data } = await sb().storage.from("chapter-docs").createSignedUrl(c.letter_path, 600, download ? { download: true } : undefined);
    if (!data?.signedUrl) return setErr("The letter could not be opened.");
    if (download) window.location.assign(data.signedUrl);
    else window.open(data.signedUrl, "_blank", "noopener");
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-2.5 text-[0.95rem]">
      <span>
        Principal&apos;s letter, {c.label}
        {c.letter_uploaded_at ? `, uploaded ${shortDate(c.letter_uploaded_at)}` : ""}
      </span>
      <span className="flex gap-2">
        <button type="button" className={small} onClick={() => open(false)}>
          Open
        </button>
        <button type="button" className={small} onClick={() => open(true)}>
          Download
        </button>
      </span>
      {err && <span className="w-full text-sm text-[#8f1a11]">{err}</span>}
    </li>
  );
}

function DocumentsTab({ r, reload }: { r: any; reload: (m?: string) => void }) {
  const p = r.profile;
  const [msg, setMsg] = useState("");
  const letters = r.chapters_led.filter((c: any) => c.letter_path);
  return (
    <div className="grid gap-5">
      <Photo p={p} />
      {msg && <Msg tone="good">{msg}</Msg>}
      <Plate title="Uploaded resumes and certificates" note={`${r.documents.length} of 20 allowed`}>
        {r.documents.length === 0 ? (
          <Empty>Nothing uploaded. Members add resumes and certificates in their account, under Documents.</Empty>
        ) : (
          <ul className="grid gap-4">
            {r.documents.map((d: any) => (
              <DocRow
                key={d.id + d.verify_status}
                hidePerson
                d={{ ...d, name: p.full_name, email: p.email }}
                onDone={(t) => {
                  setMsg(t);
                  reload();
                }}
              />
            ))}
          </ul>
        )}
      </Plate>
      {letters.length > 0 && (
        <Plate title="Chapter papers">
          <ul className="grid gap-2">
            {letters.map((c: any) => (
              <Letter key={c.id} c={c} />
            ))}
          </ul>
        </Plate>
      )}
    </div>
  );
}

function Career({ r }: { r: any }) {
  const p = r.profile;
  const m = r.memberships[0];
  const mp = r.career ?? {};
  const [view, setView] = useState<"profile" | "resume">("profile");
  const org = !isIndividual(m?.plan?.audience);
  const { pct, missing } = strength(p, mp, org);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {(["profile", "resume"] as const).map((v) => (
          <button key={v} type="button" onClick={() => setView(v)} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${view === v ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink"}`}>
            {v === "profile" ? "Career profile" : "Resume"}
          </button>
        ))}
        <span className="ml-auto flex flex-wrap gap-2">
          <Badge tone={r.public.is_public_now ? "good" : "plain"}>{r.public.is_public_now ? "Public profile on" : r.public.switched_on ? "Public switch on, not showing" : "Profile private"}</Badge>
          <Badge>{r.public.views ?? 0} public views</Badge>
          <span className="inline-flex" title={missing.length ? `Missing: ${missing.join(", ")}` : undefined}>
            <Badge tone={pct === 100 ? "good" : "plain"}>Profile strength {pct}%</Badge>
          </span>
          <Badge tone={mp.discoverable ? "good" : "plain"}>{mp.discoverable ? "Companies can find them" : "Hidden from company search"}</Badge>
        </span>
      </div>
      {view === "profile" ? (
        <ProfileView p={p} mp={mp} plan={m?.plan} showContact />
      ) : !m ? (
        <Plate title="Resume">
          <Empty>The resume is built from a membership and career profile. This account has no membership.</Empty>
        </Plate>
      ) : (
        <Resume a={{ profile: p, membership: m }} staff={{ mp, prefs: r.public.resume_prefs, docs: r.documents }} />
      )}
    </div>
  );
}

const orderFor = (o: any) => (o.event_title ? `Event: ${o.event_title}` : o.chapter_id ? "Chapter seats" : (o.plan_name ?? ""));
const ORDER_SORT: SortCol<any>[] = [
  { key: "date", label: "Date", type: "date", get: (o) => o.paid_at ?? o.created_at },
  { key: "for", label: "For", get: orderFor },
  { key: "amount", label: "Amount", type: "number", get: (o) => o.total_paise },
  { key: "status", label: "Status", get: (o) => o.status },
  { key: "receipt", label: "Receipt", get: (o) => o.receipt_no, asc: "Receipt, low to high", desc: "Receipt, high to low" },
];

function Payments({ r, org }: { r: any; org: any }) {
  const [rec, setRec] = useState<any>(null);
  const sorter = useSort("record-payments", ORDER_SORT, "date:desc");
  if (rec)
    return (
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button type="button" className="link" onClick={() => setRec(null)}>
            Back to payments
          </button>
          <PrintBtn />
        </div>
        <Receipt o={rec} org={org} />
      </div>
    );
  return (
    <div className="grid gap-5">
      <Plate title="Payments" note={r.orders.length ? `${r.orders.length} in all` : undefined}>
        {r.memberships[0]?.is_complimentary && r.memberships[0].status === "active" && <p className="mb-3 text-sm text-ink2">This membership was activated by GRAAS without a payment{r.memberships[0].staff_note ? ` (${String(r.memberships[0].staff_note).replace(/^Activated without payment:\s*/i, "")})` : ""}.</p>}
        {r.orders.length === 0 ? (
          <Empty>No payments yet.</Empty>
        ) : (
          <div className="grid gap-3 overflow-x-auto">
            {r.orders.length > 1 && <SortBox s={sorter} className="md:hidden" />}
            <table className="stack-table w-full text-left text-[0.95rem] md:min-w-[760px]">
              <thead className="border-b border-line text-sm text-ink2">
                <tr>
                  {[["date", "Date"], ["for", "For"], ["amount", "Amount"], ["status", "Status"], ["receipt", "Receipt"]].map(([k, h]) => (
                    <SortTh key={k} s={sorter} k={k} className="px-3 py-2">
                      {h}
                    </SortTh>
                  ))}
                  <th className="px-3 py-2 font-semibold">Razorpay</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sorter.apply(r.orders).map((o: any) => (
                  <tr key={o.id} className="border-b border-line align-top last:border-0">
                    <td data-th="Date" className="whitespace-nowrap px-3 py-2.5">{shortDate(o.paid_at ?? o.created_at)}</td>
                    <td data-th="For" className="px-3 py-2.5">
                      {o.event_title ? `Event: ${o.event_title}` : o.chapter_id ? `Chapter seats (${o.seats ?? 0})` : `${o.plan_name ?? ""}, ${o.term_label ?? "1 year"}${o.purpose === "change" ? " (type change)" : o.kind === "renewal" ? " (renewal)" : ""}`}
                      {o.coupon_code ? <span className="block text-xs text-ink2">Coupon {o.coupon_code}</span> : null}
                      {o.failure_reason ? <span className="block text-xs text-[#8f1a11]">{o.failure_reason}</span> : null}
                      {o.refunds?.map((f: any) => (
                        <span key={f.id} className="block text-xs text-ink2">
                          Refund {inr(f.amount_paise)}, {words(f.status)}, {f.reason}
                        </span>
                      ))}
                    </td>
                    <td data-th="Amount" className="readout whitespace-nowrap px-3 py-2.5">
                      {inr(o.total_paise)}
                      {o.refunded_paise > 0 && <span className="block text-xs text-ink2">−{inr(o.refunded_paise)} refunded</span>}
                    </td>
                    <td data-th="Status" className="px-3 py-2.5">
                      <span className="flex flex-wrap gap-1">
                        <Badge tone={o.status === "paid" ? "good" : o.status === "created" || o.status === "refunded" ? "plain" : "bad"}>{o.status === "created" ? "Started, not paid" : words(o.status)}</Badge>
                        {o.needs_review && <Badge tone="warn">Check</Badge>}
                      </span>
                    </td>
                    <td data-th="Receipt" className="readout px-3 py-2.5 text-sm">{o.receipt_no || null}</td>
                    <td data-th="Razorpay" className="readout px-3 py-2.5 text-xs text-ink2">
                      {o.rzp_payment_id ?? o.rzp_order_id}
                      {o.method ? <span className="block">{o.method}</span> : null}
                    </td>
                    <td data-th="" className="px-3 py-2.5">
                      {o.status !== "created" && o.status !== "failed" && o.receipt_no && !o.event_id && !o.chapter_id && (
                        <button type="button" className={small} onClick={() => setRec(o)}>
                          Receipt
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Plate>
      {r.payouts.length > 0 && (
        <Plate title="Payouts to this expert">
          <ul className="grid gap-2">
            {r.payouts.map((y: any) => (
              <li key={y.id} className="flex flex-wrap justify-between gap-3 rounded-xl border border-line px-4 py-2.5 text-[0.95rem]">
                <span>
                  {y.event_title}, paid {shortDate(y.paid_on)}
                  {y.reference ? `, ref ${y.reference}` : ""}
                </span>
                <span className="readout">
                  {inr(y.net_paise)} <span className="text-xs text-ink2">(of {inr(y.gross_paise)}, fee {inr(y.fee_paise)})</span>
                </span>
              </li>
            ))}
          </ul>
        </Plate>
      )}
    </div>
  );
}

function List({ items, empty, render }: { items: any[]; empty: string; render: (x: any) => React.ReactNode }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return <ul className="grid gap-2">{items.map((x, i) => <li key={x.id ?? i} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-2.5 text-[0.95rem]">{render(x)}</li>)}</ul>;
}

function Activity({ r }: { r: any }) {
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Plate title="Events registered">
        <List
          items={r.events}
          empty="No event registrations."
          render={(x) => (
            <>
              <span>
                <a className="font-semibold underline" href={`/events/${String(x.event.ref ?? "").toLowerCase()}`} target="_blank" rel="noreferrer">
                  {x.event.title}
                </a>
                <span className="block text-sm text-ink2">
                  {words(x.event.kind)}, {when(x.event.starts_at)}
                  {x.registration.amount_paise ? `, ${inr(x.registration.amount_paise)}` : ", free"}
                </span>
              </span>
              <span className="flex flex-wrap gap-1">
                <Badge>{words(x.registration.status)}</Badge>
                {x.registration.attended_at && <Badge tone="good">Attended</Badge>}
              </span>
            </>
          )}
        />
      </Plate>
      <Plate title="Sessions hosted">
        {r.expert && (
          <p className="mb-3 text-sm">
            Expert profile: <b className="font-semibold">{words(r.expert.status)}</b>
            {r.expert.headline ? `, ${r.expert.headline}` : ""}
            {(r.expert.expertise ?? []).length ? `. Topics: ${r.expert.expertise.join(", ")}` : ""}
          </p>
        )}
        <List
          items={r.hosted}
          empty={r.expert ? "No sessions yet." : "Not an expert or host."}
          render={(e) => (
            <>
              <span>
                {e.title}
                <span className="block text-sm text-ink2">
                  {words(e.kind)}, {when(e.starts_at)}, {e.registrations} registered
                </span>
              </span>
              <Badge>{words(e.status)}</Badge>
            </>
          )}
        />
      </Plate>
      <Plate title="Opportunities applied for" note={r.saved_opportunities ? `${r.saved_opportunities} saved` : undefined}>
        <List
          items={r.applications}
          empty="No applications."
          render={(x) => (
            <>
              <span>
                {x.title}, {x.org_name}
                <span className="block text-sm text-ink2">
                  {x.ref}, {words(x.kind)}, {shortDate(x.created_at)}
                  {x.company_ok_at ? ", company accepted" : ""}
                  {x.member_ok_at ? ", member agreed to share contact" : ""}
                </span>
              </span>
              <Badge>{words(x.status)}</Badge>
            </>
          )}
        />
      </Plate>
      <Plate title="Opportunities posted">
        <List
          items={r.posted}
          empty="None posted."
          render={(o) => (
            <>
              <span>
                {o.title}
                <span className="block text-sm text-ink2">
                  {o.ref}, {words(o.kind)}, {o.applicants} applicants{o.apply_by ? `, apply by ${shortDate(o.apply_by)}` : ""}
                </span>
              </span>
              <Badge>{words(o.status)}</Badge>
            </>
          )}
        />
      </Plate>
      <Plate title="Chapters coordinated">
        <List
          items={r.chapters_led}
          empty="Not a chapter coordinator."
          render={(c) => (
            <>
              <span>
                {c.label}
                <span className="block text-sm text-ink2">
                  {c.code ? `${c.code}, ` : ""}
                  {c.students} students, {c.free_seats} free seats{c.valid_until ? `, valid until ${shortDate(c.valid_until)}` : ""}
                </span>
              </span>
              <Badge>{words(c.status)}</Badge>
            </>
          )}
        />
      </Plate>
      <Plate title="Help requests">
        <List
          items={r.tickets}
          empty="No help requests."
          render={(t) => (
            <>
              <span className="min-w-0">
                <b className="font-semibold">{t.subject}</b>, {shortDate(t.created_at)}
                <span className="block whitespace-pre-line text-sm text-ink2">{t.message}</span>
                {t.reply && <span className="mt-1 block whitespace-pre-line text-sm">Reply: {t.reply}</span>}
              </span>
              <Badge>{words(t.status)}</Badge>
            </>
          )}
        />
      </Plate>
      <Plate title="Enquiries from the same email or mobile">
        <List
          items={r.enquiries}
          empty="No enquiries."
          render={(l) => (
            <>
              <span className="min-w-0">
                <span className="readout">#{l.serial}</span> {words(l.kind)}, {shortDate(l.created_at)}
                {l.message && <span className="block whitespace-pre-line text-sm text-ink2">{l.message}</span>}
              </span>
              <Badge>{words(l.status)}</Badge>
            </>
          )}
        />
      </Plate>
      {r.engagement && (
        <Plate title="Points, quizzes and awards" note={`${r.engagement.points} points`}>
          <div className="grid gap-5 xl:grid-cols-3">
            <List items={r.engagement.awards} empty="No awards yet." render={(x) => <span><b className="font-semibold">{x.title}</b>, {shortDate(x.awarded_on)}{x.withdrawn_at ? " (withdrawn)" : ""}</span>} />
            <List items={r.engagement.quizzes} empty="No quiz taken yet." render={(x) => <span><b className="font-semibold">{x.title}</b>, {x.score} of {x.total}{x.merit ? ", merit" : ""}, {shortDate(x.on)}</span>} />
            <List items={r.engagement.ledger} empty="No points yet." render={(x) => <span><b className="readout font-semibold">{x.points > 0 ? "+" : ""}{x.points}</b> {x.note}, {shortDate(x.created_at)}</span>} />
          </div>
        </Plate>
      )}
      <Plate title="People invited">
        <List items={r.referrals} empty="Nobody has joined with this person's invite code yet." render={(x) => <span>{x.full_name}, joined {shortDate(x.created_at)}</span>} />
      </Plate>
    </div>
  );
}

const MSG_TONE: Record<string, Tone> = { sent: "good", delivered: "good", read: "good", queued: "plain", pending: "plain", failed: "bad", skipped: "plain" };

const SENT_SORT: SortCol<any>[] = [
  { key: "when", label: "When", type: "date", get: (x) => x.sent_at ?? x.created_at },
  { key: "message", label: "Message", get: (x) => x.subject || words(x.event) },
  { key: "to", label: "Sent to", get: (x) => x.to_addr },
  { key: "status", label: "Status", get: (x) => words(x.delivery ?? x.status) },
];

function Messages({ r }: { r: any }) {
  const [ch, setCh] = useState("");
  const sorter = useSort("record-messages", SENT_SORT, "when:desc");
  const shown = r.messages.filter((x: any) => !ch || x.channel === ch);
  return (
    <div className="grid gap-5">
      {r.whatsapp && (
        <Msg tone="plain">
          WhatsApp chat with {r.whatsapp.wa_id}
          {r.whatsapp.last_at ? `, last message ${when(r.whatsapp.last_at)}` : ""}
          {r.whatsapp.unread ? `, ${r.whatsapp.unread} unread` : ""}
          {r.whatsapp.opted_out_at ? `. Opted out ${shortDate(r.whatsapp.opted_out_at)}.` : "."}{" "}
          <a className="font-semibold underline" href="/admin?tab=messages">
            Open the WhatsApp inbox
          </a>
        </Msg>
      )}
      <Plate title="Emails and WhatsApp messages sent" note={`Latest ${r.messages.length}`}>
        <div className="mb-3 flex flex-wrap gap-2">
          {[["", "All"], ["email", "Email"], ["whatsapp", "WhatsApp"]].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setCh(id)} className={`rounded-full border px-3 py-1 text-sm font-semibold ${ch === id ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink"}`}>
              {label}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <Empty>Nothing sent yet.</Empty>
        ) : (
          <div className="grid gap-3 overflow-x-auto">
            <SortBox s={sorter} className="md:hidden" />
            <table className="stack-table w-full text-left text-sm md:min-w-[720px]">
              <thead className="border-b border-line text-ink2">
                <tr>
                  {[["when", "When"], ["message", "Message"], ["to", "Sent to"], ["status", "Status"]].map(([k, h]) => (
                    <SortTh key={k} s={sorter} k={k} className="px-3 py-2">
                      {h}
                    </SortTh>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorter.apply(shown).map((x: any) => (
                  <tr key={x.id} className="border-b border-line align-top last:border-0">
                    <td data-th="When" className="whitespace-nowrap px-3 py-2">{when(x.sent_at ?? x.created_at)}</td>
                    <td data-th="Message" className="px-3 py-2">
                      <b className="font-semibold">{x.subject || words(x.event)}</b>
                      <span className="block text-xs text-ink2">
                        {x.channel === "whatsapp" ? "WhatsApp" : "Email"}, {words(x.event)}
                      </span>
                      {x.error && <span className="block text-xs text-[#8f1a11]">{x.error}</span>}
                    </td>
                    <td data-th="Sent to" className="px-3 py-2">{x.to_addr}</td>
                    <td data-th="Status" className="px-3 py-2">
                      <Badge tone={MSG_TONE[x.delivery ?? x.status] ?? "plain"}>{words(x.delivery ?? x.status)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Plate>
    </div>
  );
}

const ENTITY: Record<string, string> = { profiles: "Account", memberships: "Membership", member_documents: "Document", plan_change_requests: "Type change", chapters: "Chapter", orders: "Payment" };
const ACTION: Record<string, string> = { insert: "Created", update: "Changed", delete: "Removed", record_viewed: "Opened this record", identity_changed: "Important details changed", change_asked: "GRAAS asked for a correction", change_approved: "Change approved", change_declined: "Change not approved", email_change_asked: "Asked for a new sign-in email", email_changed: "Sign-in email changed", login_slip_made: "Login slip made", made_school_student: "Changed to School Student" };

const HIST_SORT: SortCol<any>[] = [
  { key: "when", label: "When", type: "date", get: (h) => h.created_at },
  { key: "what", label: "What", get: (h) => ACTION[h.action] ?? words(h.action) },
  { key: "by", label: "By", get: (h) => (h.by === "self" ? "The person" : (h.by ?? "System")) },
];

function Login({ r, role, onDeleted }: { r: any; role: string; onDeleted: () => void }) {
  const p = r.profile;
  const lg = r.login ?? {};
  const [pw, setPw] = useState("");
  const [askDelete, setAskDelete] = useState(false);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [onlyViews, setOnlyViews] = useState(false);
  const [slips, setSlips] = useState<Slip[]>([]);
  const sorter = useSort("record-history", HIST_SORT, "when:desc");
  const hist = (r.history ?? []).filter((h: any) => (onlyViews ? h.action === "record_viewed" : true));
  async function setPassword() {
    setMsg(null);
    const res = await portal("set_password", { user_id: p.id, password: pw });
    setPw("");
    setMsg(res.ok ? { tone: "good", text: "Temporary password set. Tell the person by phone, and ask them to change it after signing in." } : { tone: "bad", text: res.error ?? "Could not set the password." });
  }
  async function remove() {
    const res = await portal("delete_member", { user_id: p.id });
    if (!res.ok) return setMsg({ tone: "bad", text: res.error ?? "Could not delete the account." });
    onDeleted();
  }
  return (
    <div className="grid gap-5">
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      <Plate title="Login">
        <Grid>
          <Item k={p.login_id ? "User ID" : "Login email"} v={p.login_id ?? lg.email ?? p.email} />
          <Item k="Login created" v={when(lg.created_at ?? p.created_at)} />
          <Item k="Last sign-in" v={lg.last_sign_in_at ? when(lg.last_sign_in_at) : "Never signed in"} />
          <Item k="Email confirmed" v={p.login_id ? "Not needed (signs in with a user ID)" : p.email_verified_at ? when(p.email_verified_at) : lg.email_confirmed_at ? `Login confirmed ${when(lg.email_confirmed_at)}` : "No"} />
          <Item k="Mobile confirmed" v={p.phone_verified_at ? when(p.phone_verified_at) : "No"} />
          <Item k="First password still to change" v={p.must_change_password ? "Yes" : "No"} />
          <Item k="Staff role" v={r.staff ? `${ROLE_NAME[r.staff.role] ?? r.staff.role}${r.staff.is_active ? "" : " (paused)"}` : "None"} />
          <Item k="Blocked until" v={lg.banned_until ? when(lg.banned_until) : ""} />
        </Grid>
      </Plate>
      <div className="plate grid gap-4 p-5">
        <h4 className="font-semibold">Help with signing in</h4>
        {p.login_id && (
          <div className="grid gap-3">
            <p className="text-sm text-ink2">A school student gets a login slip with the user ID and a new first password. They choose their own password when they sign in.</p>
            <button
              type="button"
              className={`${small} justify-self-start`}
              onClick={async () => {
                setMsg(null);
                const res = await makeSlips([p.id]);
                if (res.slips.length) setSlips(res.slips);
                else setMsg({ tone: "bad", text: res.error ?? "Could not make the slip." });
              }}
            >
              Make a new login slip
            </button>
            {slips.length > 0 && <LoginSlips slips={slips} onClose={() => setSlips([])} />}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className={lbl}>
            Set a temporary password (when the person cannot sign in, after you have checked who they are)
            <PasswordInput wrap="max-w-sm" className="field !min-h-10" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="At least 8 characters" />
          </label>
          <button type="button" className={small} onClick={setPassword} disabled={pw.length < 8}>
            Set password
          </button>
        </div>
        {role === "super_admin" && !r.staff && (
          <div className="border-t border-line pt-4">
            {askDelete ? (
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                Delete this account, its memberships and files for good? Payment records are kept. This cannot be undone.
                <button type="button" className={small} onClick={remove}>
                  Yes, delete
                </button>
                <button type="button" className={small} onClick={() => setAskDelete(false)}>
                  Keep
                </button>
              </p>
            ) : (
              <button type="button" className={small} onClick={() => setAskDelete(true)}>
                Delete account
              </button>
            )}
          </div>
        )}
      </div>
      {r.history ? (
        <Plate
          title="Change history"
          note={
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[#067a2e]" checked={onlyViews} onChange={(e) => setOnlyViews(e.target.checked)} /> Only who opened this record
            </label>
          }
        >
          {hist.length === 0 ? (
            <Empty>Nothing recorded yet.</Empty>
          ) : (
            <div className="grid gap-3 overflow-x-auto">
              <SortBox s={sorter} className="md:hidden" />
              <table className="stack-table w-full text-left text-sm md:min-w-[640px]">
                <thead className="border-b border-line text-ink2">
                  <tr>
                    {[["when", "When"], ["what", "What"], ["by", "By"]].map(([k, h]) => (
                      <SortTh key={k} s={sorter} k={k} className="px-3 py-2">
                        {h}
                      </SortTh>
                    ))}
                    <th className="px-3 py-2 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {sorter.apply(hist).map((h: any) => (
                    <tr key={h.id} className="border-b border-line align-top last:border-0">
                      <td data-th="When" className="whitespace-nowrap px-3 py-2">{when(h.created_at)}</td>
                      <td data-th="What" className="px-3 py-2 font-medium">
                        {ACTION[h.action] ?? words(h.action)}
                        {h.action !== "record_viewed" && <span className="block text-xs font-normal text-ink2">{ENTITY[h.entity] ?? words(h.entity)}</span>}
                      </td>
                      <td data-th="By" className="px-3 py-2">{h.by === "self" ? "The person" : (h.by ?? "System")}</td>
                      <td data-th="Details" className="px-3 py-2 text-ink2">{h.status ? `Status ${h.status.replace(/_/g, " ")}` : h.changed ? `Changed: ${h.changed.replace(/_/g, " ")}` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-ink2">Every time staff open a record it is written here and in the Activity log, at most once every 10 minutes per staff login.</p>
        </Plate>
      ) : (
        <Plate title="Change history">
          <Empty>Only a super admin sees the change history.</Empty>
        </Plate>
      )}
    </div>
  );
}

/* ---------- The record ---------- */

const TABS: [string, string][] = [
  ["overview", "Overview"],
  ["details", "Details"],
  ["id", "ID and certificates"],
  ["documents", "Documents and photo"],
  ["career", "Career profile and resume"],
  ["payments", "Payments"],
  ["activity", "Events, opportunities, chapter"],
  ["messages", "Emails and WhatsApp"],
  ["login", "Login and history"],
];

export function UserRecord({ userId, role, onBack, onChanged, backLabel = "Back to the list", startTab = "overview" }: { userId: string; role: string; onBack: () => void; onChanged?: () => void; backLabel?: string; startTab?: string }) {
  const [r, setR] = useState<any>(null);
  const [tab, setTab] = useState(startTab);
  const [flash, setFlash] = useState("");
  const [org, setOrg] = useState<any>(null);
  const [reach, setReach] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc("staff_user_record", { p_user: userId });
    setR(error ? { ok: false, error: error.message } : data);
  }, [userId]);
  useEffect(() => {
    Promise.resolve().then(load);
    sb()
      .from("site_settings")
      .select("value")
      .eq("key", "org")
      .maybeSingle()
      .then(({ data }) => setOrg(data?.value ?? null));
  }, [load]);
  const reload = useCallback(
    (m?: string) => {
      if (m) setFlash(m);
      load();
      onChanged?.();
    },
    [load, onChanged],
  );
  const p = r?.profile;
  const photo = usePhoto(p?.id, p?.photo_updated_at);
  const today = r?.today ?? istToday();
  const m = r?.memberships?.[0];
  const state = m ? effectiveStatus(m, today) : "none";
  const counts = useMemo<Record<string, number>>(
    () =>
      r?.ok
        ? {
            documents: r.documents.length,
            payments: r.orders.length,
            activity: r.events.length + r.hosted.length + r.applications.length + r.posted.length + r.chapters_led.length + r.tickets.length,
            messages: r.messages.length,
          }
        : ({} as Record<string, number>),
    [r],
  );

  function exportCsv() {
    if (!r?.ok) return;
    const rows: (string | number | null | undefined)[][] = [["Section", "Field", "Value"]];
    const add = (sec: string, obj: any) => Object.entries(obj ?? {}).forEach(([k, v]) => rows.push([sec, k, v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)]));
    add("Profile", r.profile);
    r.memberships.forEach((x: any, i: number) => add(`Membership ${i + 1}`, { ...x, plan: x.plan?.name }));
    add("Career profile", r.career);
    r.documents.forEach((d: any, i: number) => add(`Document ${i + 1}`, { title: d.title, kind: d.kind, issuer: d.issuer, issued_on: d.issued_on, file: d.file_name, status: d.verify_status, uploaded: d.created_at }));
    r.orders.forEach((o: any, i: number) => add(`Payment ${i + 1}`, { date: o.paid_at ?? o.created_at, for: o.plan_name, amount: (o.total_paise ?? 0) / 100, refunded: (o.refunded_paise ?? 0) / 100, status: o.status, receipt: o.receipt_no, razorpay: o.rzp_payment_id }));
    r.events.forEach((x: any, i: number) => add(`Event ${i + 1}`, { event: x.event.title, date: x.event.starts_at, status: x.registration.status, attended: x.registration.attended_at }));
    r.applications.forEach((x: any, i: number) => add(`Application ${i + 1}`, { opportunity: x.title, company: x.org_name, status: x.status, date: x.created_at }));
    downloadCsv(`graas-record-${(p?.full_name ?? "member").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}`, rows);
  }

  return (
    <div className="grid gap-5">
      <button type="button" className="link justify-self-start print:hidden" onClick={onBack}>
        {backLabel}
      </button>
      {!r ? (
        <Loader size="card" label="Opening the record" />
      ) : !r.ok ? (
        <Msg tone="bad">{r.error ?? "The record could not be opened."}</Msg>
      ) : (
        <>
          <div className="flex flex-wrap items-start gap-4 print:hidden">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-mist text-slate5 ring-1 ring-line">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="px-1 text-center text-[0.7rem] font-medium leading-tight">No photo</span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-2xl font-semibold tracking-tight">{p.full_name || p.login_id || p.email}</h3>
              <p className="text-[0.95rem] text-ink2 [overflow-wrap:anywhere]">
                {[p.login_id ? `User ID ${p.login_id}` : p.email, p.phone ? phoneText(p.phone) : null, [p.city, p.state, p.country && p.country !== "India" ? p.country : null].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {m ? <Badge tone={STATUS_TONE[state]}>{`${m.plan?.name ?? "Member"}: ${STATUS_LABEL[state] ?? state}`}</Badge> : <Badge>No membership</Badge>}
                {m?.member_no && <Badge tone="ink">{m.member_no}</Badge>}
                {r.staff && <Badge tone="ink">Staff: {ROLE_NAME[r.staff.role] ?? r.staff.role}</Badge>}
                {r.chapters_led.length > 0 && <Badge>Chapter coordinator</Badge>}
                {r.chapter && <Badge>Chapter student</Badge>}
                {r.expert && <Badge>Expert: {words(r.expert.status)}</Badge>}
                {isMinor(p.dob) && <Badge tone="warn">Under 18</Badge>}
                {r.public.is_public_now && <Badge tone="good">Public profile</Badge>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {m?.member_no && (
                <a className={small} href={`/m/${m.member_no}`} target="_blank" rel="noreferrer">
                  GRAAS page
                </a>
              )}
              {!r.staff && (
                <button type="button" className="btn btn-go !min-h-9 !px-3 !py-1 text-sm" onClick={() => setReach(true)}>
                  Send a message
                </button>
              )}
              <button type="button" className={small} onClick={exportCsv}>
                Download details (CSV)
              </button>
              <button type="button" className={small} onClick={() => load()}>
                Refresh
              </button>
            </div>
          </div>
          {flash && (
            <div className="print:hidden">
              <Msg tone="good">{flash}</Msg>
            </div>
          )}
          <nav aria-label="Record sections" className="flex flex-wrap gap-1.5 print:hidden">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${tab === id ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink"}`}>
                {label}
                {counts[id] ? <span className="readout ml-1.5 opacity-70">{counts[id]}</span> : null}
              </button>
            ))}
          </nav>
          <div className="min-w-0">
            {reach && (
              <Composer
                target={{ kind: "user", id: p.id, name: p.full_name, stage: m?.status === "pending_payment" ? "pay" : m?.status === "pending_approval" ? "verify" : null }}
                onClose={() => {
                  setReach(false);
                  load();
                }}
              />
            )}
            {tab === "overview" && <Overview r={r} role={role} reload={reload} go={setTab} />}
            {tab === "details" && <Details r={r} reload={reload} />}
            {tab === "id" && <IdAndCertificates key={p.updated_at ?? ""} r={r} org={org} />}
            {tab === "documents" && <DocumentsTab r={r} reload={reload} />}
            {tab === "career" && <Career r={r} />}
            {tab === "payments" && <Payments r={r} org={org} />}
            {tab === "activity" && <Activity r={r} />}
            {tab === "messages" && <Messages r={r} />}
            {tab === "login" && (
              <Login
                r={r}
                role={role}
                onDeleted={() => {
                  onChanged?.();
                  onBack();
                }}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Every account on the portal ---------- */

const KINDS: [string, string][] = [
  ["all", "Everyone"],
  ["active", "Active members"],
  ["pending", "Applied, not active"],
  ["lapsed", "Expired or closed"],
  ["none", "No membership"],
  ["chapter", "Chapter logins and students"],
  ["expert", "Experts"],
  ["staff", "Staff"],
  ["docs", "Documents to check"],
];

const PEOPLE_SORT: SortCol<any>[] = [
  { key: "joined", label: "Joined", type: "date", get: (x) => x.created_at, asc: "Joined first", desc: "Newest first" },
  { key: "name", label: "Name", get: (x) => x.full_name || x.login_id || x.email },
  { key: "what", label: "What they are", get: (x) => x.membership?.plan ?? (x.staff_role ? "Staff" : x.coordinator ? "Chapter coordinator" : x.chapter_student ? "Chapter student" : x.expert ? "Expert" : "Signed up only") },
  { key: "membership", label: "Membership", get: (x) => (x.membership ? (STATUS_LABEL[effectiveStatus(x.membership, istToday())] ?? null) : null) },
  { key: "number", label: "Member number", get: (x) => x.membership?.member_no, asc: "Member number, low to high", desc: "Member number, high to low" },
  { key: "docs", label: "Documents", type: "number", get: (x) => (x.docs_waiting ?? 0) * 1000 + (x.docs ?? 0), asc: "Documents, fewest first", desc: "Documents, to check first" },
  { key: "signin", label: "Last sign-in", type: "date", get: (x) => x.last_sign_in_at },
];

export function People({ role }: { role: string }) {
  const [items, setItems] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const [init] = useState(() => navParams("people"));
  const [q, setQ] = useState(init.q ?? "");
  const [kind, setKind] = useState(init.kind ?? "all");
  const [type, setType] = useState(init.type ?? "");
  const [openId, setOpenId] = useState<string | null>(/^[0-9a-f-]{36}$/.test(init.open ?? "") ? init.open : null);
  const today = useMemo(() => istToday(), []);
  const sorter = useSort("people", PEOPLE_SORT, "joined:desc");
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc("staff_people", { p_search: null });
    if (error || !data?.ok) setErr(data?.error ?? error?.message ?? "Could not load accounts.");
    setItems(data?.items ?? []);
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  const kindOf = useCallback(
    (x: any, k: string) => {
      const s = x.membership ? effectiveStatus(x.membership, today) : "none";
      switch (k) {
        case "active":
          return s === "active";
        case "pending":
          return ["pending_approval", "pending_payment", "suspended"].includes(s);
        case "lapsed":
          return ["expired", "cancelled", "rejected"].includes(s);
        case "none":
          return !x.membership;
        case "chapter":
          return !!x.coordinator || x.chapter_student;
        case "expert":
          return !!x.expert;
        case "staff":
          return !!x.staff_role;
        case "docs":
          return x.docs_waiting > 0;
        default:
          return true;
      }
    },
    [today],
  );
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return sorter.apply((items ?? []).filter((x) => kindOf(x, kind) && inType(x.membership, type) && (!s || [x.full_name, x.email, x.login_id, x.contact_email, x.phone, x.organisation, x.city, x.membership?.member_no, x.membership?.earlier_no].some((v) => String(v ?? "").toLowerCase().includes(s)))));
  }, [items, q, kind, type, kindOf, sorter]);

  if (openId) return <UserRecord userId={openId} role={role} onBack={() => setOpenId(null)} onChanged={load} backLabel="Back to all users" />;

  return (
    <div>
      <p className="max-w-3xl text-ink2">Every account on the portal, including people without a membership: chapter logins and students, experts, staff and anyone who signed up. Open one to see everything GRAAS holds about them, from their details and documents to their ID card and certificates. Each opening is recorded in the Activity log.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {KINDS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setKind(id)} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${kind === id ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink"}`}>
            {label} <span className="readout opacity-70">{(items ?? []).filter((x) => kindOf(x, id)).length}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className={`${lbl} min-w-64 flex-1`}>
          Search
          <input className="field !min-h-10" placeholder="Name, email, mobile, member number, college or city" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <TypeSelect value={type} onChange={setType} plans={(items ?? []).filter((x) => kindOf(x, kind)).map((x) => x.membership)} />
        <SortBox s={sorter} />
        <button
          type="button"
          className="btn btn-quiet !min-h-10 !py-2"
          onClick={() =>
            downloadCsv("graas-all-users", [
              ["Name", "Email or user ID", "Mobile", "Organisation", "City", "State", "Country", "Plan", "Status", "Member number", "Valid until", "Staff role", "Chapter coordinator", "Chapter student", "Expert", "Documents", "Photo", "Account created", "Last sign-in"],
              ...shown.map((x) => [x.full_name, x.login_id ?? x.email, x.phone, x.organisation, x.city, x.state, x.country, x.membership?.plan, x.membership ? STATUS_LABEL[effectiveStatus(x.membership, today)] : "No membership", x.membership?.member_no, x.membership?.ends_on, x.staff_role ? ROLE_NAME[x.staff_role] : "", x.coordinator?.label, x.chapter_student ? "Yes" : "", x.expert ?? "", x.docs, x.photo_updated_at ? "Yes" : "No", shortDate(x.created_at), when(x.last_sign_in_at)]),
            ])
          }
        >
          Download CSV
        </button>
      </div>
      {err && <p role="alert" className="mt-3 font-semibold text-[#8f1a11]">{err}</p>}
      <p className="mt-4 text-sm text-ink2">{items === null ? <Loader size="line" label="Loading users" /> : `Showing ${shown.length} of ${items.length}`}</p>
      <div className="plate mt-2 overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-[0.95rem]">
          <thead className="border-b border-line text-sm text-ink2">
            <tr>
              {[["name", "Name"], ["what", "What they are"], ["membership", "Membership"], ["docs", "Documents"], ["joined", "Joined"], ["signin", "Last sign-in"]].map(([k, h]) => (
                <SortTh key={k} s={sorter} k={k}>
                  {h}
                </SortTh>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((x) => {
              const s = x.membership ? effectiveStatus(x.membership, today) : "none";
              return (
                <tr key={x.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-cobalt-soft" onClick={() => setOpenId(x.id)}>
                  <td className="px-4 py-3">
                    <button type="button" className="text-left font-semibold underline decoration-line underline-offset-4" onClick={() => setOpenId(x.id)}>
                      {x.full_name || x.login_id || x.email}
                    </button>
                    <span className="block text-sm text-ink2">{[x.login_id ?? x.email, x.phone ? phoneText(x.phone) : null].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap gap-1">
                      {x.membership && <Badge>{x.membership.plan}</Badge>}
                      {x.staff_role && <Badge tone="ink">Staff</Badge>}
                      {x.coordinator && <Badge>Chapter coordinator</Badge>}
                      {x.chapter_student && <Badge>Chapter student</Badge>}
                      {x.expert && <Badge>Expert</Badge>}
                      {!x.membership && !x.staff_role && !x.coordinator && !x.expert && !x.chapter_student && <Badge>Signed up only</Badge>}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {x.membership ? (
                      <>
                        <Badge tone={STATUS_TONE[s]}>{STATUS_LABEL[s] ?? s}</Badge>
                        {x.membership.member_no && <span className="readout mt-1 block text-xs">{x.membership.member_no}</span>}
                      </>
                    ) : (
                      <span className="text-sm text-ink2">None</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {x.docs ? `${x.docs} file${x.docs === 1 ? "" : "s"}` : "—"}
                    {x.docs_waiting > 0 && <span className="mt-1 block"><Badge tone="warn">{x.docs_waiting} to check</Badge></span>}
                  </td>
                  <td className="px-4 py-3 text-sm">{shortDate(x.created_at)}</td>
                  <td className="px-4 py-3 text-sm">{x.last_sign_in_at ? shortDate(x.last_sign_in_at) : "Never"}</td>
                </tr>
              );
            })}
            {items !== null && shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink2">
                  Nobody matches.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
