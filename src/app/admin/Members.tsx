"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import { STATUS_LABEL, effectiveStatus, inr, shortDate } from "@/lib/money";
import { usePhoto } from "@/components/member/Details";
import { Badge, Msg, STATUS_TONE, downloadCsv, istToday, lbl, navParams, sb } from "./shared";
import { AddMember } from "./Manage";
import { FULL_RECORD_ROLES, MembershipPanel, UserRecord } from "./Record";
import Loader from "@/components/site/Loader";

type Row = { id: string; user_id: string; status: string; member_no: string | null; organisation: string | null; applied_at: string; approved_at: string | null; activated_at: string | null; starts_on: string | null; ends_on: string | null; is_complimentary: boolean; staff_note: string | null; decision_reason: string | null; profile: any; plan: any };

const FILTERS = [
  ["all", "All"],
  ["pending_approval", "To verify"],
  ["pending_payment", "Awaiting payment"],
  ["active", "Active"],
  ["expiring", "Expiring in 30 days"],
  ["expired", "Expired"],
  ["suspended", "Suspended"],
  ["rejected", "Not approved"],
  ["cancelled", "Closed"],
] as const;

/* Sorting: a click on a column title, or the "Sort by" box (easier on a phone, where the table scrolls sideways).
 * First direction is the useful one for that column: names from A, dates from the newest. Empty cells always go last. */
type SortKey = "name" | "plan" | "status" | "number" | "organisation" | "city" | "applied" | "until";
type Dir = "asc" | "desc";
const COLUMNS: [SortKey, string, Dir][] = [
  ["name", "Name", "asc"],
  ["plan", "Plan", "asc"],
  ["status", "Status", "asc"],
  ["number", "Member number", "asc"],
  ["organisation", "Organisation", "asc"],
  ["city", "City", "asc"],
  ["applied", "Applied", "desc"],
  ["until", "Valid until", "asc"],
];
const SORTS: [string, string][] = [
  ["applied:desc", "Newest first"],
  ["applied:asc", "Oldest first"],
  ["name:asc", "Name, A to Z"],
  ["name:desc", "Name, Z to A"],
  ["plan:asc", "Plan, A to Z"],
  ["plan:desc", "Plan, Z to A"],
  ["status:asc", "Status, to verify first"],
  ["status:desc", "Status, closed first"],
  ["number:asc", "Member number, low to high"],
  ["number:desc", "Member number, high to low"],
  ["organisation:asc", "Organisation, A to Z"],
  ["organisation:desc", "Organisation, Z to A"],
  ["city:asc", "City, A to Z"],
  ["city:desc", "City, Z to A"],
  ["until:asc", "Valid until, ending soonest"],
  ["until:desc", "Valid until, ending last"],
];
const STATUS_ORDER: string[] = FILTERS.map(([id]) => id);
const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const nameOf = (r: Row) => r.profile?.full_name ?? r.profile?.login_id ?? r.profile?.email;

function sortValue(r: Row, key: SortKey, today: string): string {
  const v = {
    name: () => nameOf(r),
    plan: () => r.plan?.name,
    status: () => String(STATUS_ORDER.indexOf(effectiveStatus(r, today)) + 1),
    number: () => r.member_no,
    organisation: () => r.organisation ?? r.profile?.organisation,
    city: () => r.profile?.city,
    applied: () => r.applied_at,
    until: () => r.ends_on,
  }[key]();
  return String(v ?? "").trim();
}

function sortRows(rows: Row[], key: SortKey, dir: Dir, today: string): Row[] {
  const dates = key === "applied" || key === "until";
  return rows
    .map((r) => ({ r, v: sortValue(r, key, today) }))
    .sort((a, b) => {
      if (!a.v || !b.v) return a.v ? -1 : b.v ? 1 : 0;
      const n = dates ? (a.v < b.v ? -1 : a.v > b.v ? 1 : 0) : collator.compare(a.v, b.v);
      return dir === "asc" ? n : -n;
    })
    .map((x) => x.r);
}

/** Short view for staff roles without the full record (finance, support and others): details, membership and payments. */
function Detail({ row, role, today, onBack, onChanged }: { row: Row; role: string; today: string; onBack: () => void; onChanged: () => void }) {
  const p = row.profile ?? {};
  const state = effectiveStatus(row, today);
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    sb()
      .from("orders")
      .select("id,plan_name,term_label,kind,purpose,total_paise,refunded_paise,status,receipt_no,paid_at,created_at,needs_review")
      .eq("user_id", row.user_id)
      .order("created_at", { ascending: false })
      .then(({ data }) => setOrders(data ?? []));
  }, [row.user_id]);

  const item = (k: string, v: React.ReactNode) => (
    <div>
      <dt className="text-xs text-ink2">{k}</dt>
      <dd className="break-words font-medium">{v || "—"}</dd>
    </div>
  );
  const photo = usePhoto(row.user_id, p.photo_updated_at);

  return (
    <div className="grid gap-5">
      <button type="button" className="link justify-self-start" onClick={onBack}>
        Back to members
      </button>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-mist text-slate5 ring-1 ring-line">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="px-1 text-center text-[0.65rem] font-medium leading-tight">No photo</span>
          )}
        </span>
        <h3 className="text-2xl font-semibold tracking-tight">{p.full_name ?? p.email}</h3>
        <Badge tone={STATUS_TONE[state]}>{STATUS_LABEL[state]}</Badge>
        {row.is_complimentary && <Badge>No fee charged</Badge>}
      </div>
      <div className="plate p-5">
        <h4 className="font-semibold">Person</h4>
        <dl className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3 text-[0.95rem] lg:grid-cols-3">
          {item("Email", p.email)}
          {item("Mobile", p.phone)}
          {item("City and state", [p.city, p.state].filter(Boolean).join(", "))}
          {item("School, college, institution or company", p.organisation ?? row.organisation)}
          {row.plan?.audience === "student" ? item("Course", p.course) : item("Designation", p.designation)}
          {item("Account created", shortDate(p.created_at))}
        </dl>
      </div>
      <MembershipPanel row={row} role={role} onChanged={onChanged} />
      <div className="plate p-5">
        <h4 className="font-semibold">Payments by this person</h4>
        {orders.length === 0 && <p className="mt-2 text-sm text-ink2">None yet.</p>}
        <ul className="mt-3 grid gap-2">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-2.5 text-[0.95rem]">
              <span>
                {o.plan_name}, {o.term_label ?? "1 year"} ({o.purpose === "change" ? "type change" : o.kind}), {shortDate(o.paid_at ?? o.created_at)}
                {o.receipt_no ? `, ${o.receipt_no}` : ""}
              </span>
              <span className="flex items-center gap-3">
                <span className="readout">{inr(o.total_paise)}</span>
                <Badge tone={o.status === "paid" ? "good" : o.status === "created" ? "plain" : o.status === "refunded" ? "plain" : "bad"}>{o.status}</Badge>
                {o.needs_review && <Badge tone="warn">Check</Badge>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function Members({ role }: { role: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [init] = useState(() => navParams("members"));
  const [filter, setFilter] = useState(init.status ?? "all");
  const [aud, setAud] = useState(init.aud ?? "");
  const [course, setCourse] = useState(init.course ?? "");
  const [branch, setBranch] = useState(init.branch ?? "");
  const [year, setYear] = useState(init.year ?? "");
  const [gender, setGender] = useState(init.gender ?? "");
  const [q, setQ] = useState(init.q ?? "");
  const [sort, setSort] = useState<{ key: SortKey; dir: Dir }>({ key: "applied", dir: "desc" });
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState("");
  const today = useMemo(() => istToday(), []);
  const soon = useMemo(() => new Date(new Date(today).getTime() + 30 * 86400000).toISOString().slice(0, 10), [today]);

  const load = useCallback(async () => {
    const { data, error } = await sb()
      .from("memberships")
      .select("*, profile:profiles(*), plan:membership_plans(code,name,audience,price_inr,duration_months,requires_approval)")
      .order("applied_at", { ascending: false })
      .limit(3000);
    if (error) setErr(error.message);
    setRows((data ?? []) as Row[]);
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const match = useCallback(
    (r: Row, f: string) => {
      const s = effectiveStatus(r, today);
      if (f === "all") return true;
      if (f === "expiring") return s === "active" && !!r.ends_on && r.ends_on <= soon;
      return s === f;
    },
    [today, soon],
  );
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const found = rows.filter((r) => match(r, filter) && (!aud || (aud === "school" ? r.plan?.code === "school-student" : r.plan?.audience === aud)) && (!course || r.profile?.course === course) && (!branch || r.profile?.branch === branch) && (!year || r.profile?.study_year === year) && (!gender || r.profile?.gender === gender) && (!s || [r.profile?.full_name, r.profile?.email, r.profile?.login_id, r.profile?.contact_email, r.profile?.phone, r.member_no, r.organisation, r.profile?.city, r.profile?.state, r.profile?.country].some((v) => String(v ?? "").toLowerCase().includes(s))));
    return sortRows(found, sort.key, sort.dir, today);
  }, [rows, filter, aud, course, branch, year, gender, q, match, sort, today]);
  const sortBy = (key: SortKey, first: Dir) => setSort((p) => ({ key, dir: p.key === key ? (p.dir === "asc" ? "desc" : "asc") : first }));
  const values = (k: string) => [...new Set(rows.map((r) => r.profile?.[k]).filter(Boolean))].sort() as string[];
  const tally = (k: string) => {
    const m = new Map<string, number>();
    for (const r of shown) if (r.profile?.[k]) m.set(r.profile[k], (m.get(r.profile[k]) ?? 0) + 1);
    return [...m.entries()].sort((x, y) => y[1] - x[1]);
  };

  const open = rows.find((r) => r.id === openId);
  if (open)
    return FULL_RECORD_ROLES.includes(role) ? (
      <UserRecord key={open.user_id} userId={open.user_id} role={role} onBack={() => setOpenId(null)} onChanged={load} backLabel="Back to members" />
    ) : (
      <Detail key={open.id} row={open} role={role} today={today} onBack={() => setOpenId(null)} onChanged={load} />
    );
  if (adding)
    return (
      <AddMember
        role={role}
        onCancel={() => setAdding(false)}
        onDone={(t) => {
          setAdding(false);
          setAdded(t);
          load();
        }}
      />
    );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {added ? <Msg tone="good">{added}</Msg> : <span />}
        {(role === "super_admin" || role === "membership_desk") && (
          <button type="button" className="btn btn-go !min-h-10 !py-2" onClick={() => setAdding(true)}>
            Add a member
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([id, label]) => {
          const n = rows.filter((r) => match(r, id)).length;
          return (
            <button key={id} type="button" onClick={() => setFilter(id)} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${filter === id ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink"}`}>
              {label} <span className="readout opacity-70">{n}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className={`${lbl} min-w-56 flex-1`}>
          Search
          <input className="field !min-h-10" placeholder="Name, email, mobile, member number, college or city" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className={lbl}>
          Type
          <select className="field !min-h-10" value={aud} onChange={(e) => setAud(e.target.value)}>
            <option value="">All types</option>
            <option value="student">Students (school and college)</option>
            <option value="professional">Professional</option>
            <option value="institution">Institution</option>
            <option value="industry">Industry</option>
            <option value="school">School students only</option>
          </select>
        </label>
        {[
          ["Course", course, setCourse, "course"],
          ["Branch", branch, setBranch, "branch"],
          ["Year", year, setYear, "study_year"],
          ["Gender", gender, setGender, "gender"],
        ].map(([label, val, set, key]) => (
          <label key={label as string} className={lbl}>
            {label as string}
            <select className="field !min-h-10 max-w-52" value={val as string} onChange={(e) => (set as (v: string) => void)(e.target.value)}>
              <option value="">All</option>
              {values(key as string).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
        <label className={lbl}>
          Sort by
          <select
            className="field !min-h-10 max-w-64"
            value={`${sort.key}:${sort.dir}`}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(":") as [SortKey, Dir];
              setSort({ key, dir });
            }}
          >
            {SORTS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn btn-quiet !min-h-10 !py-2"
          onClick={() =>
            downloadCsv("graas-members", [
              ["Member number", "Name", "Email or user ID", "Mobile", "Plan", "Status", "Gender", "Organisation", "Designation", "Course", "Branch", "Year of study", "Date of birth", "Parent or guardian", "Guardian mobile", "City", "State", "Applied", "Active from", "Valid until"],
              ...shown.map((r) => [r.member_no, r.profile?.full_name, r.profile?.login_id ?? r.profile?.email, r.profile?.phone, r.plan?.name, STATUS_LABEL[effectiveStatus(r, today)], r.profile?.gender, r.profile?.organisation ?? r.organisation, r.profile?.designation, r.profile?.course, r.profile?.branch, r.profile?.study_year, r.profile?.dob, r.profile?.guardian_name, r.profile?.guardian_phone, r.profile?.city, r.profile?.state, shortDate(r.applied_at), shortDate(r.starts_on), shortDate(r.ends_on)]),
            ])
          }
        >
          Download CSV
        </button>
      </div>
      {err && <p role="alert" className="mt-3 font-semibold text-[#8f1a11]">{err}</p>}
      <p className="mt-4 text-sm text-ink2">{loading ? <Loader size="line" label="Loading members" /> : `Showing ${shown.length} of ${rows.length}`}</p>
      {shown.some((r) => r.profile?.course) && (
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {[
            ["By course", tally("course")],
            ["By branch", tally("branch")],
            ["By gender", tally("gender")],
          ].map(([t, list]) => (
            <div key={t as string} className="plate-soft p-4">
              <p className="text-sm font-semibold">{t as string}</p>
              <ul className="mt-2 grid gap-1 text-sm">
                {(list as [string, number][]).slice(0, 8).map(([k, n]) => (
                  <li key={k} className="flex justify-between gap-3">
                    <span className="truncate">{k}</span>
                    <span className="readout">{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <div className="plate mt-2 overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-[0.95rem]">
          <thead className="border-b border-line text-sm text-ink2">
            <tr>
              {COLUMNS.map(([key, h, first]) => {
                const on = sort.key === key;
                return (
                  <th key={key} className="p-0 font-semibold" aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                    <button type="button" title={`Sort by ${h.toLowerCase()}`} onClick={() => sortBy(key, first)} className={`flex w-full items-center gap-1.5 whitespace-nowrap px-4 py-3 text-left font-semibold hover:text-ink ${on ? "text-ink" : ""}`}>
                      {h}
                      <svg aria-hidden="true" viewBox="0 0 10 14" className="h-3.5 w-2.5 shrink-0" fill="currentColor">
                        <path d="M5 0 9 5H1z" opacity={on && sort.dir === "asc" ? 1 : 0.28} />
                        <path d="M5 14 1 9h8z" opacity={on && sort.dir === "desc" ? 1 : 0.28} />
                      </svg>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const s = effectiveStatus(r, today);
              return (
                <tr key={r.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-cobalt-soft" onClick={() => setOpenId(r.id)}>
                  <td className="px-4 py-3">
                    <button type="button" className="text-left font-semibold underline decoration-line underline-offset-4" onClick={() => setOpenId(r.id)}>
                      {nameOf(r)}
                    </button>
                    <span className="block text-sm text-ink2">{r.profile?.login_id ? <span className="readout">{r.profile.login_id}</span> : r.profile?.phone}</span>
                  </td>
                  <td className="px-4 py-3">{r.plan?.name}</td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</Badge>
                  </td>
                  <td className="readout px-4 py-3 text-sm">{r.member_no ?? ""}</td>
                  <td className="px-4 py-3">{r.organisation ?? r.profile?.organisation}</td>
                  <td className="px-4 py-3">{r.profile?.city}</td>
                  <td className="px-4 py-3">{shortDate(r.applied_at)}</td>
                  <td className="px-4 py-3">{shortDate(r.ends_on)}</td>
                </tr>
              );
            })}
            {!loading && shown.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-ink2">
                  No members match. Applications appear here as soon as people join on the website.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
