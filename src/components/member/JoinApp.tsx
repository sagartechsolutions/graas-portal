"use client";

import PasswordInput from "@/components/ui/PasswordInput";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PledgeBox } from "./Pledge";
import { clearInvite, keepInvite } from "@/lib/invite";
import { browserClient, portal } from "@/lib/browser";
import { inr } from "@/lib/money";
import CountryState, { PHONE_HINT } from "./Region";
import type { Plan } from "@/lib/site";
import { GuardianFields, ORG_LABEL, PersonFields, ROLE_HINT, ROLE_LABEL, isMinor, type ProfileOptions } from "./Details";
import { SignupCodeCard } from "./Verify";
const term = (m: number | null) => (m === null ? "one time" : m === 12 ? "per year" : m % 12 === 0 ? `for ${m / 12} years` : `for ${m} months`);

export function planFee(p: Plan) {
  if (p.price_inr === null) return "Fee to be announced";
  if (Number(p.price_inr) === 0) return "No fee";
  return `${inr(Math.round(Number(p.price_inr) * 100))} ${term(p.duration_months)}${p.gst_percent > 0 ? ` + ${p.gst_percent}% GST` : ""}`;
}

export default function JoinApp({ plans: allPlans, options }: { plans: Plan[]; options: ProfileOptions }) {
  // School Student membership comes only through a school's chapter, so it is not offered here.
  const plans = allPlans.filter((p) => p.self_join !== false);
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState(() => (plans.some((p) => p.code === params.get("plan")) ? params.get("plan")! : (plans[0]?.code ?? "")));
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field?: string; error: string } | null>(null);
  // Sign-up step 2: the details are kept here (not saved anywhere) until the emailed code is entered.
  const [pending, setPending] = useState<{ body: Record<string, unknown>; email: string; password: string; minutes: number } | null>(null);
  const [dob, setDob] = useState("");
  const [invite] = useState(() => keepInvite(params.get("ref")));
  const plan = useMemo(() => plans.find((p) => p.code === code) ?? plans[0], [plans, code]);
  const individual = plan?.audience === "student" || plan?.audience === "professional";

  useEffect(() => {
    const sb = browserClient();
    sb.auth.getSession().then(async ({ data }) => {
      if (!data.session) return setSignedIn(false);
      const acct = (await sb.rpc("my_account")).data as { membership: { status: string } | null } | null;
      if (acct?.membership && ["pending_approval", "pending_payment", "active", "suspended"].includes(acct.membership.status)) router.replace("/account");
      else setSignedIn(true);
    });
  }, [router]);

  const bad = (f: string) => (err?.field === f ? { "aria-invalid": true as const, "aria-describedby": "join-error" } : {});

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    setErr(null);
    if (f.get("accept") !== "on") return setErr({ field: "accept", error: "Please accept the membership rules and policies to continue." });
    if (!signedIn && f.get("pledge") !== "on") return setErr({ field: "pledge", error: "Please take the GRAAS member pledge to complete your application." });
    setBusy(true);
    const sb = browserClient();
    const details = { gender: v("gender"), course: v("course"), course_other: v("course_other"), branch: v("branch"), branch_other: v("branch_other"), study_year: v("study_year"), designation: v("designation") };
    if (signedIn) {
      const { data } = await sb.rpc("member_reapply", { p_plan_code: code, p_org: v("organisation"), p_details: details });
      if (data?.ok) return router.push("/account?welcome=1");
      setErr({ field: data?.field, error: data?.error ?? "Could not save the application. Please try again." });
      return setBusy(false);
    }
    if (v("password") !== v("password2")) {
      setErr({ field: "password2", error: "The two passwords do not match." });
      return setBusy(false);
    }
    const password = String(f.get("password") ?? "");
    const body: Record<string, unknown> = {
      plan_code: code,
      full_name: v("full_name"),
      email: v("email"),
      phone: v("phone"),
      dob: v("dob"),
      city: v("city"),
      state: v("state"),
      country: v("country") || "India",
      organisation: v("organisation"),
      website: v("org_website"),
      ...details,
      guardian_name: v("guardian_name"),
      guardian_phone: v("guardian_phone"),
      guardian_agree: f.get("guardian_agree") === "on",
      password,
      ref: keepInvite(String(f.get("invite") ?? "")),
      accept: true,
      pledge: true,
      website_hp: v("website"),
    };
    // Step 1: check everything and email a code. No account exists yet.
    const pre = await portal("signup_code", { kind: "member", ...body });
    if (!pre.ok) {
      setErr({ field: pre.field, error: pre.error ?? "Could not send the code. Please try again." });
      return setBusy(false);
    }
    if (pre.code) {
      setPending({ body, email: v("email").toLowerCase(), password, minutes: Number(pre.minutes) || 10 });
      setBusy(false);
      window.scrollTo({ top: 0 });
      return;
    }
    // Email confirmation is switched off in Admin: create the account straight away.
    await create(body, password);
    setBusy(false);
  }

  /** Step 2: create the account (with the code when one was sent), then sign in. */
  async function create(body: Record<string, unknown>, password: string, codeTyped?: string): Promise<{ ok: boolean; error?: string }> {
    const res = await portal("signup", codeTyped ? { ...body, code: codeTyped } : body);
    if (!res.ok) {
      // A problem with the details themselves (not the code): back to the form, everything still filled in.
      if (!codeTyped || (res.field && res.field !== "code")) {
        setPending(null);
        setErr({ field: res.field, error: res.error ?? "Could not create the account. Please try again." });
        window.scrollTo({ top: 0 });
        return { ok: false };
      }
      return { ok: false, error: res.error ?? "Could not check the code. Please try again." };
    }
    const { error } = await browserClient().auth.signInWithPassword({ email: String(body.email), password });
    clearInvite();
    router.push(error ? "/signin" : "/account?welcome=1");
    return { ok: true };
  }

  function changeEmail() {
    setPending(null);
    setErr(null);
    window.setTimeout(() => {
      const el = document.querySelector<HTMLInputElement>('main input[name="email"]');
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
      el?.select();
    }, 50);
  }

  const lbl = "grid gap-1.5 text-[0.95rem] font-medium";
  if (plans.length === 0)
    return (
      <section className="shell py-16">
        <h1 className="h-section">Membership plans are being prepared.</h1>
        <p className="lede mt-4">Please check back shortly.</p>
      </section>
    );

  return (
    <>
      {pending && (
        <section className="bg-mist">
          <div className="mx-auto w-full max-w-xl px-5 py-10 sm:py-12">
            <SignupCodeCard
              email={pending.email}
              minutes={pending.minutes}
              create={(c) => create(pending.body, pending.password, c)}
              resend={() => portal("signup_code", { kind: "member", ...pending.body })}
              changeEmail={changeEmail}
            />
          </div>
        </section>
      )}
    <section className="bg-mist" hidden={!!pending}>
      <div className="shell grid gap-7 pb-12 pt-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)] lg:gap-10 lg:pb-16 lg:pt-10">
        <div>
          <h1 className="h-display !text-[clamp(2.3rem,1.5rem+3.2vw,3.8rem)]">Become a member</h1>
          <p className="lede mt-4">
            Choose your membership, tell us who you are, and create your account. Already have an account?{" "}
            <Link href="/signin" className="font-semibold text-ink underline decoration-go decoration-2 underline-offset-4">
              Sign in
            </Link>
          </p>

          <form onSubmit={submit} className="mt-7 grid gap-8" noValidate>
            <fieldset>
              <legend className="h-card">1. Choose your membership</legend>
              <p className="mt-2 text-[0.95rem] text-ink2">
                In school (up to Class 12)? School students join free through their school&apos;s chapter.{" "}
                <Link href="/chapters#school" className="font-semibold text-ink underline decoration-go decoration-2 underline-offset-4">
                  How schools join
                </Link>
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {plans.map((p) => {
                  const on = p.code === code;
                  return (
                    <label key={p.code} className={`card relative cursor-pointer p-5 transition-all has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-go-deep ${on ? "!border-ink shadow-[var(--shadow-card)]" : "hover:border-slate3"}`}>
                      <input type="radio" name="plan" className="sr-only" checked={on} onChange={() => setCode(p.code)} />
                      <span className="flex items-start justify-between gap-3">
                        <span className="text-lg font-semibold">{p.name}</span>
                        <span aria-hidden="true" className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-ink" : "border-slate3"}`}>
                          {on && <span className="dot" />}
                        </span>
                      </span>
                      {p.tagline && <span className="mt-1 block text-sm text-ink2">{p.tagline}</span>}
                      <span className="mt-3 block text-[0.95rem] font-semibold">{planFee(p)}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="card grid gap-4 p-5 shadow-[var(--shadow-card)] sm:p-8">
              <legend className="h-card float-left mb-2 w-full">2. {signedIn ? "Your organisation" : "Your details"}</legend>
              {!signedIn && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={lbl}>
                    {individual ? "Full name" : "Your full name"}
                    <input name="full_name" className="field" autoComplete="name" maxLength={80} required {...bad("full_name")} />
                  </label>
                  <label className={lbl}>
                    Mobile number (WhatsApp)
                    <input name="phone" className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" maxLength={20} required {...bad("phone")} />
                    <span className="text-xs font-normal text-ink2">{PHONE_HINT}</span>
                  </label>
                  <label className={lbl}>
                    Email
                    <input name="email" className="field" type="email" autoComplete="email" maxLength={160} required {...bad("email")} />
                  </label>
                  {individual && (
                    <label className={lbl}>
                      Date of birth
                      <input name="dob" className="field" type="date" autoComplete="bday" required value={dob} onChange={(e) => setDob(e.target.value)} {...bad("dob")} />
                    </label>
                  )}
                  <label className={lbl}>
                    City
                    <input name="city" className="field" autoComplete="address-level2" maxLength={80} required {...bad("city")} />
                  </label>
                  <CountryState lbl={lbl} bad={bad} required />
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={lbl}>
                  {ORG_LABEL[plan.audience]}
                  <input name="organisation" className="field" autoComplete="organization" maxLength={120} required {...bad("organisation")} />
                </label>
                {ROLE_LABEL[plan.audience] && (
                  <label className={lbl}>
                    {ROLE_LABEL[plan.audience]}
                    <input name="designation" className="field" maxLength={120} placeholder={ROLE_HINT[plan.audience]} />
                  </label>
                )}
                <PersonFields key={plan.audience} audience={plan.audience} options={options} bad={bad} lbl={lbl} />
                {!signedIn && individual && isMinor(dob) && <GuardianFields bad={bad} lbl={lbl} withAgree />}
                {!signedIn && !individual && (
                  <label className={`${lbl} sm:col-span-2`}>
                    <span>
                      Website <span className="font-normal text-ink2">(optional)</span>
                    </span>
                    <input name="org_website" className="field" type="url" maxLength={160} placeholder="https://" />
                  </label>
                )}
              </div>
              {plan.requires_approval && <p className="rounded-xl bg-mist px-4 py-3 text-[0.95rem] text-ink2">GRAAS verifies institution and industry applications before asking for payment. You will see the status in your account.</p>}
            </fieldset>

            {!signedIn && (
              <fieldset className="card grid gap-4 p-5 shadow-[var(--shadow-card)] sm:p-8">
                <legend className="h-card float-left mb-2 w-full">3. Create your password</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={lbl}>
                    Password
                    <PasswordInput name="password" autoComplete="new-password" minLength={8} maxLength={72} required {...bad("password")} />
                    <span className="text-sm font-normal text-ink2">At least 8 characters. You sign in with your email and this password.</span>
                  </label>
                  <label className={lbl}>
                    Type it again
                    <PasswordInput name="password2" autoComplete="new-password" maxLength={72} required {...bad("password2")} />
                  </label>
                </div>
                <label className={`${lbl} max-w-xs`}>
                  Invite code (optional)
                  <input name="invite" className="field readout uppercase" defaultValue={invite} maxLength={12} autoComplete="off" />
                  <span className="text-sm font-normal text-ink2">{invite ? "Added from the link you opened." : "If a GRAAS member invited you, add their code."}</span>
                </label>
                <div className="hidden" aria-hidden="true">
                  <label>
                    Website
                    <input name="website" tabIndex={-1} autoComplete="off" />
                  </label>
                </div>
              </fieldset>
            )}

            <div className="grid gap-4">
              {!signedIn && <PledgeBox invalid={err?.field === "pledge"} />}
              <label className="flex items-start gap-3 text-[0.95rem]">
                <input type="checkbox" name="accept" className="mt-1 h-5 w-5 shrink-0 accent-[#067a2e]" {...bad("accept")} />
                <span>
                  The details above are true, and I accept the{" "}
                  {[
                    ["membership-rules", "Membership rules"],
                    ["code-of-conduct", "Code of conduct"],
                    ["refund-policy", "Refund policy"],
                    ["terms", "Terms of use"],
                    ["privacy", "Privacy policy"],
                  ].map(([slug, name], i, a) => (
                    <span key={slug}>
                      <Link href={`/policies/${slug}`} target="_blank" className="font-semibold underline decoration-go decoration-2 underline-offset-4">
                        {name}
                      </Link>
                      {i < a.length - 2 ? ", " : i === a.length - 2 ? " and " : "."}
                    </span>
                  ))}{" "}
                  GRAAS may contact me about my membership by WhatsApp, phone or email.
                </span>
              </label>
              {err && (
                <p id="join-error" role="alert" className="rounded-xl border border-[#c2261a] bg-[#fff1ef] px-4 py-3 font-medium text-[#8f1a11]">
                  {err.error}
                </p>
              )}
              <button type="submit" className="btn btn-primary justify-self-start" disabled={busy || signedIn === null}>
                {busy ? "Saving…" : signedIn ? "Apply for membership" : "Create account and apply"}
              </button>
            </div>
          </form>
        </div>

        <aside className="side-lock">
          <div className="rounded-[24px] bg-ink p-6 text-white sm:p-8">
            <p className="text-sm font-medium text-white/60">You are applying for</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{plan.name} membership</p>
            <p className="mt-3 inline-flex rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">{planFee(plan)}</p>
            <ul className="mt-6 grid gap-2.5 text-[0.95rem] text-white/85">
              {plan.benefits.map((b) => (
                <li key={b} className="flex gap-2.5">
                  <span aria-hidden="true" className="dot mt-[0.55em]" />
                  {b}
                </li>
              ))}
            </ul>
          </div>
          <ol className="card mt-5 grid gap-4 p-6">
            {[
              ["Create your account", "Your application is saved at once."],
              plan.requires_approval ? ["GRAAS verifies it", "Usually within a few working days."] : null,
              plan.price_inr === null ? ["Pay when the fee is announced", "We will message you. Nothing is charged today."] : Number(plan.price_inr) === 0 ? null : ["Pay online", plan.duration_months === 12 ? "Choose 1 year or pay once for longer and save. Securely through Razorpay." : "Securely through Razorpay: UPI, cards or net banking."],
              ["Membership is active", "Member number, digital ID and certificate in your account."],
            ]
              .filter((x): x is string[] => x !== null)
              .map(([t, d], i) => (
                <li key={t} className="flex gap-3.5">
                  <span className="readout flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-xs text-white">{i + 1}</span>
                  <span>
                    <span className="block font-semibold leading-tight">{t}</span>
                    <span className="text-sm text-ink2">{d}</span>
                  </span>
                </li>
              ))}
          </ol>
        </aside>
      </div>
    </section>
    </>
  );
}
