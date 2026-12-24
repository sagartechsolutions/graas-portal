"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import PasswordInput from "@/components/ui/PasswordInput";
import type { Session } from "@supabase/supabase-js";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Logo from "@/components/site/Logo";
import Icon from "@/components/ui/Icon";
import { browserClient, portal, signOutAndReset } from "@/lib/browser";
import { STATUS_LABEL, effectiveStatus, inr, shortDate } from "@/lib/money";
import { normPhone, phoneText } from "@/lib/format";
import CountryState, { PHONE_HINT } from "./Region";
import type { Plan } from "@/lib/site";
import { EMPTY_OPTIONS, GuardianFields, ORG_LABEL, PersonFields, ROLE_HINT, ROLE_LABEL, initials, isIndividual, isMinor, isSchoolCourse, isSchoolStudent, removePhoto, sendPhoto, uploadPhoto, usePhoto, type ProfileOptions } from "./Details";
import { planFee } from "./JoinApp";
import CareerProfile from "./CareerProfile";
import { Certificate, IdCards, PledgeCertificate } from "./MemberDocs";
import { PledgeBox, TakePledge, usePledge } from "./Pledge";
import Resume from "./Resume";
import Documents from "./Documents";
import HostSession from "./HostSession";
import ProfileHome from "./ProfileHome";
import { AskedNote, AsksBanner, ChangesProvider, ChangeState, FixedDetails, useFixed } from "./Fixed";
import { SchoolDetails, SchoolHome } from "./School";
import { LabCertificate } from "./SchoolDocs";
import { useLab } from "@/components/lab/useLab";
import Awards, { useAwards } from "@/components/engage/Awards";
import { ProLabCertificate, SkillCertificate } from "@/components/engage/EngageDocs";
import InviteRewards from "@/components/engage/InviteRewards";
import Promos from "@/components/engage/Promos";
import Quizzes from "@/components/engage/Quizzes";
import { useSkill } from "@/components/engage/SkillSeries";
import { useProLab } from "@/components/prolab/useProLab";
import type { ProLab as ProLabState, ProLevel } from "@/lib/prolab";
import type { Skill } from "@/lib/skills";
import type { Lab } from "@/lib/lab";
import MemberOpps from "@/components/opps/MemberOpps";
import OrgOpps from "@/components/opps/OrgOpps";
import MemberEvents from "@/components/events/MemberEvents";
import { ChangeEmailBox, VerifyCard } from "./Verify";
import { LockedPage, UnlockCard, UnpaidBar } from "./Unlock";
import DeviceSetting from "./DeviceSetting";
import Loader from "@/components/site/Loader";
import { signInHere } from "@/lib/login";
import PrintSave from "@/components/ui/PrintSave";

/* The games load only for a school student who opens the lab. */
const ProLab = dynamic(() => import("@/components/prolab/ProLab"), { loading: () => <Loader size="card" label="Robo Lab" /> });
const SkillSeries = dynamic(() => import("@/components/engage/SkillSeries"), { loading: () => <Loader size="card" label="Skill series" /> });
const RoboLab = dynamic(() => import("@/components/lab/RoboLab"), { loading: () => <Loader size="card" label="Robo Lab" /> });

type Channels = { email: boolean; whatsapp: boolean; email_required: boolean; phone_required: boolean };
type Account = { profile: any; membership: any | null; orders: any[]; tickets: any[]; referrals: number; pay_online: boolean; is_staff: boolean; today: string; channels?: Channels; options?: ProfileOptions; my_chapter?: any; chapter_member?: any };
const sb = () => browserClient();
const lbl = "grid content-start gap-1.5 text-[0.95rem] font-medium";

function loadRazorpay(): Promise<boolean> {
  return new Promise((res) => {
    if ((window as any).Razorpay) return res(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => res(true);
    s.onerror = () => res(false);
    document.body.appendChild(s);
  });
}

/** What a member still has to add before the certificate is issued. The certificate needs a complete profile and a photo. */
export function missingForCertificate(a: { profile: any; membership: any; today?: string }) {
  const p = a.profile ?? {}, m = a.membership;
  const aud: string = m?.plan?.audience ?? p.kind ?? "";
  const school = isSchoolStudent(m, p);
  const has = (v: unknown) => typeof v === "string" && v.trim() !== "";
  const out: string[] = [];
  if (!p.photo_updated_at) out.push(isIndividual(aud) ? "Your photo" : "Your logo");
  if (!has(p.full_name)) out.push("Full name");
  if (!has(p.phone) && !school) out.push("Mobile number"); // a school student may have none; the parent's is kept
  if (!has(p.city)) out.push("City");
  if (!has(p.organisation)) out.push(school ? "School" : aud === "student" ? "School or college" : "Organisation");
  if (isIndividual(aud)) {
    if (!has(p.gender)) out.push("Gender");
    if (!p.dob) out.push("Date of birth");
  }
  if (aud === "student") {
    if (!has(p.course) && !school) out.push("Course");
    else if (p.course === "Other" && !has(p.course_other)) out.push("Name of your course");
    if (!has(p.study_year)) out.push(school || isSchoolCourse(p.course) ? "Class" : "Year of study");
    if (p.branch === "Other" && !has(p.branch_other)) out.push("Name of your branch");
  }
  if (aud === "professional" && !has(p.designation)) out.push("Designation");
  if (isIndividual(aud) && isMinor(p.dob, a.today) && (!has(p.guardian_name) || !has(p.guardian_phone))) out.push("Parent or guardian details");
  return out;
}

function Notice({ tone = "info", children }: { tone?: "info" | "good" | "warn" | "bad"; children: React.ReactNode }) {
  const cls = { info: "bg-mist text-ink", good: "bg-go-soft text-go-deep", warn: "bg-[#fff4e5] text-[#8a4b00]", bad: "bg-[#fff1ef] text-[#8f1a11]" }[tone];
  return <p className={`rounded-xl px-4 py-3 text-[0.95rem] font-medium ${cls}`}>{children}</p>;
}

function Steps({ m, state }: { m: any; state: string }) {
  const free = Number(m.plan.price_inr) === 0;
  const steps = free ? ["Added by the chapter", "Approved by GRAAS", "Active"] : ["Applied", ...(m.plan.requires_approval ? ["Verified"] : []), "Fee paid", "Active"];
  const done = state === "active" || state === "expired" || state === "suspended" ? steps.length : state === "pending_payment" ? steps.length - 2 : 1;
  return (
    <ol className="flex flex-wrap gap-x-2 gap-y-3">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${i < done ? "bg-ink text-white" : "border border-line bg-white text-ink2"}`}>
            {i < done ? (
              <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M2.5 7.5 5.8 10.5 11.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              i + 1
            )}
          </span>
          <span className={`text-[0.95rem] font-medium ${i < done ? "" : "text-ink2"}`}>{s}</span>
          {i < steps.length - 1 && <span aria-hidden="true" className="mx-1 h-px w-6 bg-line sm:w-10" />}
        </li>
      ))}
    </ol>
  );
}

/** Opens Razorpay for an order the portal created, then confirms the payment. */
async function openCheckout(o: any, done: (msg?: string) => void, setBusy: (b: boolean) => void, setMsg: (m: string) => void) {
  if (!(await loadRazorpay())) {
    setMsg("The payment window could not load. Check your internet and try again.");
    return setBusy(false);
  }
  const rz = new (window as any).Razorpay({
    key: o.key_id,
    order_id: o.rzp_order_id,
    amount: o.amount,
    currency: "INR",
    name: "GRAAS",
    description: String(o.description ?? "GRAAS membership"),
    prefill: o.prefill,
    theme: { color: "#000e21" },
    modal: { ondismiss: () => setBusy(false) },
    handler: async (r: any) => {
      setMsg("Confirming your payment…");
      const v = await portal("verify_payment", { rzp_order_id: r.razorpay_order_id, rzp_payment_id: r.razorpay_payment_id, signature: r.razorpay_signature });
      setBusy(false);
      done(v.ok ? "Payment received. Thank you." : v.error);
    },
  });
  rz.on("payment.failed", () => setMsg("The payment did not go through. Nothing was charged, or it will be reversed by your bank. You can try again."));
  rz.open();
}

/* Fee, coupon and the Razorpay checkout. Used for a first payment and for renewal. */
function PayPanel({ a, renewal, onChange }: { a: Account; renewal: boolean; onChange: (msg?: string) => void }) {
  const m = a.membership;
  const terms: { years: number; label: string; discount_percent: number; quote: any }[] = (m.terms ?? []).filter((t: any) => t.quote?.ok);
  const [years, setYears] = useState<number>(1);
  const [quote, setQuote] = useState<any>(m.quote);
  const [coupon, setCoupon] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function requote(y: number, code: string) {
    if (!code) {
      const t = terms.find((x) => x.years === y);
      if (t) return setQuote(t.quote);
    }
    const { data } = await sb().rpc("quote_plan", { p_plan_code: m.plan.code, p_coupon: code || null, p_years: y });
    if (data) setQuote(data);
  }
  async function chooseTerm(y: number) {
    setYears(y);
    await requote(y, quote?.coupon ?? "");
  }
  async function applyCoupon() {
    await requote(years, coupon.trim());
  }
  async function pay() {
    setBusy(true);
    setMsg("");
    const o = await portal("create_order", { coupon: quote?.coupon ?? "", years });
    if (!o.ok) {
      setMsg(o.error ?? "Could not start the payment.");
      if (o.need) document.getElementById("confirm-contact")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return setBusy(false);
    }
    if (o.free) return onChange("Your membership is active.");
    await openCheckout(o, (t) => onChange(t === "Payment received. Thank you." ? "Payment received. Your membership is active." : t), setBusy, setMsg);
  }

  if (quote?.fee_pending) return <Notice tone="warn">The fee for this membership has not been announced yet. Your application is saved; we will message you when payment opens, and you can pay here.</Notice>;
  if (!quote?.ok) return <Notice tone="bad">{quote?.error ?? "The fee could not be worked out."}</Notice>;
  const row = "flex items-baseline justify-between gap-4 py-2";
  const showTerms = terms.length > 1 && quote.annual_paise > 0;
  return (
    <div className="grid gap-4">
      {showTerms && (
        <fieldset>
          <legend className="text-[0.95rem] font-semibold">{renewal ? "Renew for" : "Choose how long"}</legend>
          <p className="mt-0.5 text-sm text-ink2">Pay once for a longer membership and save.</p>
          <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {terms.map((t) => {
              const on = years === t.years;
              const perYear = Math.round(t.quote.total_paise / t.years);
              return (
                <label
                  key={t.years}
                  className={`relative cursor-pointer rounded-2xl border-2 p-3.5 transition-colors sm:p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-go-deep ${on ? "border-ink bg-white" : "border-line bg-white hover:border-slate5"}`}
                >
                  <input type="radio" name="term" className="sr-only" checked={on} onChange={() => chooseTerm(t.years)} />
                  <span className="block font-semibold">{t.label}</span>
                  <span className="readout mt-1 block text-lg font-semibold sm:text-xl">{inr(t.quote.total_paise)}</span>
                  <span className="block text-sm text-ink2">{t.years > 1 ? `${inr(perYear)} a year` : "per year"}</span>
                  {Number(t.discount_percent) > 0 && (
                    <span className="mt-2 inline-flex rounded-full bg-go-soft px-2.5 py-0.5 text-xs font-semibold text-go-deep">Save {Number(t.discount_percent)}%</span>
                  )}
                </label>
              );
            })}
          </div>
          {years === 10 && <p className="mt-2 text-sm text-ink2">Lifetime membership runs for 10 years from the day it starts.</p>}
        </fieldset>
      )}
      <dl className="rounded-2xl bg-mist px-5 py-3">
        <div className={row}>
          <dt>
            {quote.plan_name} membership, {quote.term_label ?? "1 year"}
            {renewal ? ", renewal" : ""}
            {quote.term_years > 1 && (
              <span className="block text-sm text-ink2">
                {quote.term_years} × {inr(quote.annual_paise)}
              </span>
            )}
          </dt>
          <dd className="readout whitespace-nowrap">{inr(quote.base_paise)}</dd>
        </div>
        {quote.term_discount_paise > 0 && (
          <div className={row}>
            <dt>Discount for {quote.term_label} ({Number(quote.term_discount_percent)}%)</dt>
            <dd className="readout whitespace-nowrap">− {inr(quote.term_discount_paise)}</dd>
          </div>
        )}
        {quote.discount_paise > 0 && (
          <div className={row}>
            <dt>Discount ({quote.coupon})</dt>
            <dd className="readout whitespace-nowrap">− {inr(quote.discount_paise)}</dd>
          </div>
        )}
        {quote.gst_paise > 0 && (
          <div className={row}>
            <dt>GST at {Number(quote.gst_percent)}%</dt>
            <dd className="readout whitespace-nowrap">{inr(quote.gst_paise)}</dd>
          </div>
        )}
        <div className={`${row} border-t border-line text-lg font-semibold`}>
          <dt>To pay</dt>
          <dd className="readout whitespace-nowrap">{inr(quote.total_paise)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-end gap-3">
        <label className={`${lbl} w-44`}>
          Coupon code
          <input className="field readout uppercase" value={coupon} maxLength={20} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
        </label>
        <button type="button" className="btn btn-ghost" onClick={applyCoupon} disabled={!coupon.trim()}>
          Apply code
        </button>
        {quote.coupon_note && <p className="w-full text-sm font-medium text-[#8f1a11]">{quote.coupon_note}</p>}
      </div>
      {quote.total_paise > 0 && !a.pay_online ? (
        <Notice tone="warn">Online payment opens shortly. Your application is saved, and you will be able to pay here.</Notice>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className="btn btn-primary" onClick={pay} disabled={busy}>
            {busy ? "Opening payment…" : quote.total_paise === 0 ? "Activate membership" : `Pay ${inr(quote.total_paise)}`}
          </button>
          {quote.total_paise > 0 && <p className="text-sm text-ink2">Secure payment by Razorpay: UPI, cards, net banking.</p>}
        </div>
      )}
      {msg && <Notice tone="warn">{msg}</Notice>}
    </div>
  );
}

export function Receipt({ o, org }: { o: any; org: any }) {
  const row = "flex justify-between gap-6 py-1.5";
  return (
    <div data-pdf={`GRAAS receipt ${o.receipt_no ?? ""}`} className="print-area mx-auto w-full max-w-2xl rounded-[18px] border border-line bg-white p-6 shadow-[var(--shadow-card)] sm:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
        <div>
          <Logo full />
          {org?.address && <p className="mt-3 max-w-xs text-sm text-ink2">{org.address}</p>}
          {(org?.email || org?.phone) && <p className="text-sm text-ink2">{[org.email, org.phone].filter(Boolean).join(", ")}</p>}
          {org?.gstin && <p className="text-sm text-ink2">GSTIN {org.gstin}</p>}
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold tracking-tight">Receipt</p>
          <p className="readout mt-1 text-sm">{o.receipt_no}</p>
          <p className="text-sm text-ink2">{shortDate(o.paid_at)}</p>
        </div>
      </div>
      <div className="grid gap-1 border-b border-line py-5 text-[0.95rem]">
        <p className="text-sm text-ink2">Received from</p>
        <p className="font-semibold">{o.payer_name}</p>
        <p className="text-ink2">{[o.payer_email, o.payer_phone].filter(Boolean).join(", ")}</p>
      </div>
      <dl className="py-5 text-[0.95rem]">
        <div className={row}>
          <dt>
            {o.purpose === "change" ? `Change of membership type to ${o.plan_name}, ${o.term_label ?? ""}` : `${o.plan_name} membership, ${o.term_label ?? "1 year"} (${o.kind === "renewal" ? "renewal" : "new"})`}
          </dt>
          <dd className="readout">{inr(o.base_paise)}</dd>
        </div>
        {o.term_discount_paise > 0 && (
          <div className={row}>
            <dt>Discount for {o.term_label ?? "1 year"}</dt>
            <dd className="readout">− {inr(o.term_discount_paise)}</dd>
          </div>
        )}
        {o.discount_paise > 0 && (
          <div className={row}>
            <dt>Discount{o.coupon_code ? ` (${o.coupon_code})` : ""}</dt>
            <dd className="readout">− {inr(o.discount_paise)}</dd>
          </div>
        )}
        {o.gst_paise > 0 && (
          <div className={row}>
            <dt>GST at {Number(o.gst_percent)}%</dt>
            <dd className="readout">{inr(o.gst_paise)}</dd>
          </div>
        )}
        <div className={`${row} mt-2 border-t border-line pt-3 text-lg font-semibold`}>
          <dt>Total received</dt>
          <dd className="readout">{inr(o.total_paise)}</dd>
        </div>
        {o.refunded_paise > 0 && (
          <div className={row}>
            <dt>Refunded</dt>
            <dd className="readout">− {inr(o.refunded_paise)}</dd>
          </div>
        )}
      </dl>
      <p className="text-sm text-ink2">
        Paid online through Razorpay{o.method ? ` (${o.method})` : ""}. Payment reference <span className="readout">{o.rzp_payment_id ?? "none"}</span>. This is a computer-generated receipt and needs no signature.
      </p>
    </div>
  );
}

/** Download an A4 PDF or print: certificates landscape, the pledge portrait, the ID card at bank-card size. */
function PrintButton() {
  return <PrintSave />;
}

/** The fields a member type needs: organisation, role (not for students), gender and student details. */
function TypeFields({ audience, a }: { audience: string; a: Account }) {
  // Details carry over only within the same kind of member; a student moving to a job starts with a blank company.
  const same = audience === (a.membership?.plan?.audience ?? a.profile.kind);
  const p = same ? a.profile : { gender: a.profile.gender };
  const options = a.options ?? EMPTY_OPTIONS;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={lbl}>
        {ORG_LABEL[audience] ?? "Organisation"}
        <input name="organisation" className="field" defaultValue={p.organisation ?? ""} maxLength={120} required />
      </label>
      {ROLE_LABEL[audience] && (
        <label className={lbl}>
          {ROLE_LABEL[audience]}
          <input name="designation" className="field" defaultValue={p.designation ?? ""} maxLength={120} placeholder={ROLE_HINT[audience]} />
        </label>
      )}
      <PersonFields key={audience} audience={audience} options={options} initial={p} lbl={lbl} />
    </div>
  );
}

const formDetails = (form: HTMLFormElement) => {
  const f = new FormData(form);
  const v = (k: string) => String(f.get(k) ?? "").trim();
  return { organisation: v("organisation"), designation: v("designation"), gender: v("gender"), course: v("course"), course_other: v("course_other"), branch: v("branch"), branch_other: v("branch_other"), study_year: v("study_year") };
};

/** Before payment: the member changes type at once, giving the details the new type needs. */
function SwitchType({ a, plans, reload }: { a: Account; plans: Plan[]; reload: (msg?: string) => void }) {
  const m = a.membership;
  const [to, setTo] = useState<string>(m.plan.code);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const target = plans.find((p) => p.code === to);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    setErr("");
    const { data } = await sb().rpc("member_switch_type", { p_plan_code: to, p_details: formDetails(e.currentTarget) });
    setBusy(false);
    if (!data?.ok) return setErr(data?.error ?? "That did not work. Please try again.");
    reload(`Your membership is now ${target.name}. Your member ID will show these details.`);
  }
  return (
    <div className="grid gap-4">
      <label className={`${lbl} max-w-xs`}>
        Change membership type
        <select className="field" value={to} onChange={(e) => setTo(e.target.value)}>
          {plans.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
              {p.code === m.plan.code ? " (current)" : ""}
            </option>
          ))}
        </select>
      </label>
      {target && to !== m.plan.code && (
        <form onSubmit={save} className="grid gap-4 rounded-2xl border border-line p-4 sm:p-5" noValidate>
          <p className="text-[0.95rem] text-ink2">
            Check the details for a {target.name.toLowerCase()} membership. {target.requires_approval ? "GRAAS verifies this type before payment." : ""}
          </p>
          <TypeFields audience={target.audience} a={a} />
          {err && <Notice tone="bad">{err}</Notice>}
          <div className="flex flex-wrap gap-3">
            <button className="btn btn-primary !min-h-11" disabled={busy}>
              {busy ? "Saving…" : `Change to ${target.name}`}
            </button>
            <button type="button" className="btn btn-ghost !min-h-11" onClick={() => setTo(m.plan.code)}>
              Keep {m.plan.name}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** After payment: the member asks GRAAS to change type; staff approve it, with a fee difference if one applies. */
function ChangeType({ a, plans, reload }: { a: Account; plans: Plan[]; reload: (msg?: string) => void }) {
  const m = a.membership;
  const r = m.change;
  const options: { code: string; name: string; audience: string; estimate_paise: number | null }[] = m.change_options ?? [];
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState<string>("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const target = plans.find((p) => p.code === to);
  const est = options.find((o) => o.code === to)?.estimate_paise;
  const recent = r && (r.status === "done" || r.status === "declined") && (new Date(a.today).getTime() - new Date(r.decided_at ?? r.completed_at ?? r.created_at).getTime()) / 86400000 < 30;

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!target) return setErr("Choose the membership you want.");
    setBusy(true);
    setErr("");
    const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
    const { data } = await sb().rpc("member_request_change", { p_plan_code: to, p_details: formDetails(e.currentTarget), p_reason: reason });
    setBusy(false);
    if (!data?.ok) return setErr(data?.error ?? "Could not send the request.");
    setOpen(false);
    reload("Your request is sent. GRAAS will reply by email.");
  }
  async function cancel() {
    const { data } = await sb().rpc("member_cancel_change");
    if (data?.ok) reload("Your change request is cancelled.");
    else setErr(data?.error ?? "Could not cancel.");
  }
  async function pay() {
    setBusy(true);
    setMsg("");
    const o = await portal("create_order", { purpose: "change" });
    if (!o.ok) {
      setMsg(o.error ?? "Could not start the payment.");
      return setBusy(false);
    }
    await openCheckout(o, (t) => reload(t === "Payment received. Thank you." ? "Payment received. Your membership type is changed." : t), setBusy, setMsg);
  }

  if (r && r.status === "pending")
    return (
      <div className="grid gap-3 border-t border-line pt-6">
        <h3 className="h-card">Change of membership type</h3>
        <Notice>
          You asked to change from {r.from_name} to {r.to_name} on {shortDate(r.created_at)}. GRAAS is checking it and will reply by email. Your current membership stays active meanwhile.
        </Notice>
        <p>
          <button type="button" className="link text-sm" onClick={cancel}>
            Cancel this request
          </button>
        </p>
        {err && <Notice tone="bad">{err}</Notice>}
      </div>
    );
  if (r && r.status === "awaiting_payment") {
    const total = Number(r.charge_paise) + Number(r.gst_paise ?? 0);
    return (
      <div className="grid gap-4 border-t border-line pt-6">
        <h3 className="h-card">Complete your change to {r.to_name}</h3>
        <p className="text-ink2">
          GRAAS approved your request. Pay the fee difference to complete it. Your member number {m.member_no} and end date {m.ends_on ? shortDate(m.ends_on) : ""} stay the same.
        </p>
        {r.staff_note && <Notice>Note from GRAAS: {r.staff_note}</Notice>}
        <dl className="rounded-2xl bg-mist px-5 py-3">
          <div className="flex items-baseline justify-between gap-4 py-2">
            <dt>Fee difference, {r.from_name} to {r.to_name}</dt>
            <dd className="readout whitespace-nowrap">{inr(r.charge_paise)}</dd>
          </div>
          {Number(r.gst_paise) > 0 && (
            <div className="flex items-baseline justify-between gap-4 py-2">
              <dt>GST</dt>
              <dd className="readout whitespace-nowrap">{inr(r.gst_paise)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-4 border-t border-line py-2 text-lg font-semibold">
            <dt>To pay</dt>
            <dd className="readout whitespace-nowrap">{inr(total)}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-4">
          {a.pay_online ? (
            <button type="button" className="btn btn-primary" onClick={pay} disabled={busy}>
              {busy ? "Opening payment…" : `Pay ${inr(total)}`}
            </button>
          ) : (
            <Notice tone="warn">Online payment opens shortly. You will be able to pay here.</Notice>
          )}
          <button type="button" className="link text-sm" onClick={cancel}>
            Cancel the change
          </button>
        </div>
        {msg && <Notice tone="warn">{msg}</Notice>}
        {err && <Notice tone="bad">{err}</Notice>}
      </div>
    );
  }
  return (
    <div className="grid gap-4 border-t border-line pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="h-card">Change of membership type</h3>
          <p className="text-ink2">Moved from college to a job, or need a different membership? Ask GRAAS to change it. Your member number stays the same.</p>
        </div>
        {!open && (
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
            Ask for a change
          </button>
        )}
      </div>
      {recent && r.status === "done" && <Notice tone="good">Your membership was changed to {r.to_name} on {shortDate(r.completed_at)}.</Notice>}
      {recent && r.status === "declined" && (
        <Notice tone="warn">
          Your request to change to {r.to_name} was not approved.{r.staff_note ? ` Reason given: ${r.staff_note}` : ""}
        </Notice>
      )}
      {open && (
        <form onSubmit={send} className="grid gap-4 rounded-2xl border border-line p-4 sm:p-5" noValidate>
          <label className={`${lbl} max-w-sm`}>
            Change to
            <select className="field" value={to} onChange={(e) => setTo(e.target.value)} required>
              <option value="" disabled>
                Choose a membership
              </option>
              {options.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          {target && (
            <>
              <p className="rounded-xl bg-mist px-4 py-3 text-[0.95rem]">
                {est === null || est === undefined
                  ? "GRAAS will tell you if a fee difference applies."
                  : est === 0
                    ? "No extra fee is expected for this change."
                    : `Expected fee difference: about ${inr(est)} for the time left on your membership. GRAAS confirms the amount when approving.`}
              </p>
              <TypeFields audience={target.audience} a={a} />
              <label className={lbl}>
                <span>
                  Why are you changing? <span className="font-normal text-ink2">(optional)</span>
                </span>
                <textarea name="reason" className="field min-h-20" maxLength={500} placeholder="For example: I finished my degree and now work at an automation company." />
              </label>
            </>
          )}
          {err && <Notice tone="bad">{err}</Notice>}
          <div className="flex flex-wrap gap-3">
            <button className="btn btn-primary !min-h-11" disabled={busy || !target}>
              {busy ? "Sending…" : "Send request"}
            </button>
            <button type="button" className="btn btn-ghost !min-h-11" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function Overview({ a, plans, state, reload }: { a: Account; plans: Plan[]; state: string; reload: (msg?: string) => void }) {
  const m = a.membership;
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState("");
  const renewable = m && m.status === "active" && m.ends_on && (new Date(m.ends_on).getTime() - new Date(a.today).getTime()) / 86400000 <= 60;

  async function act(fn: string, args: Record<string, unknown> = {}) {
    setErr("");
    const { data } = await sb().rpc(fn, args);
    if (data?.ok) reload();
    else setErr(data?.error ?? "That did not work. Please try again.");
  }

  const chapterCards = (
    <>
      {a.my_chapter && (
        <div className="relative overflow-hidden rounded-[24px] bg-ink p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-white/60">You coordinate</p>
              <p className="text-xl font-semibold">{a.my_chapter.label}</p>
              <p className="mt-1 text-sm text-white/70">
                {a.my_chapter.code ? `Chapter number ${a.my_chapter.code}. ` : ""}
                {{ draft: "Not sent to GRAAS yet.", submitted: "With GRAAS for review.", approved: "Approved.", rejected: "GRAAS has asked for a change.", suspended: "Suspended." }[a.my_chapter.status as string] ?? ""}
              </p>
            </div>
            <Link href="/chapter" className="btn btn-light">
              Open the chapter console
            </Link>
          </div>
        </div>
      )}
      {a.chapter_member && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
          <p>
            <span className="text-sm text-ink2">Your chapter</span>
            <span className="block font-semibold">{a.chapter_member.label}</span>
          </p>
          {a.chapter_member.code && <span className="readout rounded-md bg-mist px-2.5 py-1 text-sm">{a.chapter_member.code}</span>}
        </div>
      )}
    </>
  );

  if (!m || state === "rejected" || state === "cancelled")
    return (
      <div className="grid gap-5">
      {chapterCards}
      {!(a.my_chapter && !m) ? (
      <div className="card grid gap-4 p-6 sm:p-8">
        <h2 className="h-card !text-2xl">{m ? (state === "rejected" ? "Your application was not approved" : "Your earlier application is closed") : "You do not have a membership yet"}</h2>
        {m?.decision_reason && <Notice tone="warn">Reason given: {m.decision_reason}</Notice>}
        <p className="text-ink2">Choose a membership to apply{m ? " again" : ""}. Your account details are already saved.</p>
        <p>
          <Link href="/join" className="btn btn-primary">
            Choose a membership
          </Link>
        </p>
      </div>
      ) : (
        <div className="card grid gap-2 p-6 sm:p-8">
          <h2 className="h-card !text-2xl">Your own membership</h2>
          <p className="text-ink2">Leading a chapter does not need a membership. If you want your own member ID and certificate too, you can join as a professional.</p>
          <p>
            <Link href="/join?plan=professional-annual" className="link">
              Join as a professional
            </Link>
          </p>
        </div>
      )}
      </div>
    );

  const missing = missingForCertificate(a);
  return (
    <div className="grid gap-5">
      {chapterCards}
      {state === "active" && missing.length > 0 && (
        <div className="card flex flex-wrap items-center justify-between gap-4 border-[#f3d7a6] bg-[#fffaf0] p-5">
          <p>
            <span className="block font-semibold">Complete your profile to get your certificate</span>
            <span className="text-sm text-ink2">Still needed: {missing.join(", ")}.</span>
          </p>
          <button type="button" className="btn btn-primary !min-h-11" onClick={() => window.dispatchEvent(new CustomEvent("graas-tab", { detail: "profile" }))}>
            Complete my profile
          </button>
        </div>
      )}
      <div className="card grid gap-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-ink2">Your membership</p>
            <h2 className="h-card !text-2xl">{m.plan.name}</h2>
            <p className="text-ink2">{planFee(m.plan)}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${state === "active" ? "bg-go-soft text-go-deep" : state === "suspended" || state === "expired" ? "bg-[#fff1ef] text-[#8f1a11]" : "bg-[#fff4e5] text-[#8a4b00]"}`}>{STATUS_LABEL[state]}</span>
        </div>
        <Steps m={m} state={state} />

        {state === "pending_approval" && <Notice>GRAAS is verifying your application. This usually takes a few working days. When it is verified, you will be able to pay here.</Notice>}
        {state === "pending_payment" && Number(m.plan?.price_inr) > 0 && (
          <UnlockCard org={!isIndividual(m.plan?.audience)} fee={planFee(m.plan)} needEmail={!!a.channels?.email && !a.profile.email_verified_at} />
        )}
        {state === "pending_payment" && (
          <div id="pay-panel" className="scroll-mt-24">
            <PayPanel a={a} renewal={false} onChange={reload} />
          </div>
        )}
        {state === "suspended" && <Notice tone="bad">This membership is suspended.{m.decision_reason ? ` Reason given: ${m.decision_reason}` : ""} You can reply from the Help tab.</Notice>}
        {state === "expired" && (
          <div id="pay-panel" className="grid scroll-mt-24 gap-6">
            <Notice tone="warn">Your membership ended on {shortDate(m.ends_on)}. Renew to keep your member number {m.member_no}.</Notice>
            <PayPanel a={a} renewal onChange={reload} />
          </div>
        )}
        {state === "active" && (
          <dl className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-mist p-4">
              <dt className="text-sm text-ink2">Member number</dt>
              <dd className="readout mt-1 text-lg font-medium">{m.member_no}</dd>
            </div>
            <div className="rounded-2xl bg-mist p-4">
              <dt className="text-sm text-ink2">Member since</dt>
              <dd className="mt-1 text-lg font-medium">{shortDate(m.starts_on)}</dd>
            </div>
            <div className="rounded-2xl bg-mist p-4">
              <dt className="text-sm text-ink2">Valid until</dt>
              <dd className="mt-1 text-lg font-medium">{m.ends_on ? shortDate(m.ends_on) : "No end date"}</dd>
            </div>
          </dl>
        )}
        {state === "active" && <ChangeType a={a} plans={plans} reload={reload} />}
        {state === "active" && renewable && (
          <div className="grid gap-3 border-t border-line pt-6">
            <h3 className="h-card">Renew your membership</h3>
            <p className="text-ink2">Renewing now adds a full period after {shortDate(m.ends_on)}. You lose no days.</p>
            <PayPanel a={a} renewal onChange={reload} />
          </div>
        )}

        {(state === "pending_approval" || state === "pending_payment") && (
          <div className="grid gap-4 border-t border-line pt-5">
            <SwitchType a={a} plans={plans} reload={reload} />
            <div>
            {confirm ? (
              <span className="flex flex-wrap items-center gap-2 text-[0.95rem] font-medium">
                Withdraw this application?
                <button type="button" className="btn btn-ghost !min-h-10" onClick={() => act("member_cancel")}>
                  Yes, withdraw
                </button>
                <button type="button" className="btn btn-ghost !min-h-10" onClick={() => setConfirm(false)}>
                  Keep it
                </button>
              </span>
            ) : (
              <button type="button" className="link text-sm" onClick={() => setConfirm(true)}>
                Withdraw application
              </button>
            )}
            </div>
          </div>
        )}
        {err && <Notice tone="bad">{err}</Notice>}
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8">
        <div>
          <h3 className="h-card">Invite people and earn points</h3>
          <p className="text-ink2">{a.referrals > 0 ? `${a.referrals} ${a.referrals === 1 ? "person has" : "people have"} joined with your link.` : "Share your link. You see who joins, and your points count towards rewards."}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent("graas-tab", { detail: "invite" }))}>
          Invites and rewards
        </button>
      </div>
    </div>
  );
}

function Verified({ on, label }: { on: boolean; label?: string }) {
  return on ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-go-soft px-2.5 py-0.5 text-xs font-semibold text-go-deep">
      <svg width="11" height="11" viewBox="0 0 14 14" aria-hidden="true">
        <path d="M2.5 7.5 5.8 10.5 11.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label ?? "Confirmed"}
    </span>
  ) : (
    <span className="inline-flex rounded-full bg-[#fff4e5] px-2.5 py-0.5 text-xs font-semibold text-[#8a4b00]">Not confirmed</span>
  );
}

/* Change the sign-in email: a code goes to the new address, and the old address gets a notice. */
function ChangeEmail({ a, done }: { a: Account; done: (msg: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!a.channels?.email) return <span className="text-sm font-normal text-ink2">You sign in with this email. To change it, write to us from the Help tab.</span>;
  if (!open)
    return (
      <button type="button" className="link justify-self-start text-sm" onClick={() => setOpen(true)}>
        Change email
      </button>
    );
  return (
    <div className="mt-2">
      <ChangeEmailBox onCancel={() => setOpen(false)} onDone={() => done("Your email is changed. Sign in with the new address from now on.")} />
    </div>
  );
}

function Alerts({ a, reload }: { a: Account; reload: (msg?: string) => void }) {
  const p = a.profile;
  const [news, setNews] = useState<boolean>(p.email_news !== false);
  const [wa, setWa] = useState<boolean>(!!p.wa_updates);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const phoneOk = !!p.phone_verified_at;
  async function save(next: { news?: boolean; wa?: boolean }) {
    const n = next.news ?? news;
    const w = next.wa ?? wa;
    setNews(n);
    setWa(w);
    setMsg(null);
    const { data } = await sb().rpc("member_set_alerts", { p_wa_updates: w, p_email_news: n });
    if (data?.ok) {
      setMsg({ tone: "good", text: "Saved." });
      reload();
    } else {
      setMsg({ tone: "bad", text: data?.error ?? "Could not save." });
      setNews(p.email_news !== false);
      setWa(!!p.wa_updates);
    }
  }
  const row = "flex items-start justify-between gap-4 border-t border-line py-4 first:border-t-0 first:pt-0";
  return (
    <div className="card grid content-start p-6 sm:p-8">
      <h2 className="h-card !text-2xl">Messages from GRAAS</h2>
      <div className="mt-4 grid">
        <div className={row}>
          <div>
            <p className="font-semibold">Account and payment emails</p>
            <p className="text-sm text-ink2">Codes, receipts, approvals and renewal reminders. Always on, because your membership depends on them.</p>
          </div>
          <span className="pt-1 text-sm font-semibold text-go-deep">On</span>
        </div>
        <label className={`${row} cursor-pointer`}>
          <span>
            <span className="block font-semibold">Weekly email, news and reminders</span>
            <span className="block text-sm text-ink2">One short email a week, invitations to events, announcements, and a reminder or two until your profile is complete.</span>
          </span>
          <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#067a2e]" checked={news} onChange={(e) => save({ news: e.target.checked })} />
        </label>
        <label className={`${row} ${phoneOk ? "cursor-pointer" : ""}`}>
          <span>
            <span className="block font-semibold">Account updates on WhatsApp</span>
            <span className="block text-sm text-ink2">
              {!a.channels?.whatsapp
                ? "Coming soon. You will be able to switch this on once GRAAS WhatsApp is live."
                : phoneOk
                  ? `Approvals, receipts and reminders on ${phoneText(p.phone)}.`
                  : "Confirm your WhatsApp number first, on the Overview tab."}
            </span>
          </span>
          <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#067a2e]" checked={wa && phoneOk} disabled={!phoneOk} onChange={(e) => save({ wa: e.target.checked })} />
        </label>
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </div>
  );
}

/** Upload, replace or remove the photo used on the member ID and certificate. */
function PhotoCard({ a, reload }: { a: Account; reload: (msg?: string) => void }) {
  const p = a.profile;
  const url = usePhoto(p.id, p.photo_updated_at);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const org = a.membership && !isIndividual(a.membership.plan?.audience);
  const { c, reload: again } = useFixed();
  const fixed = !!c && !c.photo_open;
  const sent = c?.requests.some((r) => r.kind === "photo" && r.status === "pending");
  async function send(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr("");
    const problem = await sendPhoto(p.id, file, "");
    setBusy(false);
    if (problem) return setErr(problem);
    await again();
  }
  async function askRemove() {
    if (!window.confirm(org ? "Ask GRAAS to take your logo off your member ID and certificate?" : "Ask GRAAS to take your photo off your member ID and certificate?")) return;
    setBusy(true);
    const { data } = await sb().rpc("change_request_save", { p_kind: "photo", p_after: { remove: true } });
    setBusy(false);
    if (!data?.ok) return setErr(data?.error ?? "Could not send this. Please try again.");
    await again();
  }
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr("");
    const problem = await uploadPhoto(p.id, file);
    setBusy(false);
    if (problem) return setErr(problem);
    reload(org ? "Logo saved. It now appears on your member ID and certificate." : "Photo saved. It now appears on your member ID and certificate.");
    again();
  }
  async function remove() {
    setBusy(true);
    const problem = await removePhoto(p.id);
    setBusy(false);
    if (problem) return setErr(problem);
    reload(org ? "Logo removed." : "Photo removed.");
  }
  return (
    <div className="card grid gap-4 p-6 sm:p-8">
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-mist ring-1 ring-line">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-3xl font-semibold text-slate5">{initials(p.full_name)}</span>
        )}
      </div>
      <div className="grid min-w-0 flex-1 gap-2">
        <h2 className="h-card !text-2xl">{org ? "Logo" : "Your photo"}</h2>
        <p className="text-sm text-ink2">
          {org
            ? "Your institution's or company's logo, shown on the member ID and certificate."
            : "A clear, recent photo of your face, looking at the camera. It is shown on your member ID and certificate, and cropped to a square."}{" "}
          JPG, PNG or WebP.
        </p>
        {fixed ? (
          <>
            <p className="flex items-start gap-2 text-sm font-medium">
              <Icon name="lock" size={16} className="mt-0.5 shrink-0" /> Fixed after approval. GRAAS checks a new one before it replaces this.
            </p>
            {!sent && (
              <div className="flex flex-wrap items-center gap-3">
                <label className={`btn btn-ghost !min-h-10 cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
                  {busy ? "Sending…" : org ? "Send a new logo to GRAAS" : "Send a new photo to GRAAS"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={send} disabled={busy} />
                </label>
                <button type="button" className="link text-sm" onClick={askRemove} disabled={busy}>
                  Ask to remove it
                </button>
              </div>
            )}
          </>
        ) : (
        <div className="flex flex-wrap items-center gap-3">
          <label className={`btn btn-primary !min-h-10 cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
            {busy ? "Saving…" : url ? "Change" : org ? "Upload logo" : "Upload photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} disabled={busy} />
          </label>
          {url && (
            <button type="button" className="link text-sm" onClick={remove} disabled={busy}>
              Remove
            </button>
          )}
        </div>
        )}
        {!fixed && a.membership && !url && <p className="text-sm text-ink2">Choose it well: {c && c.level > 1 ? "once you add it" : "after approval"}, only GRAAS can replace it.</p>}
        {err && <Notice tone="bad">{err}</Notice>}
      </div>
    </div>
      {fixed && <AskedNote kind="photo" />}
      {fixed && <ChangeState kind="photo" />}
    </div>
  );
}

function Profile({ a, reload }: { a: Account; reload: (msg?: string) => void }) {
  const p = a.profile;
  const { c: fixed, reload: again } = useFixed();
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [pw, setPw] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget).entries());
    const phone = normPhone(String(f.phone));
    const guardian_phone = normPhone(String(f.guardian_phone ?? ""));
    const { data, error } = await sb().rpc("member_update_profile", { p: { ...f, phone, guardian_phone } });
    if (error) return setMsg({ tone: "bad", text: "Could not save just now. Check your internet and try again." });
    if (data?.ok && f.country && f.country !== p.country) {
      const c = await sb().rpc("member_set_country", { p_country: String(f.country) });
      if (!c.data?.ok) return setMsg({ tone: "bad", text: c.data?.error ?? "Your details are saved, but the country could not be changed." });
    }
    if (data?.ok) {
      setMsg({ tone: "good", text: phone !== p.phone && p.phone_verified_at ? "Saved. Confirm your new number on WhatsApp from the Overview tab." : "Saved." });
      reload();
      again();
    } else setMsg({ tone: "bad", text: data?.error ?? "Could not save." });
  }
  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const cur = String(f.get("current_password")),
      a1 = String(f.get("new_password")),
      a2 = String(f.get("new_password2"));
    if (!cur) return setPw({ tone: "bad", text: "Enter your current password." });
    if (a1.length < 8) return setPw({ tone: "bad", text: "Use at least 8 characters for the new password." });
    if (a1 !== a2) return setPw({ tone: "bad", text: "The two new passwords do not match." });
    setPwBusy(true);
    const r = await portal("change_password", { current: cur, password: a1 });
    setPwBusy(false);
    if (!r.ok) return setPw({ tone: "bad", text: r.error ?? "Could not change the password." });
    form.reset();
    setPw({ tone: "good", text: "Password changed. We have sent you a note about it." });
  }
  const kind = a.membership?.plan?.audience ?? p.kind ?? "";
  // A Student GRAAS added free of charge may say they are in school: saving moves them to School Student. People who
  // signed up themselves cannot (school students are added by their school or by GRAAS).
  const maySchool = kind === "student" && a.membership?.status === "active" && a.membership?.is_complimentary && !p.chapter_id;
  // Date of birth: entered once by the member (when GRAAS added them without it); after that only GRAAS corrects it.
  const [dob, setDob] = useState<string>(p.dob ?? "");
  const minor = isIndividual(kind) && isMinor(p.dob || dob, a.today);
  const latestDob = (() => {
    const t = new Date(`${a.today ?? new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    t.setUTCFullYear(t.getUTCFullYear() - 5);
    return t.toISOString().slice(0, 10);
  })();
  // After approval the important details are shown, not typed (level 2), or only the name is (level 1: someone who holds a
  // GRAAS certificate but has no running membership). Anything still empty can be filled in once.
  const level = fixed?.level ?? 0;
  const orgLabel = kind === "student" ? "School, college or institute" : (ORG_LABEL[kind] ?? "Organisation");
  const myCourse = (a.options ?? EMPTY_OPTIONS).courses.find((x) => x.name === p.course);
  const askPerson = isIndividual(kind) && (level < 2 || !p.gender || (kind === "student" && (!p.course || (!!myCourse?.branches && !isSchoolCourse(p.course) && !p.branch))));
  const askGuardian = minor && (level < 2 || !p.guardian_name || !p.guardian_phone || !p.guardian_consent_at);
  const nameInput = (
    <label className={lbl}>
      Full name
      <input name="full_name" className="field" defaultValue={p.full_name ?? ""} maxLength={80} required />
    </label>
  );
  const orgInput = (
    <label className={lbl}>
      {orgLabel}
      <input name="organisation" className="field" defaultValue={p.organisation ?? ""} maxLength={120} />
    </label>
  );
  const roleInput = kind !== "student" && (
    <label className={lbl}>
      {ROLE_LABEL[kind] ?? "Designation"}
      <input name="designation" className="field" defaultValue={p.designation ?? ""} maxLength={120} placeholder={ROLE_HINT[kind]} />
    </label>
  );
  if (!fixed) return <Loader size="card" label="Your details" />;
  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="grid content-start gap-5">
      <PhotoCard a={a} reload={reload} />
      {/* The sign-in email has its own card: changing it uses its own small forms, and a form inside the details
          form would submit (and reload) the details form instead. */}
      <div className="card grid content-start gap-3 p-6 sm:p-8">
        <h2 className="h-card flex flex-wrap items-center gap-2 !text-2xl">
          Sign-in email {a.channels?.email && <Verified on={!!p.email_verified_at} />}
        </h2>
        <input className="field bg-mist" value={p.email ?? ""} readOnly aria-label="Sign-in email" />
        <ChangeEmail a={a} done={(t) => reload(t)} />
      </div>
      {level > 0 && (
        <div className="card p-6 sm:p-8">
          <FixedDetails
            kind="details"
            userId={p.id}
            rows={
              level === 1
                ? [["Full name", p.full_name], ["Date of birth", p.dob && shortDate(p.dob)]]
                : [
                    ["Full name", p.full_name],
                    ["Date of birth", p.dob && shortDate(p.dob)],
                    [orgLabel, p.organisation],
                    [ROLE_LABEL[kind] ?? "Designation", kind === "student" ? null : p.designation],
                    ["Gender", isIndividual(kind) ? p.gender : null],
                    ["Course", kind === "student" ? (p.course === "Other" ? p.course_other || p.course : p.course) : null],
                    ["Branch", kind === "student" ? (p.branch === "Other" ? p.branch_other || p.branch : p.branch) : null],
                    ["Parent or guardian", minor && p.guardian_name ? `${p.guardian_name}${p.guardian_phone ? `, ${phoneText(p.guardian_phone)}` : ""}` : null],
                  ]
            }
          >
            {nameInput}
            {p.dob && (
              <label className={lbl}>
                Date of birth
                <input name="dob" type="date" className="field" defaultValue={p.dob} min="1920-01-01" max={latestDob} />
              </label>
            )}
            {level === 2 && orgInput}
            {level === 2 && roleInput}
            {level === 2 && isIndividual(kind) && <PersonFields audience={kind} options={a.options ?? EMPTY_OPTIONS} initial={p} lbl={lbl} allowSchool={maySchool} />}
            {level === 2 && minor && p.guardian_name && <GuardianFields initial={p} lbl={lbl} />}
          </FixedDetails>
        </div>
      )}
      <form onSubmit={save} className="card grid content-start gap-4 p-6 sm:p-8" noValidate>
        <h2 className="h-card !text-2xl">{level === 2 ? "Contact and other details" : "Your details"}</h2>
        {level === 2 && <p className="-mt-2 text-ink2">You can change these yourself at any time.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {level === 0 && nameInput}
          <label className={lbl}>
            <span className="flex flex-wrap items-center gap-2">
              Mobile number (WhatsApp) {a.channels?.whatsapp && <Verified on={!!p.phone_verified_at} />}
            </span>
            <input name="phone" className="field" type="tel" inputMode="tel" defaultValue={p.phone ?? ""} maxLength={20} required />
            <span className="text-xs font-normal text-ink2">{PHONE_HINT}</span>
            {p.phone_verified_at && <span className="text-sm font-normal text-ink2">If you change it, you confirm the new number again.</span>}
          </label>
          <label className={lbl}>
            City
            <input name="city" className="field" defaultValue={p.city ?? ""} maxLength={80} />
          </label>
          <CountryState country={p.country} state={p.state} lbl={lbl} />
          {(level < 2 || !p.organisation) && orgInput}
          {(level < 2 || !p.designation) && roleInput}
          {level === 2 && kind === "student" && !askPerson && myCourse && (
            <label className={lbl}>
              {isSchoolCourse(p.course) ? "Class" : "Year of study"}
              <select name="study_year" className="field" defaultValue={myCourse.years.includes(p.study_year) ? p.study_year : ""}>
                <option value="" disabled>
                  Choose
                </option>
                {myCourse.years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
          )}
          {isIndividual(kind) && (level === 0 || !p.dob) && (
            <label className={lbl}>
              Date of birth
              {p.dob ? (
                <>
                  <input className="field bg-mist" value={shortDate(p.dob)} readOnly aria-label="Date of birth" />
                  <span className="text-xs font-normal text-ink2">To correct it, write to connect@graas.org.in. GRAAS changes it after checking.</span>
                </>
              ) : (
                <>
                  <input name="dob" type="date" className="field" autoComplete="bday" value={dob} min="1920-01-01" max={latestDob} onChange={(e) => setDob(e.target.value)} required />
                  <span className="text-xs font-normal text-ink2">Needed for your member ID and certificate. Check it before saving: after that, only GRAAS can change it.</span>
                </>
              )}
            </label>
          )}
          {askPerson && <PersonFields audience={kind} options={a.options ?? EMPTY_OPTIONS} initial={p} lbl={lbl} allowSchool={maySchool} />}
          {askGuardian && <GuardianFields initial={p} lbl={lbl} withAgree={!p.guardian_consent_at} />}
          <label className={`${lbl} sm:col-span-2`}>
            <span>
              Website <span className="font-normal text-ink2">(optional)</span>
            </span>
            <input name="website" className="field" defaultValue={p.website ?? ""} maxLength={160} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button className="btn btn-primary">Save details</button>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        </div>
        <p className="text-sm text-ink2">{level === 2 ? "Anything still empty above can be filled in once. After that, GRAAS changes it on your request." : "Check these before you save: your member ID and certificate show them, and after approval only GRAAS can change them."}</p>
      </form>
      </div>
      <div className="grid content-start gap-5">
        <Alerts a={a} reload={reload} />
        <form onSubmit={changePassword} className="card grid content-start gap-4 p-6 sm:p-8">
          <h2 className="h-card !text-2xl">Change password</h2>
          <label className={lbl}>
            Current password
            <PasswordInput name="current_password" autoComplete="current-password" maxLength={72} required />
          </label>
          <label className={lbl}>
            New password
            <PasswordInput name="new_password" autoComplete="new-password" minLength={8} maxLength={72} required />
          </label>
          <label className={lbl}>
            Type the new password again
            <PasswordInput name="new_password2" autoComplete="new-password" maxLength={72} required />
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <button className="btn btn-ghost" disabled={pwBusy}>
              {pwBusy ? "Changing…" : "Change password"}
            </button>
            <Link href="/forgot" className="text-sm font-semibold underline decoration-go decoration-2 underline-offset-4">
              Forgot it?
            </Link>
          </div>
          {pw && <Notice tone={pw.tone}>{pw.text}</Notice>}
        </form>
      </div>
    </div>
  );
}

function Help({ a, reload }: { a: Account; reload: (msg?: string) => void }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const subject = String(f.get("subject")).trim(), message = String(f.get("message")).trim();
    if (lock.current) return;
    if (subject.length < 3 || message.length < 5) return setErr("The subject needs at least 3 characters and the message at least 5.");
    lock.current = true;
    setBusy(true);
    setErr("");
    const { error } = await sb().from("tickets").insert({ user_id: a.profile.id, subject, message });
    lock.current = false;
    setBusy(false);
    if (error) return setErr("Could not send. Check your internet and try again. Your message is still in the box.");
    form.reset();
    reload("Your message has been sent to GRAAS. The reply will appear here.");
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
      <form onSubmit={send} className="card grid content-start gap-4 p-6 sm:p-8">
        <h2 className="h-card !text-2xl">Write to GRAAS</h2>
        <label className={lbl}>
          Subject
          <input name="subject" className="field" maxLength={140} required />
        </label>
        <label className={lbl}>
          Message
          <textarea name="message" className="field min-h-36" maxLength={2000} required />
        </label>
        <button className="btn btn-primary justify-self-start" disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
        {err && <Notice tone="bad">{err}</Notice>}
        <p className="text-sm text-ink2">
          Rules, refunds and privacy are explained in{" "}
          <Link href="/policies" className="font-semibold underline decoration-go decoration-2 underline-offset-4">
            Rules and policies
          </Link>
          .
        </p>
      </form>
      <div className="card p-6 sm:p-8">
        <h2 className="h-card !text-2xl">Your messages</h2>
        {a.tickets.length === 0 && <p className="mt-3 text-ink2">Nothing yet. Messages you send and the replies appear here.</p>}
        <ul className="mt-4 grid gap-4">
          {a.tickets.map((t) => (
            <li key={t.id} className="rounded-2xl border border-line p-4">
              <p className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{t.subject}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${t.status === "open" ? "bg-[#fff4e5] text-[#8a4b00]" : "bg-go-soft text-go-deep"}`}>{t.status === "open" ? "Waiting for reply" : t.status === "answered" ? "Answered" : "Closed"}</span>
              </p>
              <p className="mt-1 whitespace-pre-line text-[0.95rem] text-ink2">{t.message}</p>
              <p className="mt-1 text-xs text-ink2">{shortDate(t.created_at)}</p>
              {t.reply && (
                <div className="mt-3 rounded-xl bg-mist p-3">
                  <p className="text-xs font-semibold text-ink2">Reply from GRAAS, {shortDate(t.replied_at)}</p>
                  <p className="mt-1 whitespace-pre-line text-[0.95rem]">{t.reply}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** First sign-in for a student a chapter added: choose a password and accept the rules. */
function FirstPassword({ a, done }: { a: Account; done: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field?: string; error: string } | null>(null);
  // A new login slip for a student who has already accepted the rules and taken the pledge: only the password is asked.
  const again = !!a.profile.accepted_terms_at && (!a.membership || !!a.profile.pledged_at);
  const slip = !!a.profile.login_id;
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const p1 = String(f.get("password") ?? ""), p2 = String(f.get("password2") ?? "");
    if (p1.length < 8) return setErr({ field: "password", error: "Use at least 8 characters." });
    if (p1 !== p2) return setErr({ field: "password2", error: "The two passwords do not match." });
    if (!again && f.get("accept") !== "on") return setErr({ field: "accept", error: "Please accept the membership rules and policies to continue." });
    if (!again && a.membership && f.get("pledge") !== "on") return setErr({ field: "pledge", error: "Please take the GRAAS member pledge to confirm your membership." });
    setBusy(true);
    const r = await portal("first_password", { password: p1, accept: true, pledge: !!a.membership });
    setBusy(false);
    if (!r.ok) return setErr({ field: r.field, error: r.error ?? "Could not save the password." });
    done();
  }
  const bad = (f: string) => (err?.field === f ? { "aria-invalid": true as const } : {});
  return (
    <section className="bg-mist">
      <div className="mx-auto w-full max-w-xl px-5 py-10 sm:py-14">
        <div className="flex items-center gap-3">
          <Logo brand />
        </div>
        <h1 className="h-section mt-6">{again ? "Welcome back" : "Welcome"}, {String(a.profile.full_name ?? "").split(" ")[0] || "member"}.</h1>
        <p className="lede mt-3">
          {again ? "" : a.chapter_member ? `${a.chapter_member.label} has made you a GRAAS member. ` : "Your GRAAS membership is ready. "}Choose your own password to finish signing in.
        </p>
        {a.membership?.member_no && (
          <p className="mt-4 inline-flex rounded-xl bg-white px-4 py-2.5 shadow-[var(--shadow-card)]">
            <span className="text-sm text-ink2">Member number&nbsp;</span>
            <span className="readout font-semibold">{a.membership.member_no}</span>
          </p>
        )}
        <form onSubmit={save} className="card mt-7 grid gap-4 p-6 shadow-[var(--shadow-card)] sm:p-8" noValidate>
          <label className={lbl}>
            New password
            <PasswordInput name="password" autoComplete="new-password" minLength={8} maxLength={72} required {...bad("password")} />
            <span className="text-sm font-normal text-ink2">At least 8 characters. Do not reuse the first password from {slip ? "your login slip" : "the email"}.</span>
          </label>
          <label className={lbl}>
            Type it again
            <PasswordInput name="password2" autoComplete="new-password" maxLength={72} required {...bad("password2")} />
          </label>
          {!again && (
          <label className="flex items-start gap-3 text-[0.95rem]">
            <input type="checkbox" name="accept" className="mt-1 h-5 w-5 shrink-0 accent-[#067a2e]" {...bad("accept")} />
            <span>
              I accept the{" "}
              <Link href="/policies/membership-rules" target="_blank" className="font-semibold underline decoration-go decoration-2 underline-offset-4">
                Membership rules
              </Link>
              ,{" "}
              <Link href="/policies/code-of-conduct" target="_blank" className="font-semibold underline decoration-go decoration-2 underline-offset-4">
                Code of conduct
              </Link>{" "}
              and{" "}
              <Link href="/policies/privacy" target="_blank" className="font-semibold underline decoration-go decoration-2 underline-offset-4">
                Privacy policy
              </Link>
              .{isMinor(a.profile.dob, a.today) ? " My parent or guardian agrees to my membership." : ""}
            </span>
          </label>
          )}
          {!again && a.membership && <PledgeBox invalid={err?.field === "pledge"} />}
          {err && <Notice tone="bad">{err.error}</Notice>}
          <button className="btn btn-primary justify-self-start" disabled={busy}>
            {busy ? "Saving…" : "Save and continue"}
          </button>
        </form>
        {!again && <p className="mt-5 text-sm text-ink2">Next: add your photo and check your details. Your certificate is ready as soon as {slip ? "they are" : "your profile is"} complete.</p>}
      </div>
    </section>
  );
}

/** A staff or chapter-coordinator login has no member area: it belongs to the society or to a chapter, not to a person. */
function OtherLogin({ kind, email }: { kind: "staff" | "chapter"; email: string }) {
  return (
    <section className="bg-mist">
      <div className="mx-auto w-full max-w-xl px-5 py-14">
        <h1 className="h-section">{kind === "staff" ? "This is a GRAAS staff login" : "This is a chapter login"}</h1>
        <p className="lede mt-4">
          {email} {kind === "staff" ? "works in GRAAS admin. Staff logins do not hold a membership." : "runs a GRAAS chapter. Chapter logins belong to the chapter, so they can be handed over when the coordinator changes."}
        </p>
        <p className="mt-3 text-ink2">
          Opened a link from an email, such as a receipt? It belongs to the account that received the email: switch to that login and you come straight back
          to this page. To be a member yourself, join with your personal email.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => signOutAndReset(`/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)}
          >
            Sign out and switch account
          </button>
          <Link href={kind === "staff" ? "/admin" : "/chapter"} className="btn btn-ghost">
            {kind === "staff" ? "Open admin" : "Open the chapter console"}
          </Link>
        </div>
      </div>
    </section>
  );
}

type DocId = "membership" | "pledge" | "id" | "lab" | "skill" | "prolab";
type CertFirst = "lab" | "skill" | "prolab" | null;
function Certificates({ a, org, state, go, lab, skill, pro, level, first }: { a: Account; org: any; state: string; go: (t: string) => void; lab?: Lab | null; skill?: Skill | null; pro?: ProLabState | null; level: ProLevel; first?: CertFirst }) {
  const m = a.membership;
  const missing = missingForCertificate(a);
  const pledge = usePledge(a.profile.pledge_version);
  const photo = usePhoto(a.profile.id, a.profile.photo_updated_at);
  const [doc, setDoc] = useState<DocId>(first && { lab, skill, prolab: pro }[first] ? first : state === "active" ? "membership" : "id");
  const items: { id: DocId; title: string; note: string; ready: boolean; wait?: string }[] = [
    { id: "membership", title: "Membership certificate", note: "A4 landscape", ready: state === "active" && missing.length === 0 },
    { id: "pledge", title: "Pledge certificate", note: "A4 portrait, confirms membership", ready: state === "active" && missing.length === 0 && !!a.profile.pledged_at },
    { id: "id", title: "Member ID card", note: "Bank-card size, both sides", ready: true },
    ...(lab ? [{ id: "lab" as const, title: "Robo Lab certificate", note: "A4 landscape", ready: state === "active" && missing.length === 0 && !!lab.certificate_no, wait: lab.certificate_no ? undefined : `${Object.keys(lab.series).length} of 5 series done` }] : []),
    ...(pro ? [{ id: "prolab" as const, title: "Robo Lab certificate", note: "A4 landscape", ready: state === "active" && missing.length === 0 && !!pro.certificate_no, wait: pro.certificate_no ? undefined : `${Object.keys(pro.parts).length} of 5 benches done` }] : []),
    ...(skill ? [{ id: "skill" as const, title: "Skill Series certificate", note: "A4 landscape", ready: state === "active" && missing.length === 0 && !!skill.certificate_no, wait: skill.certificate_no ? undefined : `${Object.keys(skill.series).length} of 5 parts done` }] : []),
  ];
  const cur = items.find((x) => x.id === doc)!;
  return (
    <div className="grid gap-6">
      {m?.earlier_no && (
        <div className="print:hidden">
          <Notice tone="good">
            Your member number is now <span className="readout whitespace-nowrap">{m.member_no}</span>. Certificates and ID cards with your earlier number, <span className="readout whitespace-nowrap">{m.earlier_no}</span>, stay valid until the validity date printed on them.
          </Notice>
        </div>
      )}
      <div className="grid gap-3 print:hidden sm:grid-cols-2 xl:grid-cols-4">
        <button type="button" onClick={() => go("events")} className="card card-lift flex items-start gap-3 p-4 text-left xl:order-last">
          <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mist text-xs font-bold" aria-hidden="true">
            ★
          </span>
          <span>
            <b className="block font-semibold">Event certificates</b>
            <span className="text-sm text-ink2">One for each event you attend</span>
          </span>
        </button>
        {items.map((x) => (
          <button key={x.id} type="button" onClick={() => setDoc(x.id)} aria-pressed={doc === x.id} className={`card card-lift flex items-start gap-3 p-4 text-left ${doc === x.id ? "ring-2 ring-ink" : ""}`}>
            <span className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${x.ready ? "bg-go text-white" : "border-2 border-slate3 text-transparent"}`} aria-hidden="true">
              ✓
            </span>
            <span>
              <b className="block font-semibold">{x.title}</b>
              <span className="text-sm text-ink2">{x.ready ? x.note : (x.wait ?? "Not ready yet")}</span>
            </span>
          </button>
        ))}
      </div>

      {doc === "id" ? (
        <div className="card grid gap-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div>
              <h2 className="h-card !text-2xl">Digital member ID</h2>
              <p className="text-ink2">Prints at bank-card size, front and back. Cut along the edges and keep it in your wallet.</p>
            </div>
            <PrintButton />
          </div>
          {!a.profile.photo_updated_at && (
            <div className="print:hidden">
              <Notice tone="warn">
                Add {isIndividual(m?.plan?.audience) ? "your photo" : "your logo"} to complete your member ID.{" "}
                <button type="button" className="font-semibold underline decoration-2 underline-offset-4" onClick={() => go("profile")}>
                  Go to Account
                </button>
              </Notice>
            </div>
          )}
          <IdCards a={a} org={org} />
          <p className="max-w-2xl text-ink2 print:hidden">Anyone can scan the code on the back, or type your member number at graas.org.in/verify, to confirm that this membership is current.</p>
        </div>
      ) : doc === "lab" && !lab?.certificate_no ? (
        <div className="card grid justify-items-start gap-4 p-6 sm:p-8">
          <h2 className="h-card !text-2xl">Robo Lab certificate</h2>
          <p className="text-ink2">Complete all five series in the Robo Lab and this certificate opens. You cannot fail: a wrong answer shows you the right one.</p>
          <button type="button" className="btn btn-primary" onClick={() => go("lab")}>
            Go to the Robo Lab
          </button>
        </div>
      ) : doc === "prolab" && !pro?.certificate_no ? (
        <div className="card grid justify-items-start gap-4 p-6 sm:p-8">
          <h2 className="h-card !text-2xl">Robo Lab certificate</h2>
          <p className="text-ink2">Complete all five benches in the Robo Lab and this certificate opens. Nobody fails: there is a hint for each task, and a wrong answer shows you the right one.</p>
          <button type="button" className="btn btn-primary" onClick={() => go("prolab")}>
            Go to the Robo Lab
          </button>
        </div>
      ) : doc === "skill" && !skill?.certificate_no ? (
        <div className="card grid justify-items-start gap-4 p-6 sm:p-8">
          <h2 className="h-card !text-2xl">Skill Series certificate</h2>
          <p className="text-ink2">Complete all five parts of the GRAAS Skill Series and this certificate opens. Nobody fails: a wrong answer shows you the right one.</p>
          <button type="button" className="btn btn-primary" onClick={() => go("skills")}>
            Go to the Skill Series
          </button>
        </div>
      ) : state !== "active" ? (
        <div className="card p-6 sm:p-8">
          <h2 className="h-card !text-2xl">{cur.title}</h2>
          <p className="mt-2 text-ink2">Certificates are issued while the membership is active. Renew from Overview to get them again.</p>
        </div>
      ) : missing.length > 0 ? (
        <div className="card grid gap-5 p-6 sm:p-8">
          <div>
            <h2 className="h-card !text-2xl">Your certificates are almost ready</h2>
            <p className="mt-1 text-ink2">GRAAS issues certificates once your details are complete, so they always carry your photo and the right details.</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {missing.map((x) => (
              <li key={x} className="flex items-center gap-3 rounded-xl bg-mist px-4 py-3 font-medium">
                <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-slate3" aria-hidden="true" />
                {x}
              </li>
            ))}
          </ul>
          <p>
            <button type="button" className="btn btn-primary" onClick={() => go("profile")}>
              Complete my details
            </button>
          </p>
        </div>
      ) : doc === "pledge" && !a.profile.pledged_at ? (
        <TakePledge name={a.profile.full_name ?? ""} onDone={() => window.location.reload()} />
      ) : (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <h2 className="h-card !text-2xl">{cur.title}</h2>
            <PrintButton />
          </div>
          {doc === "membership" ? <Certificate a={a} org={org} /> : doc === "lab" && lab ? <LabCertificate a={a} org={org} lab={lab} /> : doc === "prolab" && pro?.certificate_no ? <ProLabCertificate level={(pro.level ?? level)} name={a.profile.full_name} no={pro.certificate_no} on={pro.completed_at} memberNo={m?.member_no} college={a.profile.organisation} photo={photo} /> : doc === "skill" && skill?.certificate_no ? <SkillCertificate name={a.profile.full_name} no={skill.certificate_no} on={skill.completed_at} memberNo={m?.member_no} college={a.profile.organisation} photo={photo} /> : pledge ? <PledgeCertificate a={a} org={org} pledge={pledge} /> : <Loader size="card" label="Preparing your certificate" />}
        </div>
      )}
    </div>
  );
}

export default function AccountApp({ plans: allPlans }: { plans: Plan[] }) {
  const plans = allPlans.filter((p) => p.self_join !== false);
  const router = useRouter();
  const params = useSearchParams();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [a, setA] = useState<Account | null>(null);
  const [tab, setTab] = useState(params.get("tab") ?? "");
  const [flash, setFlash] = useState(params.get("welcome") ? "Your account is ready and your application is saved." : "");
  const [org, setOrg] = useState<any>(null);
  const [receipt, setReceipt] = useState<any>(null);
  const [challenges, setChallenges] = useState(0);
  const [certFirst, setCertFirst] = useState<CertFirst>(null);
  // The Robo Lab is only for school student members (the database checks it again).
  const labOn = a?.membership?.plan?.code === "school-student" && effectiveStatus(a.membership, a.today) === "active";
  const lab = useLab(labOn);
  // The Skill Series is for student members in college. Quizzes are for every active individual member.
  const activeNow = !!a?.membership && effectiveStatus(a.membership, a.today) === "active";
  const skillOn = activeNow && a?.membership?.plan?.audience === "student" && !labOn;
  const skill = useSkill(skillOn);
  // The Robo Lab at engineering level is for college students and professionals.
  const proLevel: ProLevel = a?.membership?.plan?.audience === "professional" ? "professional" : "college";
  const proOn = skillOn || (activeNow && proLevel === "professional");
  const pro = useProLab(proOn);
  const awards = useAwards(!!a?.membership);

  useEffect(() => {
    const go = (e: Event) => setTab(String((e as CustomEvent).detail ?? ""));
    window.addEventListener("graas-tab", go);
    return () => window.removeEventListener("graas-tab", go);
  }, []);

  const load = useCallback(async () => {
    const { data } = await sb().rpc("my_account");
    setA((data as Account) ?? null);
    return data as Account | null;
  }, []);

  useEffect(() => {
    sb()
      .auth.getSession()
      .then(({ data }) => setSession(data.session));
    const { data } = sb().auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (session === null) router.replace(signInHere());
    if (!session) return;
    load().then(async (acct) => {
      if (isSchoolStudent(acct?.membership, acct?.profile)) {
        const { count } = await sb().from("opportunities").select("id", { count: "exact", head: true }).eq("status", "approved").contains("audience", ["school"]);
        setChallenges(count ?? 0);
      }
      // A payment made just before the page was closed is picked up here.
      if (acct?.membership?.status === "pending_payment" && acct.pay_online) {
        const r = await portal("recheck");
        if (r.ok && Number(r.updated) > 0) load();
      }
    });
    sb()
      .from("site_settings")
      .select("value")
      .eq("key", "org")
      .maybeSingle()
      .then(({ data }) => setOrg(data?.value ?? null));
  }, [session, load, router]);

  const reload2 = (msg?: string) => {
    if (msg) setFlash(msg);
    load();
  };
  // Show an account only to the person it belongs to (guards against a page kept from an earlier sign-in).
  if (!session || !a || (a.profile && a.profile.id !== session.user.id)) return <Loader label="Loading your account" />;
  if (!a.profile) return <div className="shell py-16 text-ink2">Your account could not be loaded. Please sign out and sign in again.</div>;

  if (a.profile.must_change_password && (a.membership || !a.my_chapter)) return <FirstPassword a={a} done={() => reload2("Welcome to GRAAS. Your password is set.")} />;
  if (!a.membership && a.is_staff) return <OtherLogin kind="staff" email={a.profile.email} />;
  if (!a.membership && a.my_chapter) return <OtherLogin kind="chapter" email={a.profile.email} />;

  const m = a.membership;
  const state = effectiveStatus(m, a.today);
  const hasId = !!m?.member_no && (state === "active" || state === "expired");
  const reload = (msg?: string) => {
    if (msg) setFlash(msg);
    load();
  };
  const needEmail = !!a.channels?.email && !a.profile.email_verified_at;
  const needPhone = !isSchoolStudent(a.membership, a.profile) && !!a.channels?.whatsapp && !!a.profile.phone && !a.profile.phone_verified_at;
  const orgMember = !!m && !isIndividual(m.plan?.audience);
  const school = isSchoolStudent(m, a.profile);
  // Applied but not paid (with a fee set), or ended: show what they are missing and how to pay.
  const unpaid = state === "pending_payment" && Number(m?.plan?.price_inr) > 0;
  const lapsed = state === "expired";
  const fee = m?.plan && Number(m.plan.price_inr) > 0 ? planFee(m.plan) : "";
  const goPay = () => {
    setTab("overview");
    window.setTimeout(() => document.getElementById(needEmail ? "confirm-contact" : "pay-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };
  // A school student sees a short menu: their page, ID and certificates, events, details and help. Challenges appear
  // when GRAAS has one open for schools, and payments only if there ever was one (a paid event ticket).
  const schoolGroups = [
    {
      title: "My GRAAS",
      items: [
        { id: "home", label: "My page", show: true },
        { id: "lab", label: "Robo Lab", show: labOn },
        { id: "quizzes", label: "Quizzes", show: activeNow },
        { id: "certificates", label: "ID and certificates", show: hasId },
        { id: "awards", label: "Awards", show: !!awards?.length },
        { id: "events", label: "Events", show: true },
        { id: "invite", label: "Invites and rewards", show: true },
        { id: "opportunities", label: "Challenges", show: challenges > 0 },
        { id: "payments", label: "Payments", show: a.orders.length > 0 },
        { id: "profile", label: "My details", show: true },
        { id: "help", label: "Help", show: true },
      ],
    },
  ];
  const groups = (school ? schoolGroups : [
    {
      title: "My GRAAS",
      items: [
        { id: "home", label: orgMember ? "Our page" : "My profile", show: hasId || unpaid, locked: !hasId },
        { id: "overview", label: "Membership", show: true },
        { id: "certificates", label: "ID and certificates", show: hasId || unpaid, locked: !hasId },
        { id: "awards", label: "Awards", show: hasId },
        { id: "invite", label: "Invites and rewards", show: true },
      ],
    },
    {
      title: orgMember ? "Hiring" : "Career",
      items: [
        { id: "career", label: orgMember ? "Company page" : "Career profile", show: !!m },
        { id: "resume", label: "Resume", show: !!m && !orgMember },
        { id: "documents", label: "Documents", show: !!m },
        { id: "opportunities", label: "Opportunities", show: !!m },
      ],
    },
    {
      title: "Learn and share",
      items: [
        { id: "prolab", label: "Robo Lab", show: proOn },
        { id: "skills", label: "Skill Series", show: skillOn },
        { id: "quizzes", label: "Quizzes", show: activeNow },
        { id: "events", label: "Events", show: true },
        { id: "host", label: "Host a session", show: !!m && !school },
      ],
    },
    {
      title: "Settings",
      items: [
        { id: "payments", label: "Payments", show: true },
        { id: "profile", label: "Account", show: true },
        { id: "help", label: "Help", show: true },
      ],
    },
  ])
    .map((g) => ({ ...g, items: g.items.filter((t) => t.show) }))
    .filter((g) => g.items.length);
  const all = groups.flatMap((g) => g.items);
  // Paid members land on their profile; everyone else on their membership status.
  const current = all.some((t) => t.id === tab) ? tab : school || (hasId && state === "active") ? "home" : "overview";
  const label = all.find((t) => t.id === current)?.label ?? "";
  const open = (id: string) => {
    setCertFirst(null);
    setTab(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <ChangesProvider>
    <section className="min-h-[70vh] bg-mist">
      <div className="shell grid gap-6 py-6 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:py-8">
        <aside className="print:hidden">
          <div className="side-lock grid content-start gap-4 pb-4">
            <MiniCard a={a} state={state} onOpen={() => open(hasId || school ? "home" : "overview")} />
            <nav aria-label="Account sections" className="hidden gap-4 lg:grid">
              {groups.map((g) => (
                <div key={g.title}>
                  <p className="px-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate7">{g.title}</p>
                  <ul className="mt-1 grid gap-0.5">
                    {g.items.map((t) => (
                      <li key={t.id}>
                        <button type="button" aria-current={current === t.id ? "page" : undefined} onClick={() => open(t.id)} className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[0.95rem] font-medium transition-colors ${current === t.id ? "bg-ink text-white" : "hover:bg-white"}`}>
                          {t.label}
                          {"locked" in t && t.locked && (
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${current === t.id ? "bg-white/15 text-white" : "bg-mist text-ink2"}`}>
                              <Icon name="lock" size={10} />
                              Locked
                            </span>
                          )}
                          {["prolab", "invite"].includes(t.id) && current !== t.id && <span className="rounded-full bg-go-soft px-2 py-0.5 text-[0.7rem] font-semibold text-go-deep">New</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="grid gap-2 border-t border-line pt-4">
                {a.my_chapter && (
                  <Link href="/chapter" className="btn btn-ghost !min-h-10">
                    Chapter console
                  </Link>
                )}
                <button type="button" className="btn btn-ghost !min-h-10" onClick={() => signOutAndReset("/")}>
                  Sign out
                </button>
              </div>
            </nav>
            <div role="tablist" aria-label="Account sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:hidden">
              {all.map((t) => (
                <button key={t.id} role="tab" type="button" aria-selected={current === t.id} onClick={() => open(t.id)} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[0.95rem] font-semibold shadow-[var(--shadow-card)] transition-colors ${current === t.id ? "bg-ink text-white" : "bg-white text-ink2 hover:text-ink"}`}>
                  {"locked" in t && t.locked && <Icon name="lock" size={12} />}
                  {t.label}
                  {"locked" in t && t.locked && <span className="sr-only">(locked until payment)</span>}
                </button>
              ))}
              <button type="button" className="whitespace-nowrap rounded-full bg-white px-4 py-2 text-[0.95rem] font-semibold text-ink2 shadow-[var(--shadow-card)]" onClick={() => signOutAndReset("/")}>
                Sign out
              </button>
            </div>
          </div>
        </aside>
        <div className="min-w-0">
        {current === "home" ? <h1 className="sr-only">{label}</h1> : <h1 className="h-section mb-5 !text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)] print:hidden">{label}</h1>}
        {flash && (
          <div className="mb-5 print:hidden" role="status">
            <Notice tone="good">{flash}</Notice>
          </div>
        )}
        <div>
          {(unpaid || lapsed) && !school && current !== "overview" && <UnpaidBar expired={lapsed} fee={fee} onPay={goPay} />}
          {(current === "overview" || current === "home") && (needEmail || needPhone) && (
            <div id="confirm-contact" className="mb-5 grid gap-5 lg:grid-cols-2 print:hidden">
              {needEmail && <VerifyCard kind="email" target={a.profile.email} required={a.channels?.email_required} onDone={() => reload("Your email is confirmed.")} />}
              {needPhone && <VerifyCard kind="phone" target={phoneText(a.profile.phone)} required={a.channels?.phone_required} onDone={() => reload("Your WhatsApp number is confirmed. Account updates will come there too.")} />}
            </div>
          )}
          {current !== "profile" && <AsksBanner kinds={["details", "photo", "expert"]} go={(k) => (k === "expert" ? router.push("/studio") : open("profile"))} />}
          {(current === "overview" || current === "home") && m && !school && !a.profile.pledged_at && (
            <div id="take-pledge" className="mb-5 print:hidden">
              <TakePledge name={a.profile.full_name ?? ""} onDone={(msg) => reload(msg)} />
            </div>
          )}
          {current === "home" && activeNow && <Promos go={open} skill={skillOn ? skill.skill : null} pro={proOn ? pro.lab : null} school={school} />}
          {current === "invite" && <InviteRewards />}
          {current === "quizzes" && <Quizzes a={a} />}
          {current === "awards" && <Awards list={awards} photo={orgMember ? undefined : { id: a.profile.id, stamp: a.profile.photo_updated_at }} />}
          {current === "prolab" && (
            <ProLab
              api={pro}
              level={proLevel}
              openCertificate={() => {
                open("certificates");
                setCertFirst("prolab");
              }}
            />
          )}
          {current === "skills" && (
            <SkillSeries
              api={skill}
              openCertificate={() => {
                open("certificates");
                setCertFirst("skill");
              }}
            />
          )}
          {current === "home" && school && (
            <>
              <SchoolHome a={a} state={state} missing={missingForCertificate(a)} go={open} lab={labOn ? lab.lab : null} />
              {state === "active" && !a.profile.pledged_at && (
                <div id="take-pledge" className="mt-5 scroll-mt-24">
                  <TakePledge name={a.profile.full_name ?? ""} onDone={(msg) => reload(msg)} />
                </div>
              )}
            </>
          )}
          {current === "lab" && (
            <RoboLab
              a={a}
              api={lab}
              go={open}
              openCertificate={() => {
                open("certificates");
                setCertFirst("lab");
              }}
            />
          )}
          {current === "home" && !school && (hasId ? <ProfileHome a={a} state={state} go={open} /> : <LockedPage kind="profile" name={(orgMember ? a.profile.organisation : a.profile.full_name) || a.profile.full_name || ""} planName={m?.plan?.name ?? ""} org={orgMember} fee={fee} onPay={goPay} />)}
          {current === "overview" && <Overview a={a} plans={plans} state={state} reload={reload} />}
          {current === "career" && m && <CareerProfile a={a} goDetails={() => open("profile")} />}
          {current === "resume" && m && <Resume a={a} goDocuments={() => open("documents")} />}
          {current === "documents" && m && <Documents a={a} goPublic={() => open(hasId ? "home" : "overview")} goResume={orgMember ? undefined : () => open("resume")} />}
          {current === "events" && <MemberEvents a={a} />}
          {current === "host" && m && <HostSession a={a} school={school} />}
          {current === "opportunities" && m && (orgMember ? <OrgOpps /> : <MemberOpps a={a} goProfile={() => open("career")} />)}
          {current === "certificates" && (hasId ? <Certificates key={certFirst ?? "all"} a={a} org={org} state={state} go={open} lab={labOn ? lab.lab : null} skill={skillOn ? skill.skill : null} pro={proOn ? pro.lab : null} level={proLevel} first={certFirst} /> : <LockedPage kind="certificates" name={(orgMember ? a.profile.organisation : a.profile.full_name) || a.profile.full_name || ""} planName={m?.plan?.name ?? ""} org={orgMember} fee={fee} onPay={goPay} />)}
          {current === "payments" &&
            (receipt ? (
              <div className="grid gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                  <button type="button" className="link" onClick={() => setReceipt(null)}>
                    Back to payments
                  </button>
                  <PrintButton />
                </div>
                <Receipt o={receipt} org={org} />
              </div>
            ) : (
              <div className="card p-6 sm:p-8">
                <h2 className="h-card !text-2xl">Payments</h2>
                {a.orders.length === 0 && <p className="mt-3 text-ink2">No payments yet. Receipts appear here after you pay.</p>}
                <ul className="mt-4 grid gap-3">
                  {a.orders.map((o) => (
                    <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4">
                      <div>
                        <p className="font-semibold">
                          {o.event_id ? o.plan_name : o.chapter_id ? `Chapter seats: ${o.seats} ${o.seats === 1 ? "student" : "students"}, 1 year` : o.purpose === "change" ? `Change to ${o.plan_name} membership, ${o.term_label}` : `${o.plan_name} membership${o.term_label && o.term_label !== "1 year" ? `, ${o.term_label}` : ""}${o.kind === "renewal" ? ", renewal" : ""}`}
                        </p>
                        <p className="text-sm text-ink2">
                          {shortDate(o.paid_at ?? o.created_at)}
                          {o.receipt_no ? `, receipt ${o.receipt_no}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="readout font-medium">{inr(o.total_paise)}</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${o.status === "paid" ? "bg-go-soft text-go-deep" : o.status === "refunded" ? "bg-mist text-ink2" : "bg-[#fff1ef] text-[#8f1a11]"}`}>{o.status === "paid" ? "Paid" : o.status === "refunded" ? "Refunded" : "Failed"}</span>
                        {o.receipt_no && (
                          <button type="button" className="btn btn-ghost !min-h-10" onClick={() => setReceipt(o)}>
                            Receipt
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          {current === "profile" && school && (
            <SchoolDetails a={a} reload={reload} photo={<PhotoCard a={a} reload={reload} />} emailBox={<ChangeEmail a={a} done={(t) => reload(t)} />} />
          )}
          {current === "profile" && !school && (
            <>
              <DeviceSetting userId={a.profile.id} />
              <Profile a={a} reload={reload} />
            </>
          )}
          {current === "help" && <Help a={a} reload={reload} />}
        </div>
        </div>
      </div>
    </section>
    </ChangesProvider>
  );
}

/* Small card at the top of the account menu: photo, name, member number and status. */
function MiniCard({ a, state, onOpen }: { a: Account; state: string; onOpen: () => void }) {
  const p = a.profile,
    m = a.membership;
  const org = !!m && !isIndividual(m.plan?.audience);
  const photo = usePhoto(p.id, p.photo_updated_at);
  const name = org ? p.organisation || p.full_name : p.full_name;
  const tone = state === "active" ? "bg-go-soft text-go-deep" : state === "expired" || state === "suspended" ? "bg-[#fff1ef] text-[#8f1a11]" : "bg-[#fff6e5] text-[#7a4b00]";
  return (
    <button type="button" onClick={onOpen} className="card card-lift flex items-center gap-3 p-3 text-left lg:grid lg:justify-items-start lg:gap-2 lg:p-4">
      <span className={`h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-mist lg:h-16 lg:w-16 ${org ? "bg-white ring-1 ring-line" : ""}`}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className={`h-full w-full ${org ? "object-contain p-1" : "object-cover"}`} />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-lg font-semibold text-slate5">{initials(name ?? "")}</span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{name ?? p.email}</span>
        {m?.member_no ? <span className="readout block truncate text-xs text-ink2">{m.member_no}</span> : <span className="block truncate text-xs text-ink2">{p.email}</span>}
        <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${tone}`}>{m ? (STATUS_LABEL[state] ?? state) : "No membership yet"}</span>
      </span>
    </button>
  );
}
