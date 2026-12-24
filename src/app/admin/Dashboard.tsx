"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { STATUS_LABEL } from "@/lib/money";
import { numberText } from "@/lib/numbers";
import { sb } from "./shared";
import { BarList, CountUp, Delta, Funnel, Ring, SERIES, SegmentedBar, Sparkline, TrendChart, num, pct, rupees, rupeesShort, type Point, type Row } from "./viz";
import Loader from "@/components/site/Loader";

/*
 * Admin dashboard (14 Dec 2026, Sagar: "make it interactive and creative with graphs and animation, so data can be
 * analysed easily; cards should be functional and clickable"). Every card, bar, segment and list row opens the matching
 * Admin section already filtered (go(tab, filters) puts the filters in the address). Data: staff_dashboard (current
 * counts and the set-up checklist) and staff_dashboard_insights(days) (trends and breakdowns for the chosen period).
 */

type Go = (tab: string, params?: Record<string, string>) => void;

const PERIODS: { days: number; label: string; since: string; before: string }[] = [
  { days: 7, label: "7 days", since: "in the last 7 days", before: "the 7 days before" },
  { days: 30, label: "30 days", since: "in the last 30 days", before: "the 30 days before" },
  { days: 90, label: "90 days", since: "in the last 90 days", before: "the 90 days before" },
  { days: 365, label: "12 months", since: "in the last 12 months", before: "the 12 months before" },
  { days: 0, label: "All time", since: "since the start", before: "" },
];

// Colour follows the category, whatever is filtered or how many there are.
const TYPES: { key: string; label: string; color: string; from: string[] }[] = [
  { key: "student", label: "Students", color: SERIES.blue, from: ["student"] },
  { key: "professional", label: "Professionals", color: SERIES.green, from: ["professional"] },
  { key: "organisation", label: "Organisations", color: SERIES.violet, from: ["institution", "industry"] },
];

const METRICS: { key: string; label: string; field: string; kind: "bar" | "line"; money?: boolean; note: string }[] = [
  { key: "signups", label: "Accounts created", field: "signups", kind: "bar", note: "New logins on the portal, members or not" },
  { key: "applications", label: "Applications", field: "applications", kind: "bar", note: "Membership applications started" },
  { key: "members", label: "New members", field: "members", kind: "bar", note: "Memberships that became active" },
  { key: "money", label: "Money collected", field: "collected_paise", kind: "bar", money: true, note: "Paid, after refunds" },
  { key: "active", label: "Active members", field: "active", kind: "line", note: "Members active at the end of each period" },
];

const day = (iso: string) => new Date(`${iso}T00:00:00`);
function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
const initials = (n?: string | null) =>
  (n ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

/* ---------- pieces ---------- */

function Card({ title, sub, action, children, className = "", busy = false }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; busy?: boolean }) {
  return (
    <section className={`plate flex min-w-0 flex-col p-5 sm:p-6 ${className}`}>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold">{title}</h3>
          {sub && <p className="text-sm text-ink2">{sub}</p>}
        </div>
        {action}
      </header>
      <div className={`min-w-0 flex-1 transition-opacity ${busy ? "opacity-50" : ""}`}>{children}</div>
    </section>
  );
}

function SeeAll({ onClick, label = "See all" }: { onClick?: () => void; label?: string }) {
  if (!onClick) return null;
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
      {label}
      <Arrow />
    </button>
  );
}

function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className={className}>
      <path d="M3 8h9M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Pills({ items, value, onChange, label }: { items: [string, string][]; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 rounded-full bg-mist p-1">
      {items.map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={`rounded-full px-3 py-1 text-[0.82rem] font-semibold transition-colors ${value === k ? "bg-white text-ink shadow-[0_1px_3px_rgba(0,14,33,0.12)]" : "text-ink2 hover:text-ink"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

function Kpi({ i, label, value, format = num, foot, spark, sparkColor, onOpen, tone }: { i: number; label: string; value: number; format?: (n: number) => string; foot?: React.ReactNode; spark?: number[]; sparkColor?: string; onOpen?: () => void; tone?: "warn" }) {
  const reduce = useReducedMotion();
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium text-ink2">
          {label}
          {tone === "warn" && value > 0 && <span className="h-2 w-2 rounded-full bg-[#f2a600]" aria-hidden="true" />}
        </span>
        {onOpen && (
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-ink opacity-50 transition-opacity group-hover:opacity-100">
            <span className="hidden sm:inline">Open</span>
            <Arrow className="transition-transform group-hover:translate-x-0.5" />
          </span>
        )}
      </span>
      <span className="mt-1.5 block text-[1.45rem] font-semibold leading-none tracking-tight sm:text-[1.9rem]">
        <CountUp value={value} format={format} />
      </span>
      {spark && spark.length > 1 ? (
        <span className="mt-3 block">
          <Sparkline values={spark} color={sparkColor} label={`${label} trend`} />
        </span>
      ) : (
        <span className="mt-3 block h-9" aria-hidden="true" />
      )}
      <span className="mt-2 block min-h-5 text-xs text-ink2">{foot}</span>
    </>
  );
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: reduce ? 0 : i * 0.05 }}>
      {onOpen ? (
        <button type="button" onClick={onOpen} className={`card card-lift group block h-full w-full p-4 text-left sm:p-5 ${tone === "warn" && value > 0 ? "border-[#f2d28a]" : ""}`}>
          {body}
        </button>
      ) : (
        <div className="card h-full p-4 sm:p-5">{body}</div>
      )}
    </motion.div>
  );
}

function Person({ name, sub, right, onClick }: { name: string; sub: React.ReactNode; right?: React.ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mist text-xs font-semibold text-slate7 ring-1 ring-line">{initials(name)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.92rem] font-semibold">{name}</span>
        <span className="block truncate text-xs text-ink2">{sub}</span>
      </span>
      {right && <span className="shrink-0 text-right text-sm">{right}</span>}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-mist">
      {inner}
    </button>
  ) : (
    <div className="flex items-center gap-3 px-2 py-2">{inner}</div>
  );
}

/* ---------- dashboard ---------- */

export function Dashboard({ go, can, role }: { go: Go; can: (tab: string) => boolean; role: string }) {
  const [days, setDays] = useState(30);
  const [d, setD] = useState<any>(null);
  const [x, setX] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [metric, setMetric] = useState("signups");
  const [study, setStudy] = useState("course");
  const [place, setPlace] = useState("state");
  const [money, setMoney] = useState("plans");
  const [extra, setExtra] = useState({ docs: 0, experts: 0, sessions: 0, opps: 0, changes: 0 });

  const open = useCallback((tab: string, params?: Record<string, string>) => (can(tab) ? () => go(tab, params) : undefined), [can, go]);

  useEffect(() => {
    let saved = 30;
    try {
      saved = Number(localStorage.getItem("graas-dash-days") ?? 30);
    } catch {}
    if ([7, 30, 90, 365, 0].includes(saved)) Promise.resolve().then(() => setDays(saved));
  }, []);

  const loadNow = useCallback(async () => {
    const n = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
    const [a, b, docs, experts, sessions, opps, waiting] = await Promise.all([
      sb().rpc("staff_dashboard"),
      sb().rpc("staff_dashboard_insights", { p_days: days }),
      n(sb().from("member_documents").select("id", { count: "exact", head: true }).eq("verify_status", "requested")),
      n(sb().from("experts").select("user_id", { count: "exact", head: true }).eq("status", "pending")),
      n(sb().from("events").select("id", { count: "exact", head: true }).eq("status", "pending")),
      n(sb().from("opportunities").select("id", { count: "exact", head: true }).eq("status", "pending")),
      sb().rpc("staff_todo"),
    ]);
    setD(a.data);
    if (b.error || !b.data?.ok) setErr(b.data?.error ?? b.error?.message ?? "The charts could not be loaded.");
    else {
      setErr("");
      setX(b.data);
    }
    setExtra({ docs, experts, sessions, opps, changes: waiting.data?.changes ?? 0 });
    setBusy(false);
  }, [days]);
  useEffect(() => {
    Promise.resolve().then(() => {
      setBusy(true);
      loadNow();
    });
  }, [loadNow]);

  const period = PERIODS.find((p) => p.days === days) ?? PERIODS[1];
  const series: any[] = useMemo(() => x?.series ?? [], [x]);
  const monthly = x?.period?.bucket === "month";
  const points = useCallback(
    (field: string): Point[] =>
      series.map((s) => {
        const dt = day(s.d);
        return {
          label: monthly ? dt.toLocaleDateString("en-IN", { month: "short" }) : dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
          long: monthly ? dt.toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : dt.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
          value: Number(s[field] ?? 0),
        };
      }),
    [series, monthly],
  );

  if (!d && !x) return <Loader size="card" label="Loading the dashboard" />;

  const t = x?.totals ?? {};
  const prev = x?.previous ?? null;
  const byType = x?.by_type ?? d?.by_audience ?? {};
  const typeCount = (ty: (typeof TYPES)[number]) => ty.from.reduce((s, k) => s + Number(byType[k] ?? 0), 0);
  const activeNow = TYPES.reduce((s, ty) => s + typeCount(ty), 0);
  /* The office view of the four number categories: what each is made of, and the latest number given. */
  const cat = x?.categories ?? null;
  const inside: { label: string; code: string; parts: { l: string; n: number; go?: () => void }[] }[] = cat
    ? [
        { label: "Students", code: "STU", parts: [{ l: "College", n: cat.students?.college ?? 0, go: open("members", { status: "active", aud: "college" }) }, { l: "School", n: cat.students?.school ?? 0, go: open("members", { status: "active", aud: "school" }) }] },
        { label: "Professionals", code: "PRO", parts: [{ l: "All", n: cat.professionals?.active ?? 0, go: open("members", { status: "active", aud: "professional" }) }] },
        { label: "Organisations", code: "ORG", parts: [{ l: "Institutions", n: cat.organisations?.institutions ?? 0, go: open("members", { status: "active", aud: "institution" }) }, { l: "Industries", n: cat.organisations?.industries ?? 0, go: open("members", { status: "active", aud: "industry" }) }] },
        { label: "Chapters", code: "CHAP", parts: [{ l: "College", n: cat.chapters?.college ?? 0, go: open("chapters", { status: "approved", kind: "college" }) }, { l: "School", n: cat.chapters?.school ?? 0, go: open("chapters", { status: "approved", kind: "school" }) }] },
      ]
    : [];
  const m = METRICS.find((q) => q.key === metric) ?? METRICS[0];
  const metricTotal = m.kind === "line" ? Number(series.at(-1)?.[m.field] ?? 0) : Number(t[m.field] ?? 0);
  const g = d?.gateway ?? {};

  const checks: { ok: boolean; text: string; tab: string }[] = d
    ? [
        { ok: d.fees_missing === 0, text: d.fees_missing === 0 ? "Every published plan has a fee" : `${d.fees_missing} plan${d.fees_missing === 1 ? " has" : "s have"} no fee yet`, tab: "plans" },
        { ok: !!(g.key_id && g.has_secret), text: g.key_id && g.has_secret ? `Razorpay keys saved (${g.mode} mode)` : "Razorpay keys not entered", tab: "gateway" },
        { ok: !!g.enabled, text: g.enabled ? "Online payment is switched on" : "Online payment is switched off", tab: "gateway" },
        { ok: !!g.has_webhook_secret, text: g.has_webhook_secret ? "Payment webhook set up" : "Payment webhook not set up", tab: "gateway" },
        { ok: !!(d.org?.email && d.org?.phone && d.org?.address), text: d.org?.email && d.org?.phone && d.org?.address ? "Official contact details filled in" : "Official email, phone and address missing (shown on receipts)", tab: "settings" },
        { ok: d.policies_saved > 0, text: d.policies_saved > 0 ? "Policies reviewed and saved" : "Policies are still starting drafts", tab: "policies" },
      ]
    : [];
  const todo: { n: number; label: string; tab: string; params?: Record<string, string> }[] = d
    ? [
        { n: d.pending_approval, label: "applications to verify", tab: "members", params: { status: "pending_approval" } },
        { n: extra.changes, label: "change requests to decide", tab: "corrections" },
        { n: extra.docs, label: "certificates to verify", tab: "documents", params: { status: "requested" } },
        { n: d.chapters_waiting ?? 0, label: "chapter applications to approve", tab: "chapters" },
        { n: d.roster_waiting ?? 0, label: "chapter students to approve", tab: "chapters" },
        { n: d.roster_failed ?? 0, label: "chapter logins that need attention", tab: "chapters" },
        { n: d.refund_requests, label: "refunds waiting", tab: "payments", params: { status: "all" } },
        { n: d.needs_review, label: "payments to check", tab: "payments", params: { status: "review" } },
        { n: d.open_tickets, label: "help requests to answer", tab: "helpdesk" },
        { n: d.enquiries_new, label: "new enquiries", tab: "leads" },
        { n: extra.experts, label: "requests to host sessions", tab: "events" },
        { n: extra.sessions, label: "sessions and events to approve", tab: "events" },
        { n: extra.opps, label: "opportunity posts to approve", tab: "opportunities" },
      ].filter((q) => q.n > 0)
    : [];

  const pairs = (key: string): [string, number][] => x?.[key] ?? [];
  const studyRows: Row[] = pairs(study).map(([k, n]) => ({ key: k, label: k, value: n, onPick: open("members", { status: "active", [study === "year" ? "year" : study]: k }) }));
  const placeRows: Row[] = pairs(place).map(([k, n]) => ({ key: k, label: k, value: n, onPick: open("members", { status: "active", q: k }) }));
  const moneyRows: Row[] = (x?.[money] ?? []).map(([k, paise, n]: [string, number, number]) => ({ key: k, label: k, value: paise, note: `${n} payment${n === 1 ? "" : "s"}`, onPick: open("payments", { status: "paid", q: money === "plans" ? k : "" }) }));
  const statusOrder = ["active", "pending_approval", "pending_payment", "expired", "suspended", "rejected", "cancelled"];
  const statusRows: Row[] = statusOrder
    .filter((s) => (x?.by_status?.[s] ?? 0) > 0)
    .map((s) => ({ key: s, label: STATUS_LABEL[s] ?? s, value: x.by_status[s], onPick: open("members", { status: s }) }));
  const f = x?.funnel ?? {};
  const steps = [
    { key: "accounts", label: "Accounts on the portal", value: f.accounts ?? 0, hint: "Everyone with a login", onPick: open("people") },
    { key: "applied", label: "Applied for membership", value: f.applied ?? 0, hint: "Started or finished an application", onPick: open("members") },
    { key: "active", label: "Active members", value: f.active ?? 0, hint: "Paid or approved, and in date", onPick: open("members", { status: "active" }) },
    { key: "pledged", label: "Took the pledge", value: f.pledged ?? 0, hint: "Needed for the pledge certificate" },
    { key: "photo", label: "Added a photo", value: f.photo ?? 0, hint: "Needed for the ID card and certificates" },
    { key: "public", label: "Public profile on", value: f.public ?? 0, hint: "Visible on their GRAAS page" },
  ];
  const doneChecks = checks.filter((c) => c.ok).length;
  const msg = x?.messages_7d ?? {};
  const docs = x?.docs ?? {};

  return (
    <div className="grid gap-5">
      {/* Filters: one row above everything they scope */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pills
          label="Period"
          value={String(days)}
          onChange={(v) => {
            setDays(Number(v));
            try {
              localStorage.setItem("graas-dash-days", v);
            } catch {}
          }}
          items={PERIODS.map((p) => [String(p.days), p.label])}
        />
        <span className="flex items-center gap-3 text-sm text-ink2">
          {x?.as_of && <span>Updated {new Date(x.as_of).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>}
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 font-semibold text-ink hover:border-ink"
            onClick={() => {
              setBusy(true);
              loadNow();
            }}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className={busy ? "animate-spin" : ""}>
              <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Refresh
          </button>
        </span>
      </div>
      {err && <p className="rounded-xl bg-[#fdecea] px-4 py-2.5 text-sm font-semibold text-[#8f1a11]">{err}</p>}

      {/* Headline cards */}
      <div className={`grid grid-cols-2 gap-3 transition-opacity sm:gap-4 xl:grid-cols-4 ${busy ? "opacity-60" : ""}`}>
        <Kpi i={0} label="Active members" value={activeNow} spark={series.map((s) => s.active)} foot={`${num(t.members ?? 0)} joined ${period.since}`} onOpen={open("members", { status: "active" })} />
        <Kpi i={1} label="Accounts created" value={t.signups ?? 0} spark={series.map((s) => s.signups)} foot={prev ? <Delta now={t.signups ?? 0} before={prev.signups} label={period.before} /> : period.since} onOpen={open("people")} />
        <Kpi i={2} label="New members" value={t.members ?? 0} spark={series.map((s) => s.members)} foot={prev ? <Delta now={t.members ?? 0} before={prev.members} label={period.before} /> : period.since} onOpen={open("members", { status: "active" })} />
        <Kpi i={3} label="Money collected" value={t.collected_paise ?? 0} format={rupees} spark={series.map((s) => s.collected_paise)} sparkColor={SERIES.green} foot={prev ? <Delta now={t.collected_paise ?? 0} before={prev.collected_paise} label={period.before} /> : `${num(t.payments ?? 0)} payments`} onOpen={open("payments", { status: "paid" })} />
        <Kpi i={4} label="Applications to verify" value={d?.pending_approval ?? 0} tone="warn" foot={d?.pending_approval ? "Waiting for staff" : "Nothing waiting"} onOpen={open("members", { status: "pending_approval" })} />
        <Kpi i={5} label="Awaiting payment" value={d?.pending_payment ?? 0} foot="Applied, not paid yet" onOpen={open("members", { status: "pending_payment" })} />
        <Kpi i={6} label="Ending in 30 days" value={d?.expiring_30 ?? 0} tone="warn" foot={d?.expired ? `${d.expired} already ended` : "Renewal reminders go by email"} onOpen={open("members", { status: "expiring" })} />
        <Kpi i={7} label="Chapters" value={d?.chapters_active ?? 0} tone={d?.chapters_waiting ? "warn" : undefined} foot={d?.chapters_waiting ? `${d.chapters_waiting} waiting for approval` : "Approved and running"} onOpen={open("chapters")} />
      </div>

      {/* Trend + attention */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          busy={busy}
          title={`${m.label} ${m.kind === "line" ? "over time" : period.since}`}
          sub={m.note}
          action={
            <span className="text-right">
              <span className="block text-2xl font-semibold leading-none">
                <CountUp value={metricTotal} format={m.money ? rupees : num} />
              </span>
              <span className="text-xs text-ink2">{m.kind === "line" ? "now" : monthly ? "per month below" : "per day below"}</span>
            </span>
          }
        >
          <div className="mb-3">
            <Pills label="What to show" value={metric} onChange={setMetric} items={METRICS.map((q) => [q.key, q.label])} />
          </div>
          <TrendChart key={metric + days} data={points(m.field)} kind={m.kind} whole={!m.money} color={m.money ? SERIES.green : SERIES.blue} format={m.money ? rupees : num} axisFormat={m.money ? rupeesShort : num} name={m.label} />
        </Card>
        <Card title="Needs attention" sub={todo.length ? `${todo.reduce((s, q) => s + q.n, 0)} things waiting for staff` : "All clear"}>
          {todo.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-go-soft text-go-deep">
                <svg width="22" height="22" viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M2.5 7.5 5.8 10.5 11.5 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <p className="font-semibold">Nothing is waiting.</p>
              <p className="text-sm text-ink2">New applications, certificates and requests show up here.</p>
            </div>
          ) : (
            <ul className="grid gap-2">
              {todo.map((q, i) => {
                const go2 = open(q.tab, q.params);
                return (
                  <motion.li key={q.label} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
                    <button type="button" disabled={!go2} onClick={go2} className="group flex w-full items-center gap-3 rounded-xl border border-line px-3.5 py-3 text-left hover:border-ink disabled:cursor-default disabled:hover:border-line">
                      <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-[#fff4e5] px-2 text-sm font-semibold text-[#8a4b00]">{q.n}</span>
                      <span className="flex-1 text-[0.92rem] font-medium">{q.label}</span>
                      {go2 && <Arrow className="text-ink2 transition-transform group-hover:translate-x-0.5" />}
                    </button>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Who our members are */}
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="Members by type" sub={`${num(activeNow)} active now. Click a type to see them.`} busy={busy}>
          <SegmentedBar name="Active members by type" parts={TYPES.map((ty) => ({ key: ty.key, label: ty.label, value: typeCount(ty), color: ty.color, onPick: open("members", { status: "active", aud: ty.key }) }))} />
          {inside.length > 0 && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="text-sm font-semibold">Inside each category</p>
              <ul className="mt-2 grid gap-2.5 text-[0.92rem]">
                {inside.map((c) => (
                  <li key={c.code} className="grid gap-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-medium">{c.label}</span>
                      <span className="text-xs text-ink2">{cat.last?.[c.code] ? <>latest <span className="readout">{numberText(c.code, cat.last[c.code])}</span></> : "no number given yet"}</span>
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      {c.parts.map((p) => (
                        <button key={p.l} type="button" disabled={!p.go} onClick={p.go} className={`rounded-full border border-line px-2.5 py-0.5 text-sm ${p.go ? "hover:border-ink" : "cursor-default"}`}>
                          {p.l} <b className="font-semibold tabular-nums">{num(p.n)}</b>
                        </button>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
        <Card title="Membership status" sub="Every membership, by where it stands" busy={busy} action={<SeeAll onClick={open("members")} />}>
          <BarList rows={statusRows} empty="No memberships yet." />
        </Card>
        <Card title="Member journey" sub="From login to a complete member profile" busy={busy}>
          <Funnel steps={steps} />
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="Students" sub="Active student members" busy={busy} action={<Pills label="Group students by" value={study} onChange={setStudy} items={[["course", "Course"], ["branch", "Branch"], ["year", "Year"], ["gender", "Gender"]]} />}>
          <BarList rows={studyRows} empty="No student details yet." />
        </Card>
        <Card title="Where members are" sub="Active members" busy={busy} action={<Pills label="Group places by" value={place} onChange={setPlace} items={[["state", "State"], ["city", "City"], ["country", "Country"]]} />}>
          <BarList rows={placeRows} color={SERIES.violet} empty="No places yet." />
        </Card>
        <Card title="Money by" sub={`Collected ${period.since}`} busy={busy} action={<Pills label="Group money by" value={money} onChange={setMoney} items={[["plans", "Plan"], ["terms", "Length"]]} />}>
          <BarList rows={moneyRows} color={SERIES.green} format={rupees} empty={`No payments ${period.since}.`} />
        </Card>
      </div>

      {/* People and events */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Latest sign-ups" action={<SeeAll onClick={open("people")} />}>
          <div className="grid gap-0.5">
            {(x?.recent_signups ?? []).map((p: any) => (
              <Person key={p.id} name={p.name || "No name yet"} sub={[p.plan ? `${p.plan}${p.status ? `, ${(STATUS_LABEL[p.status] ?? p.status).toLowerCase()}` : ""}` : "No membership", p.city].filter(Boolean).join(" · ")} right={<span className="text-xs text-ink2">{ago(p.created_at)}</span>} onClick={can("people") ? () => go("people", { open: p.id }) : open("members", { q: p.name ?? "" })} />
            ))}
            {!(x?.recent_signups ?? []).length && <p className="text-sm text-ink2">No sign-ups yet.</p>}
          </div>
        </Card>
        {x?.money_details ? (
          <Card title="Latest payments" action={<SeeAll onClick={open("payments", { status: "paid" })} />}>
            <div className="grid gap-0.5">
              {(x.recent_payments ?? []).map((o: any) => (
                <Person key={o.id} name={o.name || "Payment"} sub={`${o.event ? "Event ticket" : o.chapter ? "Chapter seats" : `${o.plan ?? ""}${o.term ? `, ${o.term}` : ""}`} · ${ago(o.paid_at)}`} right={<b className="font-semibold tabular-nums">{rupees(o.paise)}</b>} onClick={open("payments", { status: "all", q: o.receipt_no ?? o.name ?? "" })} />
              ))}
              {!(x.recent_payments ?? []).length && <p className="text-sm text-ink2">No payments yet.</p>}
            </div>
          </Card>
        ) : null}
        <Card title="Ending in the next 30 days" action={<SeeAll onClick={open("members", { status: "expiring" })} />}>
          <div className="grid gap-0.5">
            {(x?.expiring ?? []).map((e: any) => {
              const left = Math.max(0, Math.round((day(e.ends_on).getTime() - day(x.today).getTime()) / 86400000));
              return <Person key={e.user_id + e.ends_on} name={e.name || e.member_no} sub={`${e.plan}${e.member_no ? ` · ${e.member_no}` : ""}`} right={<span className={`text-xs font-semibold ${left <= 7 ? "text-[#a3261f]" : "text-ink2"}`}>{left === 0 ? "today" : `${left} d left`}</span>} onClick={can("people") ? () => go("people", { open: e.user_id }) : undefined} />;
            })}
            {!(x?.expiring ?? []).length && <p className="text-sm text-ink2">No membership ends in the next 30 days.</p>}
          </div>
        </Card>
        <Card title="Coming up" sub="Events and sessions" action={<SeeAll onClick={open("events")} />}>
          <div className="grid gap-3">
            {(x?.upcoming ?? []).map((e: any) => (
              <button key={e.id} type="button" disabled={!can("events")} onClick={open("events")} className="block w-full rounded-xl border border-line p-3 text-left hover:border-ink disabled:hover:border-line">
                <span className="block truncate text-[0.92rem] font-semibold">{e.title}</span>
                <span className="block text-xs text-ink2">
                  {new Date(e.starts_at).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {e.mode === "online" ? "Online" : e.city || "In person"}
                  {e.status !== "approved" ? " · waiting for approval" : ""}
                </span>
                <span className="mt-2 flex items-center gap-2 text-xs">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#cce3fd]">
                    <span className="block h-full rounded-full bg-[#1f5fbf]" style={{ width: `${e.capacity ? Math.min(100, pct(e.registered, e.capacity)) : e.registered ? 100 : 0}%` }} />
                  </span>
                  <b className="font-semibold tabular-nums">{e.registered}</b>
                  <span className="text-ink2">{e.capacity ? `of ${e.capacity}` : "registered"}</span>
                </span>
              </button>
            ))}
            {!(x?.upcoming ?? []).length && (
              <div className="py-4 text-center">
                <p className="text-sm text-ink2">Nothing scheduled.</p>
                {can("events") && (
                  <button type="button" className="mt-2 text-sm font-semibold underline underline-offset-4" onClick={() => go("events")}>
                    Create an event
                  </button>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Set-up and health */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Ready to collect" sub="What GRAAS needs in place to take payments smoothly">
          <div className="flex flex-wrap items-start gap-5">
            <Ring done={doneChecks} total={checks.length} />
            <ul className="grid min-w-64 flex-1 gap-1">
              {checks.map((c) => {
                const fix = open(c.tab);
                return (
                  <li key={c.text}>
                    <button type="button" disabled={!fix} onClick={fix} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-mist disabled:hover:bg-transparent">
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${c.ok ? "bg-go text-white" : "border-2 border-[#f2a600]"}`}>
                        {c.ok && (
                          <svg width="10" height="10" viewBox="0 0 14 14" aria-hidden="true">
                            <path d="M2.5 7.5 5.8 10.5 11.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                      <span className={`text-[0.92rem] ${c.ok ? "text-ink2" : "font-semibold"}`}>{c.text}</span>
                      {!c.ok && <span className="ml-auto text-xs font-semibold text-ink">Fix</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </Card>
        <Card title="Messages and documents" sub="Last 7 days of email and WhatsApp; documents members uploaded">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { k: "Emails sent", v: msg.email_sent ?? 0, tab: "messages", bad: false },
              { k: "Emails failed", v: msg.email_failed ?? 0, tab: "messages", bad: true },
              { k: "WhatsApp sent", v: msg.wa_sent ?? 0, tab: "messages", bad: false },
              { k: "WhatsApp failed", v: msg.wa_failed ?? 0, tab: "messages", bad: true },
              { k: "Documents to check", v: docs.requested ?? 0, tab: "documents", bad: true, params: { status: "requested" } },
              { k: "Verified", v: docs.verified ?? 0, tab: "documents", bad: false, params: { status: "verified" } },
              { k: "Sent back", v: docs.rejected ?? 0, tab: "documents", bad: false, params: { status: "rejected" } },
              { k: "Not checked", v: docs.none ?? 0, tab: "documents", bad: false, params: { status: "none" } },
            ].map((c) => {
              const go2 = open(c.tab, c.params);
              return (
                <button key={c.k} type="button" disabled={!go2} onClick={go2} className="rounded-xl border border-line p-3 text-left hover:border-ink disabled:hover:border-line">
                  <span className={`block text-xl font-semibold ${c.bad && c.v > 0 ? "text-[#a3261f]" : ""}`}>
                    <CountUp value={c.v} />
                  </span>
                  <span className="text-xs text-ink2">{c.k}</span>
                </button>
              );
            })}
          </div>
          {(msg.waiting ?? 0) > 0 && <p className="mt-3 text-xs text-ink2">{msg.waiting} messages waiting to be sent.</p>}
        </Card>
      </div>
      <p className="text-xs text-ink2">
        Figures {period.since === "since the start" ? "since the portal opened" : period.since}, India time. Members counted when their membership is active and in date. Money is what was paid, after refunds.{role === "super_admin" ? "" : " Some cards open only for the roles that handle them."}
      </p>
    </div>
  );
}
