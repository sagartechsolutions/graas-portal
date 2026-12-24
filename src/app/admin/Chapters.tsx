"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import LoginSlips, { makeSlips, type Slip } from "@/components/member/LoginSlips";
import { SortBox, SortTh, useSort, type SortCol } from "@/components/ui/Sort";
import { portal } from "@/lib/browser";
import { shortDate } from "@/lib/money";
import { Badge, Msg, downloadCsv, lbl, navParams, sb, small, type Tone } from "./shared";
import { Composer } from "./FollowUps";
import { AskFor } from "./Corrections";
import { ChapterAdd, ChapterManage } from "./Manage";
import { staffLogo, staffPhoto } from "@/components/member/Details";
import { ChapterCertificate, CoordinatorCertificate } from "@/components/member/MemberDocs";
import PrintSave from "@/components/ui/PrintSave";

const STATUS: Record<string, [string, Tone]> = {
  draft: ["Being prepared", "plain"],
  submitted: ["Waiting for approval", "warn"],
  approved: ["Approved", "good"],
  rejected: ["Sent back", "bad"],
  suspended: ["Suspended", "bad"],
};
/** Waiting for a certificate: never issued, or asked for again after it was issued (a new coordinator). */
const certToDo = (c: any) => c.status === "approved" && (!c.certificate_issued_at || (!!c.certificate_requested_at && c.certificate_requested_at > c.certificate_issued_at));
/** What happened to a student after approval. The free seat stays used in every one of these cases. */
const rowBadge = (r: any): [string, Tone] => (r.status !== "active" ? (ROW[r.status] ?? [r.status, "plain"]) : !r.user_id ? ["Account deleted", "plain"] : r.membership?.status === "suspended" ? ["Deactivated", "bad"] : r.membership?.status === "cancelled" ? ["Cancelled", "plain"] : ROW.active);
const ROW: Record<string, [string, Tone]> = {
  pending: ["Waiting for approval", "warn"],
  awaiting_payment: ["Needs payment", "warn"],
  ready: ["Login being set up", "plain"],
  provisioning: ["Login being set up", "plain"],
  active: ["Member", "good"],
  rejected: ["Not approved", "bad"],
  failed: ["Could not create", "bad"],
};
const label = (c: any) => `${c.institution}${c.kind === "college" ? `, ${c.branch === "Other" ? c.branch_other : c.branch} chapter` : " school chapter"}`;

const seatText = (r: any) => (r.seat === "free" ? "Free" : r.seat === "self" ? "Pays self" : ["pending", "awaiting_payment"].includes(r.status) ? "Beyond free seats" : "Paid by college");
const STUDENT_SORT: SortCol<any>[] = [
  { key: "added", label: "Added", type: "date", first: "asc", get: (r) => r.created_at, asc: "In the order they were added", desc: "Added last first" },
  { key: "name", label: "Student", get: (r) => r.full_name },
  { key: "details", label: "Course and year", get: (r) => [r.course === "Other" ? r.course_other : r.course, r.study_year].filter(Boolean).join(", ") },
  { key: "guardian", label: "Parent or guardian", get: (r) => r.guardian_name },
  { key: "seat", label: "Seat", get: seatText },
  { key: "status", label: "Status", get: (r) => rowBadge(r)[0] },
  { key: "number", label: "Member number", get: (r) => r.membership?.member_no, asc: "Member number, low to high", desc: "Member number, high to low" },
];

function Chapter({ c, onBack, onChanged }: { c: any; onBack: () => void; onChanged: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [slips, setSlips] = useState<Slip[]>([]);
  const [note, setNote] = useState("");
  const [seats, setSeats] = useState(String(c.free_seats ?? 15));
  const [months, setMonths] = useState("12");
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [letter, setLetter] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const sorter = useSort("chapter-students", STUDENT_SORT, "added:asc");
  const [own, setOwn] = useState<any>(null);
  const [free, setFree] = useState<{ seats: number; used: number; waiting: number; left: number; next_on: string | null } | null>(null);
  const [reach, setReach] = useState(false);

  const load = useCallback(async () => {
    const { data } = await sb().from("chapter_members").select("*, membership:memberships(member_no,status), profile:profiles!chapter_members_user_id_fkey(must_change_password,photo_updated_at)").eq("chapter_id", c.id).neq("status", "removed").order("created_at");
    setRows(data ?? []);
    if (c.kind === "college") sb().rpc("staff_chapter_slots", { p_id: c.id }).then(({ data: x }) => setFree(x?.free ?? null));
  }, [c.id, c.kind]);
  useEffect(() => {
    if (c.code) sb().rpc("staff_coordinator_certificate", { p_id: c.id }).then(({ data }) => setOwn(data?.ok ? data : null));
  }, [c.id, c.code, c.head_user, c.head_name, c.head_designation]);
  useEffect(() => {
    Promise.resolve().then(load);
    if (c.letter_path)
      sb()
        .storage.from("chapter-docs")
        .createSignedUrl(c.letter_path, 900)
        .then(({ data }) => setLetter(data?.signedUrl ?? null));
  }, [load, c.letter_path]);

  async function act(action: string, value?: number) {
    setMsg(null);
    setBusy(true);
    const { data, error } = await sb().rpc("staff_chapter_action", { p_id: c.id, p_action: action, p_note: note.trim() || null, p_value: value ?? null });
    setBusy(false);
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? error?.message ?? "That did not work." });
    if (action === "approve") {
      setMsg({ tone: "good", text: "Approved. Setting up the students' logins…" });
      const r = await portal("chapter_provision", { chapter_id: c.id });
      setMsg({ tone: "good", text: r.ok ? `Approved. ${r.made ?? 0} logins set up${c.kind === "school" ? ". The coordinator can now print the login slips" : " and emailed"}${r.left ? `; ${r.left} more are on the way` : ""}.` : `Approved. Logins go out within a few minutes. (${r.error})` });
    } else setMsg({ tone: "good", text: "Saved." });
    setNote("");
    onChanged();
    load();
  }
  async function rowAct(action: string) {
    if (!picked.length) return setMsg({ tone: "bad", text: "Tick the students first." });
    setBusy(true);
    const { data, error } = await sb().rpc("staff_roster_action", { p_ids: picked, p_action: action, p_note: note.trim() || null });
    setBusy(false);
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? error?.message ?? "That did not work." });
    setPicked([]);
    setMsg({ tone: "good", text: `${data.count} updated.` });
    if (action === "approve" || action === "retry") {
      const r = await portal("chapter_provision", { chapter_id: c.id });
      if (r.ok) setMsg({ tone: "good", text: `${data.count} updated; ${r.made ?? 0} logins set up${c.kind === "school" ? ". The coordinator can now print the login slips" : " and emailed"}${r.left ? `, ${r.left} more on the way` : ""}.` });
    }
    load();
    onChanged();
  }
  async function resend(id: string) {
    const r = await portal("chapter_resend", { row_id: id });
    setMsg(r.ok ? { tone: "good", text: `New first password sent to ${r.sent_to}.` } : { tone: "bad", text: r.error ?? "Could not send." });
    load();
  }
  async function slip(user: string) {
    setMsg(null);
    setBusy(true);
    const r = await makeSlips([user]);
    setBusy(false);
    if (r.slips.length) setSlips(r.slips);
    else setMsg({ tone: "bad", text: r.error ?? "Could not make the slip." });
    load();
  }
  const [cert, setCert] = useState<"" | "chapter" | "own">("");
  // A logo or photo that reached GRAAS another way, for example by email.
  async function picture(kind: "chapter" | "own", e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMsg(null);
    setBusy(true);
    const problem = kind === "chapter" ? await staffLogo(c.id, file) : await staffPhoto(c.head_user, file);
    setBusy(false);
    if (problem) return setMsg({ tone: "bad", text: problem });
    setMsg({ tone: "good", text: kind === "chapter" ? "The logo is saved. It is now on the chapter certificate." : "The photo is saved. It is now on the coordinator's certificate and account." });
    setCert(kind);
    if (kind === "own") sb().rpc("staff_coordinator_certificate", { p_id: c.id }).then(({ data }) => data?.ok && setOwn(data));
    onChanged();
  }
  async function certificate(action: "issue" | "withdraw" | "coordinator_issue" | "coordinator_withdraw") {
    setMsg(null);
    setBusy(true);
    const { data, error } = await sb().rpc("staff_chapter_certificate", { p_id: c.id, p_action: action, p_note: note.trim() || null });
    setBusy(false);
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? error?.message ?? "That did not work." });
    setMsg({ tone: "good", text: action === "issue" ? "Both certificates are issued. The coordinator gets one email, adds the logo and photo, and can print them." : action === "coordinator_issue" ? "Coordinator certificate issued. The coordinator gets an email, adds a photo, and can print it." : "Certificate withdrawn. The coordinator sees the reason." });
    setNote("");
    setCert("");
    setOwn(data);
    onChanged();
  }
  const shown = sorter.apply(rows.filter((r) => filter === "all" || r.status === filter || (filter === "notsent" && r.status === "active" && !r.login_sent_at)));
  const counts = useMemo(() => rows.reduce((a: Record<string, number>, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {}), [rows]);

  return (
    <div className="grid gap-5">
      <button type="button" className="link justify-self-start text-sm" onClick={onBack}>
        Back to all chapters
      </button>
      {c.removed_at && <Msg tone="bad">This chapter was removed on {shortDate(String(c.removed_at).slice(0, 10))}. Restore it to work with it again.</Msg>}
      <ChapterManage c={c} onChanged={() => onChanged()} />
      <div className="plate grid gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xl font-semibold">{label(c)}</p>
            <p className="text-sm text-ink2">
              {c.kind === "school" ? "School chapter" : "College chapter"}, {c.city}, {c.state}
              {c.code ? `, ${c.code}` : ""}
            </p>
          </div>
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS[c.status]?.[1]}>{STATUS[c.status]?.[0]}</Badge>
            <button type="button" className={small} onClick={() => setReach(true)}>
              Message the coordinator
            </button>
          </span>
        </div>
        <dl className="grid gap-x-6 gap-y-3 text-[0.95rem] sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Coordinator", `${c.head_name ?? ""}, ${c.head_designation ?? ""}`],
            ["Coordinator contact", `${c.head_email ?? ""}, ${c.head_phone ?? ""}`],
            ["Department", c.head_department ?? "—"],
            ["Principal", c.principal_name ?? "—"],
            ["Address", [c.address, c.pincode].filter(Boolean).join(", ") || "—"],
            ["Website", c.website ?? "—"],
            ["Sent to GRAAS", c.submitted_at ? shortDate(c.submitted_at) : "—"],
            ["Approved", c.approved_at ? shortDate(c.approved_at) : "—"],
            ["Valid until", c.valid_until ? shortDate(c.valid_until) : "—"],
            ...(c.earlier_code ? [["Earlier number (still opens this record)", c.earlier_code]] : []),
            ["Free seats", c.kind === "school" ? "Every student" : free ? `${free.used} of ${free.seats} used, ${free.left} left${free.waiting ? `, ${free.waiting} waiting for approval` : ""}${c.approved_at && free.next_on ? `. New ones on ${shortDate(free.next_on)}, after renewal` : ""}` : "Counting"],
            ["Students", `${rows.length} on the list, ${rows.filter((r) => rowBadge(r)[0] === "Member").length} members`],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-ink2">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-3">
          {letter ? (
            <a href={letter} target="_blank" rel="noopener noreferrer" className="btn btn-go">
              Open the principal&apos;s letter
            </a>
          ) : (
            <Badge tone="bad">No letter uploaded</Badge>
          )}
          {c.decision_reason && <span className="text-sm text-ink2">Last reason given: {c.decision_reason}</span>}
        </div>
        {c.status === "approved" && (
          <div className="grid gap-2">
            <p className="text-sm text-ink2">The coordinator cannot change the approved letter or details. You can ask for a new one; the answer comes to Change requests.</p>
            <AskFor target={c.id} kinds={[["letter", "Ask for a new letter"], ["chapter", "Ask to correct the details or logo"]]} />
          </div>
        )}
        {c.staff_note && <p className="whitespace-pre-line rounded-xl bg-mist px-4 py-3 text-sm">{c.staff_note}</p>}
        <label className={lbl}>
          Note or reason (the coordinator sees a reason when you send back or suspend)
          <textarea className="field min-h-20" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </label>
        <div className="flex flex-wrap gap-2">
          {c.status === "submitted" && (
            <>
              <button type="button" className="btn btn-go" disabled={busy} onClick={() => act("approve")}>
                Approve chapter and its students
              </button>
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => act("reject")}>
                Send back with the reason
              </button>
            </>
          )}
          {c.status === "approved" && (
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => act("suspend")}>
              Suspend
            </button>
          )}
          {c.status === "suspended" && (
            <button type="button" className="btn btn-go" disabled={busy} onClick={() => act("reinstate")}>
              Reinstate
            </button>
          )}
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => act("note")}>
            Save note
          </button>
        </div>
        <div className="flex flex-wrap items-end gap-4 border-t border-line pt-4">
          {c.kind === "college" && (
            <label className={lbl}>
              Free seats
              <span className="flex gap-2">
                <input className="field w-24" inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} />
                <button type="button" className={small} disabled={busy} onClick={() => act("seats", Number(seats))}>
                  Set
                </button>
              </span>
              <span className="max-w-xs text-xs font-normal text-ink2">A seat is used once you approve the student. Removing, deactivating or deleting the student does not give it back. To make an exception, raise this number.</span>
            </label>
          )}
          {["approved", "suspended"].includes(c.status) && (
            <label className={lbl}>
              Extend by months
              <span className="flex gap-2">
                <input className="field w-24" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} />
                <button type="button" className={small} disabled={busy} onClick={() => act("extend", Number(months))}>
                  Extend
                </button>
              </span>
            </label>
          )}
        </div>
        {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      </div>

      {c.code && (
        <div className="plate grid gap-5 p-5 sm:p-6 print:border-0 print:p-0">
          <div className="print:hidden">
            <p className="text-lg font-semibold">Certificates</p>
            <p className="text-sm text-ink2">
              A separate approval: the coordinator cannot open a certificate until you issue it. &quot;Approve and issue both&quot; gives the chapter and its coordinator theirs in one step. The logo and photo are asked for before each one opens.
              {c.certificate_requested_at && (!c.certificate_issued_at || c.certificate_requested_at > c.certificate_issued_at) ? ` Asked for on ${shortDate(c.certificate_requested_at)}.` : ""}
            </p>
          </div>
          <div className="grid gap-3 print:hidden">
            {[
              { id: "chapter" as const, title: "Chapter certificate", who: label(c), at: c.certificate_issued_at, opened: c.certificate_opened_at, has: !!c.logo_path, what: "logo", on: "issue" as const, off: "withdraw" as const },
              { id: "own" as const, title: "Coordinator certificate", who: `${c.head_name ?? ""}${c.head_designation ? `, ${c.head_designation}` : ""}`, at: own?.cert?.issued_at, opened: own?.cert?.opened_at, has: !!own?.photo_at, what: "photo", on: "coordinator_issue" as const, off: "coordinator_withdraw" as const },
            ].map((x) => (
              <div key={x.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {x.title} <Badge tone={x.at ? "good" : "warn"}>{x.at ? `Issued ${shortDate(x.at)}` : "Not issued"}</Badge>
                  </p>
                  <p className="text-sm text-ink2">{x.who}</p>
                  <p className="mt-1 text-sm text-ink2">
                    {x.has ? `With the ${x.what}.` : `No ${x.what} yet.`}{" "}
                    {x.opened ? `Generated ${shortDate(x.opened)}, so a new ${x.what} now comes to Change requests.` : x.has ? "The coordinator can still change it until the certificate is generated." : `The coordinator is asked for it before the certificate opens.`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className={`btn btn-quiet !min-h-10 cursor-pointer focus-within:ring-2 focus-within:ring-ink ${busy ? "pointer-events-none opacity-60" : ""}`}>
                    {x.has ? `Change the ${x.what}` : `Add the ${x.what}`}
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => picture(x.id, e)} />
                  </label>
                  <button type="button" className="btn btn-quiet !min-h-10" onClick={() => setCert(cert === x.id ? "" : x.id)}>{cert === x.id ? "Hide" : "See it"}</button>
                  {cert === x.id && x.at && <PrintSave admin />}
                  {c.status === "approved" && !x.at && <button type="button" className={`btn ${x.id === "chapter" || c.certificate_issued_at ? "btn-go" : "btn-quiet"} !min-h-10`} disabled={busy} onClick={() => certificate(x.on)}>{x.id === "chapter" && !own?.cert ? "Approve and issue both" : "Approve and issue"}</button>}
                  {x.at && <button type="button" className="btn btn-quiet !min-h-10" disabled={busy} onClick={() => certificate(x.off)}>Withdraw (reason above)</button>}
                </div>
              </div>
            ))}
            <p className="text-sm text-ink2">When you change the coordinator, the old coordinator&apos;s certificate ends by itself and the check page says so. The new coordinator needs a new one.</p>
          </div>
          {cert && !(cert === "chapter" ? c.logo_path : own?.photo_at) && <Msg tone="warn">The {cert === "chapter" ? "logo" : "photo"} is not added yet, so its place is marked here. The mark is not printed. {cert === "chapter" ? "Without a logo, the name of the coordinator stands there." : "Without a photo, this place stays empty."}</Msg>}
          {cert === "chapter" && <ChapterCertificate c={c} preview />}
          {cert === "own" && <CoordinatorCertificate preview c={{ ...c, coordinator: own }} cert={own?.cert ?? { no: "Given when issued", issued_at: new Date().toISOString(), name: c.head_name, designation: c.head_designation }} />}
        </div>
      )}

      <div className="plate grid gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-lg font-semibold">Students</p>
          <div className="flex flex-wrap items-end gap-2">
            <select className="field !min-h-10 w-auto" aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All ({rows.length})</option>
              {Object.entries(counts).map(([k, n]) => (
                <option key={k} value={k}>
                  {ROW[k]?.[0] ?? k} ({n})
                </option>
              ))}
              <option value="notsent">Login not sent or given</option>
            </select>
            <SortBox s={sorter} />
            <button
              type="button"
              className={small}
              onClick={() =>
                downloadCsv(`chapter-${c.code ?? c.id.slice(0, 8)}`, [
                  ["Name", "Email or user ID", "Contact email", "Mobile", "Gender", "Date of birth", "Course", "Year or class", "Branch", "Roll", "Parent or guardian", "Parent mobile", "Seat", "Status", "Member number"],
                  ...sorter.apply(rows).map((r) => [r.full_name, r.login_id ?? r.email, r.contact_email, r.phone, r.gender, r.dob, r.course === "Other" ? r.course_other : r.course, r.study_year, r.branch === "Other" ? r.branch_other : r.branch, r.roll_no, r.guardian_name, r.guardian_phone, r.seat, ROW[r.status]?.[0] ?? r.status, r.membership?.member_no]),
                ])
              }
            >
              CSV
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-go !min-h-10" disabled={busy || c.status !== "approved"} onClick={() => rowAct("approve")}>
            Approve ticked
          </button>
          <button type="button" className="btn btn-quiet !min-h-10" disabled={busy} onClick={() => rowAct("reject")}>
            Do not approve (reason above)
          </button>
          <button type="button" className="btn btn-quiet !min-h-10" disabled={busy} onClick={() => rowAct("retry")}>
            Try failed again
          </button>
          {c.status !== "approved" && <span className="self-center text-sm text-ink2">Students are approved together with the chapter.</span>}
        </div>
        {slips.length > 0 && <LoginSlips slips={slips} onClose={() => setSlips([])} />}
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-mist text-left">
              <tr>
                <th className="p-2.5">
                  <input type="checkbox" className="h-4 w-4" checked={shown.length > 0 && shown.every((r) => picked.includes(r.id))} onChange={(e) => setPicked(e.target.checked ? shown.map((r) => r.id) : [])} aria-label="Tick all" />
                </th>
                {[["name", "Student"], ["details", "Details"], ["guardian", "Parent or guardian"], ["seat", "Seat"], ["status", "Status"], ["number", "Member number"]].map(([k, h]) => (
                  <SortTh key={k} s={sorter} k={k} className="p-2.5">
                    {h}
                  </SortTh>
                ))}
                <th className="p-2.5" />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-t border-line align-top">
                  <td className="p-2.5">
                    <input type="checkbox" className="h-4 w-4" checked={picked.includes(r.id)} onChange={(e) => setPicked((x) => (e.target.checked ? [...x, r.id] : x.filter((y) => y !== r.id)))} aria-label={`Tick ${r.full_name}`} />
                  </td>
                  <td className="p-2.5">
                    <span className="block font-medium">{r.full_name}</span>
                    <span className="text-ink2">{r.login_id ? <span className="readout">{r.login_id}</span> : r.email}</span>
                    {r.contact_email && <span className="block text-ink2">{r.contact_email}</span>}
                    {r.phone && <span className="block text-ink2">{r.phone}</span>}
                  </td>
                  <td className="p-2.5 text-ink2">
                    {r.gender}, born {r.dob ? shortDate(r.dob) : "—"}
                    <br />
                    {[r.course === "Other" ? r.course_other : r.course, r.study_year, r.branch === "Other" ? r.branch_other : r.branch].filter(Boolean).join(", ")}
                    {r.roll_no ? `, roll ${r.roll_no}` : ""}
                  </td>
                  <td className="p-2.5 text-ink2">{r.guardian_name ? `${r.guardian_name}, ${r.guardian_phone ?? ""}` : "—"}</td>
                  <td className="p-2.5">{seatText(r)}</td>
                  <td className="p-2.5">
                    <Badge tone={rowBadge(r)[1]}>{rowBadge(r)[0]}</Badge>
                    {r.status === "active" && <span className="mt-1 block text-xs text-ink2">{r.login_sent_at ? `Login ${r.login_id ? "given" : "sent"} ${shortDate(r.login_sent_at)}` : r.login_id ? "Waiting for a login slip" : r.login_error ? `Not sent: ${r.login_error}` : "Sending…"}</span>}
                    {r.status === "active" && r.profile && <span className="block text-xs text-ink2">{r.profile.must_change_password ? "Not signed in yet" : "Signed in"}{r.profile.photo_updated_at ? ", photo added" : ""}</span>}
                    {(r.reason || (r.status === "failed" && r.login_error)) && <span className="mt-1 block text-xs text-[#8f1a11]">{r.reason ?? r.login_error}</span>}
                  </td>
                  <td className="readout p-2.5">{r.membership?.member_no ?? "—"}</td>
                  <td className="p-2.5">
                    {r.status === "active" && r.login_id && r.user_id && (
                      <button type="button" className={small} disabled={busy} onClick={() => slip(r.user_id)}>
                        Login slip
                      </button>
                    )}
                    {r.status === "active" && !r.login_id && r.profile?.must_change_password && (
                      <button type="button" className={small} onClick={() => resend(r.id)}>
                        Resend login
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {reach && <Composer target={{ kind: "chapter", id: c.id, stage: c.status === "draft" ? "chapter_draft" : c.status === "rejected" ? "chapter_changes" : c.status === "approved" ? "chapter_students" : null, name: c.head_name }} onClose={() => setReach(false)} />}
    </div>
  );
}

type Counts = Record<string, { all: number; waiting: number; active: number }>;

export function Chapters() {
  const [list, setList] = useState<any[]>([]);
  const [counts, setCounts] = useState<Counts>({});
  const cols = useMemo<SortCol<any>[]>(
    () => [
      { key: "opened", label: "Started", type: "date", get: (c) => c.created_at, asc: "Oldest first", desc: "Newest first" },
      { key: "name", label: "Institution", get: (c) => c.institution },
      { key: "code", label: "Chapter number", get: (c) => c.code, asc: "Chapter number, low to high", desc: "Chapter number, high to low" },
      { key: "city", label: "City", get: (c) => c.city },
      { key: "head", label: "Coordinator", get: (c) => c.head_name },
      { key: "students", label: "Students", type: "number", get: (c) => counts[c.id]?.all ?? 0, asc: "Students, fewest first", desc: "Students, most first" },
      { key: "waiting", label: "Students waiting", type: "number", only: "desc", get: (c) => counts[c.id]?.waiting ?? 0, desc: "Students waiting, most first" },
      { key: "until", label: "Valid until", type: "date", first: "asc", get: (c) => c.valid_until, asc: "Valid until, ending soonest", desc: "Valid until, ending last" },
    ],
    [counts],
  );
  const sorter = useSort("chapters", cols, "opened:desc");
  const [tab, setTab] = useState(navParams("chapters").status ?? "submitted");
  const [open, setOpen] = useState<any | null>(null);
  const [want] = useState(() => (/^[0-9a-f-]{36}$/.test(navParams("chapters").open ?? "") ? navParams("chapters").open : null));
  const [q, setQ] = useState("");
  const [kind, setKind] = useState(navParams("chapters").kind ?? "");
  const [adding, setAdding] = useState(false);
  const [addedMsg, setAddedMsg] = useState("");
  const load = useCallback(async () => {
    const { data } = await sb().from("chapters").select("*").order("created_at", { ascending: false });
    setList(data ?? []);
    const { data: r } = await sb().from("chapter_members").select("chapter_id,status");
    const c: Counts = {};
    for (const x of r ?? []) {
      if (x.status === "removed") continue;
      c[x.chapter_id] ??= { all: 0, waiting: 0, active: 0 };
      c[x.chapter_id].all++;
      if (x.status === "pending") c[x.chapter_id].waiting++;
      if (x.status === "active") c[x.chapter_id].active++;
    }
    setCounts(c);
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  // A link from Follow-ups opens that chapter once the list is in.
  useEffect(() => {
    if (want && !open && list.length) {
      const c = list.find((x) => x.id === want);
      if (c) Promise.resolve().then(() => setOpen(c));
    }
  }, [want, open, list]);
  if (open) {
    const fresh = list.find((x) => x.id === open.id) ?? open;
    return <Chapter key={fresh.id + fresh.status + fresh.free_seats + fresh.valid_until + (fresh.removed_at ?? "") + fresh.head_user} c={fresh} onBack={() => setOpen(null)} onChanged={load} />;
  }
  if (adding) return <ChapterAdd onCancel={() => setAdding(false)} onDone={(t) => { setAdding(false); setAddedMsg(t); setTab("draft"); load(); }} />;
  const tabs: [string, string][] = [
    ["submitted", "Waiting for approval"],
    ["students", "Approved, students waiting"],
    ["approved", "Approved"],
    ["certificate", "Certificates to issue"],
    ["draft", "Being prepared"],
    ["rejected", "Sent back"],
    ["suspended", "Suspended"],
    ["removed", "Removed"],
  ];
  const shown = list.filter((c) => {
    const inTab = tab === "removed" ? !!c.removed_at : c.removed_at ? false : tab === "students" ? c.status === "approved" && (counts[c.id]?.waiting ?? 0) > 0 : tab === "certificate" ? certToDo(c) : c.status === tab;
    return inTab && (!kind || c.kind === kind) && (!q || `${c.institution} ${c.code ?? ""} ${c.earlier_code ?? ""} ${c.city ?? ""} ${c.head_name ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  });
  return (
    <div className="grid gap-5">
      <p className="text-ink2">
        College chapters are branch-wise, with a faculty coordinator, at least 10 students and a principal&apos;s letter; the first 15 students are free. School chapters are free for every student, and only the school can add students. Approving a chapter approves the students on its list and sends their logins.
      </p>
      <div className="flex flex-wrap gap-2">
        {tabs.map(([id, t]) => {
          const n = id === "removed" ? list.filter((c) => c.removed_at).length : id === "students" ? list.filter((c) => !c.removed_at && c.status === "approved" && (counts[c.id]?.waiting ?? 0) > 0).length : id === "certificate" ? list.filter((c) => !c.removed_at && certToDo(c)).length : list.filter((c) => !c.removed_at && c.status === id).length;
          return (
            <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === id ? "bg-ink text-white" : "bg-mist text-ink2 hover:text-ink"}`}>
              {t} ({n})
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <input className="field !min-h-10 max-w-sm" placeholder="Search institution, number, city or coordinator" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className={lbl}>
          Type
          <select className="field !min-h-10" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">All chapters</option>
            <option value="college">College chapters</option>
            <option value="school">School chapters</option>
          </select>
        </label>
        <SortBox s={sorter} />
        <button type="button" className="btn btn-go !min-h-10 !py-2 ml-auto" onClick={() => setAdding(true)}>
          Open a chapter
        </button>
      </div>
      {addedMsg && <Msg tone="good">{addedMsg}</Msg>}
      {shown.length === 0 && <p className="text-ink2">Nothing here.</p>}
      <ul className="grid gap-3">
        {sorter.apply(shown).map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => setOpen(c)} className="plate grid w-full gap-1 p-4 text-left transition-colors hover:border-ink sm:grid-cols-[1fr_auto] sm:items-center">
              <span>
                <span className="block font-semibold">{label(c)}</span>
                <span className="text-sm text-ink2">
                  {c.kind === "school" ? "School" : "College"}, {c.city}. Coordinator {c.head_name}. {counts[c.id]?.all ?? 0} students, {counts[c.id]?.active ?? 0} members
                  {counts[c.id]?.waiting ? `, ${counts[c.id].waiting} waiting` : ""}.
                </span>
              </span>
              <span className="flex items-center gap-2">
                {c.code && <span className="readout text-sm">{c.code}</span>}
                <Badge tone={STATUS[c.status]?.[1]}>{STATUS[c.status]?.[0]}</Badge>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
