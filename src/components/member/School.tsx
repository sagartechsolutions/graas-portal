"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import PasswordInput from "@/components/ui/PasswordInput";
import { useState } from "react";
import { browserClient, portal } from "@/lib/browser";
import { normPhone, phoneText } from "@/lib/format";
import { loginOf } from "@/lib/login";
import { STATUS_LABEL, shortDate } from "@/lib/money";
import Icon from "@/components/ui/Icon";
import { initials, isMinor, isSchoolCourse, usePhoto } from "./Details";
import { FixedDetails, useFixed } from "./Fixed";
import Loader from "@/components/site/Loader";
import Robot from "@/components/lab/Robot";
import { SERIES, doneCount, type Lab } from "@/lib/lab";
import { Badge } from "@/components/lab/kit";
import { LangChips, langBox, useLabLang } from "@/components/lab/lang";
import { LANGS } from "@/lib/lab-lang/card";

/*
 * The school student's account (16 Dec 2026, Sagar: "remove unnecessary fields from the school student's login").
 * One page to land on and one short details form. Resume, career profile, documents, jobs, hosting, payments, invite
 * links, website, WhatsApp and news settings are for older members and do not appear here.
 */

const sb = () => browserClient();
const lbl = "grid content-start gap-1.5 text-[0.95rem] font-medium";
type Msg = { tone: "good" | "bad"; text: string } | null;

function Note({ tone, children }: { tone: "good" | "bad" | "warn"; children: React.ReactNode }) {
  const cls = { good: "bg-go-soft text-go-deep", bad: "bg-[#fff1ef] text-[#8f1a11]", warn: "bg-[#fff4e5] text-[#8a4b00]" }[tone];
  return (
    <p role={tone === "bad" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-[0.95rem] font-medium ${cls}`}>
      {children}
    </p>
  );
}

/** The Robo Lab on the student's first page: their robot, the badges so far and one clear next step. */
function LabCard({ lab, uid, go }: { lab: Lab; uid: string; go: (tab: string) => void }) {
  const [lang, setLang] = useLabLang(uid), w = LANGS[lang], box = langBox(lang);
  const n = doneCount(lab), next = SERIES.find((s) => !lab.series[s.id]);
  return (
    <section lang={box.lang} className={`card lab-blueprint overflow-hidden ${box.className}`}>
      <div className="grid items-center gap-5 p-5 sm:p-8 md:grid-cols-[13rem_1fr]">
        <button type="button" onClick={() => go("lab")} className="mx-auto w-[min(44vw,12rem)]" aria-label={w.open}>
          <Robot cfg={lab.robot} alive />
        </button>
        <div>
          <h3 className="text-[clamp(1.5rem,1.2rem+1.3vw,2.2rem)] font-bold leading-tight tracking-tight">{n === 5 ? w.done : lab.robot?.name ? w.waiting(lab.robot.name) : w.fresh}</h3>
          <p className="mt-2 max-w-xl text-ink2">{n === 5 ? w.textDone : w.text}</p>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label={w.badgesEarned(n)}>
            {SERIES.map((s) => (
              <li key={s.id}>
                <Badge id={s.id} lang={lang} earned={!!lab.series[s.id]} size={54} />
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary" onClick={() => go("lab")}>
              {!next ? w.open : n ? w.goOn(w.titles[next.id]) : w.start}
            </button>
            <LangChips lang={lang} setLang={setLang} label={w.choose} />
          </div>
        </div>
      </div>
      {!lab.today_done && (
        <button type="button" onClick={() => go("lab")} className="flex w-full items-center gap-3 border-t border-line bg-white px-5 py-4 text-left font-semibold sm:px-8">
          <Icon name="calendar" size={20} />
          <span className="flex-1">{w.today(lab.streak)}</span>
          <Icon name="arrow" size={20} />
        </button>
      )}
    </section>
  );
}

export function SchoolHome({ a, state, missing, go, lab }: { a: any; state: string; missing: string[]; go: (tab: string) => void; lab?: Lab | null }) {
  const p = a.profile,
    m = a.membership;
  const photo = usePhoto(p.id, p.photo_updated_at);
  const first = String(p.full_name ?? "").trim().split(/\s+/)[0] || "there";
  const details = missing.filter((x) => x !== "Your photo");
  const steps = [
    { done: !!p.photo_updated_at, t: "Add your photo", d: "It goes on your ID card and certificates.", tab: "profile" },
    { done: details.length === 0, t: "Check your details", d: details.length ? `Still needed: ${details.join(", ").toLowerCase()}.` : "Name, class and school are ready.", tab: "profile" },
    { done: !!p.pledged_at, t: "Take the GRAAS pledge", d: "You get a pledge certificate.", tab: "pledge" },
  ];
  const left = steps.filter((x) => !x.done).length;
  const ready = state === "active" && left === 0;
  return (
    <div className="grid gap-5">
      <article className="card overflow-hidden">
        <div className="relative bg-ink px-5 pb-16 pt-6 text-white sm:px-8">
          <svg viewBox="0 0 600 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[-1px] h-10 w-full" aria-hidden="true">
            <path d="M0 62C120 20 210 98 330 62 440 30 520 84 600 50V120H0Z" fill="#ffc53d" />
            <path d="M0 74C120 32 210 110 330 74 440 42 520 96 600 62V120H0Z" fill="#02ae3e" />
            <path d="M0 88C120 46 210 124 330 88 440 56 520 110 600 76V120H0Z" fill="#fff" />
          </svg>
          <h2 className="text-[clamp(1.6rem,1.2rem+1.6vw,2.4rem)] font-bold tracking-tight">Hello, {first}!</h2>
          <p className="mt-1 text-white/75">{ready ? "Your certificates and ID card are ready." : state === "active" ? `${left} ${left === 1 ? "step" : "steps"} to your certificates.` : STATUS_LABEL[state]}</p>
        </div>
        <div className="flex flex-wrap items-end gap-5 px-5 pb-6 sm:px-8">
          <button type="button" onClick={() => go("profile")} className="relative -mt-10 h-28 w-28 shrink-0 overflow-hidden rounded-full border-[5px] border-white bg-mist shadow-[var(--shadow-card)] ring-2 ring-go" title={photo ? "Change photo" : "Add your photo"}>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-3xl font-semibold text-slate5">{initials(p.full_name)}</span>
            )}
          </button>
          <div className="min-w-0 flex-1 basis-60 pt-3">
            <p className="text-xl font-semibold">{p.full_name}</p>
            <p className="text-ink2">{[p.study_year, p.organisation].filter(Boolean).join(", ")}</p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full bg-[#fff1cc] px-2.5 py-0.5 font-semibold text-[#6b4a00]">School Student</span>
              {m?.member_no && <span className="readout font-medium">{m.member_no}</span>}
              {m?.ends_on && state === "active" && <span className="text-ink2">valid until {shortDate(m.ends_on)}</span>}
            </p>
          </div>
        </div>
      </article>

      {state === "expired" && <Note tone="warn">Your membership ended on {shortDate(m.ends_on)}. It is free to continue: ask your teacher or write to GRAAS from Help.</Note>}
      {state === "suspended" && <Note tone="bad">Your membership is paused. Ask your teacher or write to GRAAS from Help.</Note>}

      {lab && state === "active" && <LabCard lab={lab} uid={p.id} go={go} />}

      {left > 0 && state === "active" && (
        <section className="card p-5 sm:p-7">
          <h3 className="h-card">Finish these to get your certificates</h3>
          <ul className="mt-4 grid gap-3 md:grid-cols-3">
            {steps.map((x) => (
              <li key={x.t}>
                <button type="button" disabled={x.done} onClick={() => (x.tab === "pledge" ? document.getElementById("take-pledge")?.scrollIntoView({ behavior: "smooth", block: "start" }) : go(x.tab))} className={`flex h-full w-full items-start gap-3 rounded-2xl border px-4 py-4 text-left transition-colors ${x.done ? "border-transparent bg-go-soft" : "border-line hover:border-ink"}`}>
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${x.done ? "bg-go text-white" : "border-2 border-slate3"}`} aria-hidden="true">
                    {x.done && <Icon name="check" size={14} strokeWidth={2.8} />}
                  </span>
                  <span>
                    <span className="block font-semibold">{x.t}</span>
                    <span className="block text-sm text-ink2">{x.d}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { icon: "certificate", t: "My ID card and certificates", d: ready ? "Open, print or save them as PDF." : "Ready as soon as the steps above are done.", tab: "certificates" },
          { icon: "trophy", t: "Events and competitions", d: "Join sessions, workshops and robot challenges.", tab: "events" },
        ].map((x) => (
          <button key={x.t} type="button" onClick={() => go(x.tab)} className="card card-lift flex items-start gap-4 p-5 text-left sm:p-6">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-go-soft text-go-deep">
              <Icon name={x.icon} size={24} />
            </span>
            <span>
              <span className="block text-lg font-semibold">{x.t}</span>
              <span className="block text-ink2">{x.d}</span>
            </span>
          </button>
        ))}
      </div>

      {a.chapter_member && (
        <p className="card p-5 text-ink2">
          Your chapter is <b className="font-semibold text-ink">{a.chapter_member.label}</b>
          {a.chapter_member.head ? `, led by ${a.chapter_member.head}` : ""}.
        </p>
      )}
    </div>
  );
}

/** The short details form: only what the ID card and certificates need. */
export function SchoolDetails({ a, reload, photo, emailBox }: { a: any; reload: (msg?: string) => void; photo: React.ReactNode; emailBox: React.ReactNode }) {
  const p = a.profile;
  const { c: fixed, reload: again } = useFixed();
  const [msg, setMsg] = useState<Msg>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dob, setDob] = useState<string>(p.dob ?? "");
  const course = (a.options?.courses ?? []).find((c: any) => isSchoolCourse(c.name));
  const years: string[] = course?.years ?? Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`);
  const minor = isMinor(p.dob || dob, a.today) || (!p.dob && !dob);
  const inv = (f: string) => (bad === f ? { "aria-invalid": true as const } : {});
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget).entries());
    setBusy(true);
    setMsg(null);
    const { data, error } = await sb().rpc("member_update_profile", { p: { ...f, course: course?.name ?? p.course, guardian_phone: normPhone(String(f.guardian_phone ?? p.guardian_phone ?? "")) } });
    setBusy(false);
    setBad(data?.field ?? null);
    if (error) return setMsg({ tone: "bad", text: "Could not save just now. Check your internet and try again." });
    if (!data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "Could not save." });
    setMsg({ tone: "good", text: "Saved." });
    reload();
    again();
  }
  // Once the school's chapter is approved the student is a member, so the name and the other certificate details are fixed.
  const lock = (fixed?.level ?? 0) > 0;
  const nameInput = (
    <label className={`${lbl} sm:col-span-2`}>
      Full name, as it should appear on the certificate
      <input name="full_name" className="field" defaultValue={p.full_name ?? ""} maxLength={80} required {...inv("full_name")} />
    </label>
  );
  const genderInput = (
    <label className={lbl}>
      Gender
      <select name="gender" className="field" defaultValue={p.gender ?? ""} required {...inv("gender")}>
        <option value="" disabled>
          Choose
        </option>
        {(a.options?.genders ?? []).map((g: string) => (
          <option key={g}>{g}</option>
        ))}
      </select>
    </label>
  );
  const guardianInputs = (
    <>
      <label className={lbl}>
        Parent or guardian&apos;s name
        <input name="guardian_name" className="field bg-white" defaultValue={p.guardian_name ?? ""} maxLength={80} required {...inv("guardian_name")} />
      </label>
      <label className={lbl}>
        Their mobile number
        <input name="guardian_phone" className="field bg-white" type="tel" inputMode="numeric" defaultValue={p.guardian_phone ?? ""} maxLength={20} required {...inv("guardian_phone")} />
      </label>
    </>
  );
  if (!fixed) return <Loader size="card" label="My details" />;
  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="grid content-start gap-5">
        {photo}
        {lock && (
          <div className="card p-6 sm:p-8">
            <FixedDetails
              kind="details"
              userId={p.id}
              title="My approved details"
              hint="For example: my name is spelled differently on my school record"
              rows={[
                ["Full name", p.full_name],
                ["Date of birth", p.dob && shortDate(p.dob)],
                ["School", p.organisation],
                ["Gender", p.gender],
                ["Parent or guardian", p.guardian_name],
                ["Their mobile number", p.guardian_phone && phoneText(p.guardian_phone)],
              ]}
            >
              {nameInput}
              {p.dob && (
                <label className={lbl}>
                  Date of birth
                  <input name="dob" type="date" className="field" defaultValue={p.dob} min="1990-01-01" max={a.today} />
                </label>
              )}
              {p.gender && genderInput}
              {p.guardian_name && guardianInputs}
            </FixedDetails>
          </div>
        )}
        <form onSubmit={save} className="card grid content-start gap-4 p-6 sm:p-8" noValidate>
          <h2 className="h-card !text-2xl">{lock ? "My class and city" : "My details"}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {!lock && nameInput}
            <label className={lbl}>
              Class
              <select name="study_year" className="field" defaultValue={years.includes(p.study_year) ? p.study_year : ""} required {...inv("study_year")}>
                <option value="" disabled>
                  Choose the class
                </option>
                {years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
            {(!lock || !p.gender) && genderInput}
            {(!lock || (!p.organisation && !p.chapter_id)) && (
              <label className={`${lbl} sm:col-span-2`}>
                School
                {p.chapter_id ? <input className="field bg-mist" value={p.organisation ?? ""} readOnly /> : <input name="organisation" className="field" defaultValue={p.organisation ?? ""} maxLength={120} required {...inv("organisation")} />}
              </label>
            )}
            <label className={lbl}>
              City, town or village
              <input name="city" className="field" defaultValue={p.city ?? ""} maxLength={80} required {...inv("city")} />
            </label>
            {(!lock || !p.dob) && (
              <label className={lbl}>
                Date of birth
                {p.dob ? (
                  <input className="field bg-mist" value={shortDate(p.dob)} readOnly />
                ) : (
                  <input name="dob" type="date" className="field" value={dob} min="1990-01-01" max={a.today} onChange={(e) => setDob(e.target.value)} required {...inv("dob")} />
                )}
              </label>
            )}
          </div>
          {minor && (!lock || !p.guardian_name || !p.guardian_phone) && <div className="grid gap-4 rounded-2xl bg-mist p-4 sm:grid-cols-2 sm:p-5">{guardianInputs}</div>}
          <div className="flex flex-wrap items-center gap-4">
            <button className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Save details"}
            </button>
            {msg && <Note tone={msg.tone}>{msg.text}</Note>}
          </div>
          {!lock && <p className="text-sm text-ink2">Check the spelling before you save. After approval, only GRAAS can change it.</p>}
        </form>
      </div>
      <div className="grid content-start gap-5">
        <div className="card grid content-start gap-2 p-6 sm:p-8">
          <h2 className="h-card !text-2xl">{p.login_id ? "My user ID" : "My sign-in email"}</h2>
          <p className="readout break-all rounded-xl bg-mist px-4 py-3 text-lg font-medium">{loginOf(p)}</p>
          {p.login_id ? <p className="text-sm text-ink2">Sign in at graas.org.in with this user ID and your password. Forgot the password? Your teacher can give you a new login slip{p.contact_email ? ", or use Forgot password" : ""}.</p> : emailBox}
        </div>
        <SchoolPassword />
      </div>
    </div>
  );
}

function SchoolPassword() {
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  async function change(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const a1 = String(f.get("new_password"));
    if (a1.length < 8) return setMsg({ tone: "bad", text: "Use at least 8 characters for the new password." });
    if (a1 !== String(f.get("new_password2"))) return setMsg({ tone: "bad", text: "The two new passwords do not match." });
    setBusy(true);
    const r = await portal("change_password", { current: String(f.get("current_password")), password: a1 });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "bad", text: r.error ?? "Could not change the password." });
    form.reset();
    setMsg({ tone: "good", text: "Password changed." });
  }
  return (
    <form onSubmit={change} className="card grid content-start gap-4 p-6 sm:p-8">
      <h2 className="h-card !text-2xl">Change password</h2>
      {(
        [
          ["current_password", "Current password", "current-password"],
          ["new_password", "New password", "new-password"],
          ["new_password2", "Type the new password again", "new-password"],
        ] as const
      ).map(([name, label, ac]) => (
        <label key={name} className={lbl}>
          {label}
          <PasswordInput name={name} autoComplete={ac} maxLength={72} required />
        </label>
      ))}
      <button className="btn btn-ghost justify-self-start" disabled={busy}>
        {busy ? "Changing…" : "Change password"}
      </button>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
    </form>
  );
}

