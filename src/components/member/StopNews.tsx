"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { realClient } from "@/lib/browser";
import Loader from "@/components/site/Loader";
import { Alert } from "./Verify";

type State = { ok: boolean; on?: boolean; email?: string; error?: string };

/** Opened from the link at the foot of the weekly email, news and reminders. No sign-in needed. Nothing changes until the
 *  person presses the button, because some email apps open links by themselves to check them. */
export default function StopNews() {
  const t = useSearchParams().get("t") ?? "";
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);

  async function call(on: boolean | null) {
    const { data, error } = await realClient().rpc("news_stop", { p_token: t, p_on: on });
    return (error ? { ok: false, error: "This could not be done just now. Please try again in a minute." } : data) as State;
  }
  useEffect(() => {
    let live = true;
    realClient()
      .rpc("news_stop", { p_token: t, p_on: null })
      .then(({ data, error }) => live && setS(error ? { ok: false, error: "This page could not be loaded. Please try again in a minute." } : (data as State)));
    return () => {
      live = false;
    };
  }, [t]);

  async function set(on: boolean) {
    setBusy(true);
    const r = await call(on);
    setBusy(false);
    setS(r);
    setChanged(r.ok);
  }

  if (!s) return <Loader />;
  return (
    <section className="bg-mist">
      <div className="mx-auto w-full max-w-xl px-5 py-10 sm:py-16">
        <h1 className="h-section">{s.ok && !s.on ? "These emails are stopped" : "Weekly email, news and reminders"}</h1>
        <div className="card mt-7 grid gap-5 p-6 sm:p-8">
          {!s.ok ? (
            <>
              <Alert tone="bad">{s.error ?? "This link does not work."}</Alert>
              <Link href="/account?tab=profile" className="btn btn-primary justify-self-start">
                Open my email settings
              </Link>
            </>
          ) : s.on ? (
            <>
              {changed && <Alert tone="good">These emails are on again.</Alert>}
              <p>
                <strong>{s.email}</strong> gets one short email a week, invitations to events, GRAAS news, and a reminder or two until the profile is complete.
              </p>
              <p className="text-ink2">If you stop them, you still get codes, receipts and notices about your own account.</p>
              <button type="button" className="btn btn-primary justify-self-start" disabled={busy} onClick={() => set(false)}>
                {busy ? "Stopping…" : "Stop these emails"}
              </button>
            </>
          ) : (
            <>
              <p>
                <strong>{s.email}</strong> no longer gets the weekly email, invitations, news or profile reminders. Codes, receipts and notices about your own account still arrive.
              </p>
              <button type="button" className="btn btn-ghost justify-self-start" disabled={busy} onClick={() => set(true)}>
                {busy ? "Saving…" : "Start them again"}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
