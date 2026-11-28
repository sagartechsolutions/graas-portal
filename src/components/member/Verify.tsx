"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { browserClient, portal } from "@/lib/browser";

const RESEND_AFTER = 45;

/** Counts down once a second while above zero. */
export function useCountdown(start = 0) {
  const [left, setLeft] = useState(start);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, setLeft] as const;
}

/** One box for a six-digit code. Phones offer the code from the SMS or email keyboard bar. */
export function CodeInput({ value, onChange, invalid, autoFocus, describedBy }: { value: string; onChange: (v: string) => void; invalid?: boolean; autoFocus?: boolean; describedBy?: string }) {
  return (
    <input
      className="field readout w-full max-w-[15rem] !text-center !text-2xl tracking-[0.45em]"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={6}
      value={value}
      autoFocus={autoFocus}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
    />
  );
}

export function Alert({ tone, children }: { tone: "bad" | "good" | "info"; children: React.ReactNode }) {
  const cls = tone === "bad" ? "border border-[#c2261a] bg-[#fff1ef] text-[#8f1a11]" : tone === "good" ? "bg-go-soft text-go-deep" : "bg-mist text-ink";
  return (
    <p role={tone === "bad" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-[0.95rem] font-medium ${cls}`}>
      {children}
    </p>
  );
}

/**
 * Enter a code that was sent for `purpose`, with a button to send a new one.
 * `extra` goes with both calls (for example the new email address when changing email).
 */
export function CodeForm({
  purpose,
  extra = {},
  sent = true,
  submitLabel = "Confirm",
  onDone,
  onCancel,
}: {
  purpose: "verify_email" | "verify_phone" | "change_email";
  extra?: Record<string, unknown>;
  sent?: boolean;
  submitLabel?: string;
  onDone: (r: any) => void;
  onCancel?: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [left, setLeft] = useCountdown(sent ? RESEND_AFTER : 0);

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    // This form can sit inside a bigger form (the profile); its submit must not reach that one.
    e.stopPropagation();
    if (code.length !== 6) return setErr("Enter the 6-digit code.");
    setBusy(true);
    setErr("");
    setNote("");
    const r = await portal("verify_code", { purpose, code, ...extra });
    setBusy(false);
    if (!r.ok) return setErr(r.error ?? "Could not check the code. Please try again.");
    onDone(r);
  }
  async function resend() {
    setErr("");
    setNote("");
    setLeft(RESEND_AFTER);
    const r = await portal("send_code", { purpose, ...extra });
    if (!r.ok) {
      setErr(r.error ?? "Could not send a new code. Please try again.");
      if (!r.wait) setLeft(0);
      return;
    }
    if (r.already) return onDone(r);
    setCode("");
    setNote("A new code is on its way. Codes sent earlier no longer work.");
  }

  return (
    <form onSubmit={confirm} className="grid gap-3" noValidate>
      <label className="grid gap-1.5 text-[0.95rem] font-medium">
        6-digit code
        <CodeInput value={code} onChange={setCode} invalid={!!err} autoFocus describedBy={err ? `${purpose}-err` : undefined} />
      </label>
      {err && (
        <span id={`${purpose}-err`}>
          <Alert tone="bad">{err}</Alert>
        </span>
      )}
      {note && <Alert tone="good">{note}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Checking…" : submitLabel}
        </button>
        <button type="button" className="btn btn-quiet" onClick={resend} disabled={left > 0}>
          {left > 0 ? `Send a new code in ${left}s` : "Send a new code"}
        </button>
        {onCancel && (
          <button type="button" className="link text-[0.95rem]" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/**
 * Sign-up, step 2 of 2: type the emailed code. The account is created only when the code is right, so a wrong
 * or unreachable email never leaves a half-made account. "Change the email" goes back to the form, details kept.
 */
export function SignupCodeCard({
  email,
  minutes = 10,
  create,
  resend,
  changeEmail,
  createLabel = "Create my account",
}: {
  email: string;
  minutes?: number;
  create: (code: string) => Promise<{ ok: boolean; error?: string }>;
  resend: () => Promise<{ ok: boolean; error?: string; wait?: number }>;
  changeEmail: () => void;
  createLabel?: string;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [left, setLeft] = useCountdown(RESEND_AFTER);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (code.length !== 6) return setErr("Enter the 6-digit code.");
    setBusy(true);
    setErr("");
    setNote("");
    const r = await create(code);
    setBusy(false);
    if (!r.ok && r.error) setErr(r.error);
  }
  async function again() {
    setErr("");
    setNote("");
    setLeft(RESEND_AFTER);
    const r = await resend();
    if (!r.ok) {
      setErr(r.error ?? "Could not send a new code. Please try again.");
      if (!r.wait) setLeft(0);
      return;
    }
    setCode("");
    setNote("A new code is on its way. Codes sent earlier no longer work.");
  }

  return (
    <div className="card grid gap-5 p-6 sm:p-8">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-go-deep">
          <span className="dot" aria-hidden="true" />
          Last step: confirm your email
        </p>
        <h2 className="h-card mt-2 !text-2xl">Check your email</h2>
        <p className="mt-2 text-ink2">
          We sent a 6-digit code to <strong className="break-all text-ink">{email}</strong>. It works for {minutes} minutes. If it is not in your inbox, look in Spam or
          Promotions.
        </p>
      </div>
      <Alert tone="info">Your account is created only after you enter this code. Nothing has been saved yet.</Alert>
      <form onSubmit={submit} className="grid gap-3" noValidate>
        <label className="grid gap-1.5 text-[0.95rem] font-medium">
          6-digit code
          <CodeInput value={code} onChange={setCode} invalid={!!err} autoFocus describedBy={err ? "signup-code-err" : undefined} />
        </label>
        {err && (
          <span id="signup-code-err">
            <Alert tone="bad">{err}</Alert>
          </span>
        )}
        {note && <Alert tone="good">{note}</Alert>}
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Creating your account…" : createLabel}
          </button>
          <button type="button" className="btn btn-quiet" onClick={again} disabled={left > 0 || busy}>
            {left > 0 ? `Send a new code in ${left}s` : "Send a new code"}
          </button>
        </div>
      </form>
      <p className="border-t border-line pt-4 text-[0.95rem] text-ink2">
        Wrong email, or cannot open it?{" "}
        <button type="button" className="link font-semibold text-ink" onClick={changeEmail}>
          Change the email
        </button>{" "}
        (your other details stay filled in).
      </p>
    </div>
  );
}

/** Change the sign-in email: a code goes to the new address; once it is entered the email changes and counts as confirmed. */
export function ChangeEmailBox({ onDone, onCancel, intro }: { onDone: (email: string) => void; onCancel: () => void; intro?: string }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function send(e: React.FormEvent) {
    e.preventDefault();
    // Shown inside the profile form in Account: keep this submit from also saving the profile.
    e.stopPropagation();
    setBusy(true);
    setErr("");
    const r = await portal("send_code", { purpose: "change_email", email: email.trim() });
    setBusy(false);
    if (!r.ok && !r.wait) return setErr(r.error ?? "Could not send the code.");
    setSent(true);
  }
  return (
    <div className="grid gap-3 rounded-2xl bg-mist p-4 font-normal">
      {!sent ? (
        <form onSubmit={send} className="grid gap-3" noValidate>
          {intro && <p className="text-[0.95rem] text-ink2">{intro}</p>}
          <label className="grid gap-1.5 text-[0.95rem] font-medium">
            New email address
            <input className="field bg-white" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} autoFocus />
          </label>
          {err && <Alert tone="bad">{err}</Alert>}
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-primary !min-h-10" disabled={busy}>
              {busy ? "Sending…" : "Send code to new email"}
            </button>
            <button type="button" className="link text-sm" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="text-[0.95rem]">
            We sent a code to <strong className="break-all">{email.trim().toLowerCase()}</strong>. Your email changes once you enter it.
          </p>
          <CodeForm
            purpose="change_email"
            extra={{ email: email.trim() }}
            submitLabel="Confirm code"
            onCancel={onCancel}
            onDone={async () => {
              await browserClient().auth.refreshSession();
              onDone(email.trim().toLowerCase());
            }}
          />
        </>
      )}
    </div>
  );
}

/** A card that asks the member to confirm their email or WhatsApp number. Sends the first code on request. */
export function VerifyCard({ kind, target, required, onDone }: { kind: "email" | "phone"; target: string; required?: boolean; onDone: () => void }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [changing, setChanging] = useState(false);
  const purpose = kind === "email" ? "verify_email" : "verify_phone";

  async function send() {
    setBusy(true);
    setErr("");
    const r = await portal("send_code", { purpose });
    setBusy(false);
    if (r.already) return onDone();
    if (!r.ok && !r.wait) return setErr(r.error ?? "Could not send the code. Please try again.");
    setSent(true);
  }

  const title = kind === "email" ? "Confirm your email" : "Confirm your WhatsApp number";
  const why =
    kind === "email"
      ? `We send codes, receipts and membership updates to ${target}. ${required ? "Confirm it before you pay." : "Confirm it so they reach you."}`
      : `Get codes and membership updates on WhatsApp at ${target}. ${required ? "Confirm it before you pay." : "It takes a few seconds."}`;
  return (
    <div className={`card grid gap-4 p-5 sm:p-6 ${required ? "!border-[#e8b45a]" : ""}`}>
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-[0.95rem] text-ink2">{sent ? `We sent a 6-digit code to ${target}. It works for 10 minutes.` : why}</p>
      </div>
      {sent ? (
        <CodeForm purpose={purpose} onDone={() => onDone()} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" onClick={send} disabled={busy}>
            {busy ? "Sending…" : kind === "email" ? "Email me a code" : "Send code on WhatsApp"}
          </button>
          {err && <Alert tone="bad">{err}</Alert>}
        </div>
      )}
      {kind === "email" &&
        (changing ? (
          <ChangeEmailBox intro="Enter an email address you can open. We send a code there; once you type it, this becomes your sign-in email." onDone={() => onDone()} onCancel={() => setChanging(false)} />
        ) : (
          <p className="text-[0.95rem] text-ink2">
            Wrong email, or cannot open it?{" "}
            <button type="button" className="link font-semibold text-ink" onClick={() => setChanging(true)}>
              Change the email
            </button>
          </p>
        ))}
    </div>
  );
}
