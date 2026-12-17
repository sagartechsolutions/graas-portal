"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Loader from "@/components/site/Loader";
import { shortDate } from "@/lib/money";
import { renderEmail } from "../../../supabase/functions/_shared/messaging";
import { Badge, Msg, Stat, downloadCsv, lbl, sb, small, type Tone } from "./shared";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const KINDS: [string, string][] = [
  ["college", "Weekly email: college student"],
  ["professional", "Weekly email: professional"],
  ["school", "Weekly email: school student"],
  ["org", "Weekly email: institution or company"],
  ["chapter", "Weekly email: chapter coordinator"],
  ["reminder1", "Profile reminder 1, the day after joining"],
  ["reminder2", "Profile reminder 2, 3 days later"],
  ["reminder3", "Profile reminder 3, 7 days later"],
  ["reminder4", "Profile reminder 4, 14 days later (last)"],
];

/** The email exactly as it is sent, drawn by the same code as the sender. */
function Preview({ kind, note }: { kind: string; note: string }) {
  const [d, setD] = useState<any>(null);
  const [h, setH] = useState(640);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    let live = true;
    sb()
      .rpc("staff_engage_preview", { p_kind: kind })
      .then(({ data }) => live && setD(data ?? { ok: false }));
    return () => {
      live = false;
    };
  }, [kind]);
  const mail = useMemo(() => {
    if (!d?.ok || !d.template) return null;
    const digest = (d.vars.digest ?? []).filter((x: any) => x.type !== "note");
    if (note.trim() && d.event !== "profile_reminder") digest.unshift({ type: "note", text: note.trim() });
    return renderEmail({ email: {}, whatsapp: {}, templates: [] } as any, d.template, { ...d.vars, digest });
  }, [d, note]);
  if (!d) return <Loader size="card" />;
  if (!mail) return <Msg tone="bad">{d.error ?? "This preview could not be loaded."}</Msg>;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <p className="border-b border-line bg-mist px-4 py-2.5 text-sm">
        <span className="text-ink2">Subject: </span>
        <strong>{mail.subject}</strong>
      </p>
      <iframe
        ref={frame}
        title="Email preview"
        sandbox="allow-same-origin"
        srcDoc={mail.html}
        className="block w-full"
        style={{ height: h }}
        onLoad={() => setH(Math.max(320, (frame.current?.contentDocument?.documentElement.scrollHeight ?? 640) + 4))}
      />
    </div>
  );
}

export function Weekly({ onOpen }: { onOpen?: (id: string) => void }) {
  const [d, setD] = useState<any>(null);
  const [f, setF] = useState<{ weekly: boolean; reminders: boolean; day: number; note: string; daily_limit: string } | null>(null);
  const [kind, setKind] = useState("college");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const [all, setAll] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await sb().rpc("staff_engage");
    const r = error ? { ok: false, error: error.message } : data;
    setD(r);
    if (r?.ok) setF({ weekly: !!r.settings.weekly, reminders: !!r.settings.reminders, day: Number(r.settings.day) || 1, note: r.settings.note ?? "", daily_limit: String(r.settings.daily_limit ?? 300) });
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (!d) return <Loader size="card" />;
  if (!d.ok || !f) return <Msg tone="bad">{d.error ?? "This could not be loaded."}</Msg>;
  const can = !!d.can_edit;
  const people: any[] = d.people ?? [];
  const open = people.filter((p) => !p.done);
  const getters = people.filter((p) => p.news).length;
  const shown = all ? people : open;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f) return;
    setBusy(true);
    setMsg(null);
    const { data, error } = await sb().rpc("staff_engage_save", { p: { ...f, daily_limit: Number(f.daily_limit) || 0 } });
    setBusy(false);
    if (error || !data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "This could not be saved." });
    setMsg({ tone: "good", text: "Saved." });
    load();
  }
  async function sample() {
    setBusy(true);
    setMsg(null);
    const { data, error } = await sb().rpc("staff_engage_sample", { p_kind: kind });
    setBusy(false);
    setMsg(error || !data?.ok ? { tone: "bad", text: data?.error ?? "The sample could not be sent." } : { tone: "good", text: `Sent to ${data.to}. It arrives in a minute or two, with "(sample)" in the subject.` });
  }

  return (
    <div className="grid max-w-6xl gap-6">
      <p className="max-w-3xl text-ink2">
        Every active member gets one email a week, and every chapter coordinator gets one about their chapter. Each is made for that person from what is on the website. Members whose profile is not complete also get up to four reminders, and these stop by themselves.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Next weekly email" value={d.settings.weekly ? shortDate(d.next_weekly) : "Off"} note={d.settings.weekly ? `${DAYS[(Number(d.settings.day) || 1) - 1]}, 10:00 am` : "Switch it on below"} tone={d.settings.weekly ? "good" : "warn"} />
        <Stat label="Goes to" value={getters + Number(d.chapters ?? 0)} note={`${getters} members, ${d.chapters} ${Number(d.chapters) === 1 ? "coordinator" : "coordinators"}`} />
        <Stat label="Complete profiles" value={`${people.length - open.length} of ${people.length}`} note={open.length ? `${open.length} still to finish` : "Everyone is done"} tone={open.length ? "warn" : "good"} />
        <Stat label="Last weekly email" value={d.last ? d.last.sent : "None yet"} note={d.last ? `${shortDate(d.last.at)}${d.last.waiting ? `, ${d.last.waiting} waiting` : ""}${d.last.failed ? `, ${d.last.failed} failed` : ""}` : undefined} tone={d.last?.failed ? "bad" : "good"} />
      </div>
      {!d.email_on && <Msg tone="warn">Email sending is off, so none of these go out. Switch it on under Email and WhatsApp.</Msg>}
      {d.waiting > 0 && d.room === 0 && <Msg tone="warn">{d.waiting} emails are waiting for tomorrow, because today&apos;s share of the daily limit is used. Codes and receipts still go out.</Msg>}
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <form onSubmit={save} className="plate grid gap-5 p-5 sm:p-6">
          <h3 className="text-xl font-semibold">Settings</h3>
          <label className="flex items-start gap-2.5">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#067a2e]" checked={f.weekly} disabled={!can} onChange={(e) => setF({ ...f, weekly: e.target.checked })} />
            <span>
              <span className="font-semibold">Send the weekly email</span>
              <span className="block text-sm text-ink2">To members and chapter coordinators, at 10:00 am India time.</span>
            </span>
          </label>
          <label className={lbl}>
            Day of the week
            <select className="field" value={f.day} disabled={!can} onChange={(e) => setF({ ...f, day: Number(e.target.value) })}>
              {DAYS.map((x, i) => (
                <option key={x} value={i + 1}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <label className={lbl}>
            Your note at the top, if you want one
            <textarea className="field min-h-28" maxLength={600} value={f.note} disabled={!can} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="For example: best wishes for your exams, or a word about an event." />
            <span className="text-sm font-normal text-ink2">Used in the next weekly email only, then cleared. The email goes out without it if this is empty.</span>
          </label>
          <label className="flex items-start gap-2.5 border-t border-line pt-5">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#067a2e]" checked={f.reminders} disabled={!can} onChange={(e) => setF({ ...f, reminders: e.target.checked })} />
            <span>
              <span className="font-semibold">Remind members to complete their profile</span>
              <span className="block text-sm text-ink2">The day after the membership becomes active, then 3, 7 and 14 days later. Never on the same day as the weekly email.</span>
            </span>
          </label>
          <label className={`${lbl} border-t border-line pt-5`}>
            Emails a day your Brevo plan allows
            <input className="field readout max-w-40" inputMode="numeric" value={f.daily_limit} disabled={!can} onChange={(e) => setF({ ...f, daily_limit: e.target.value.replace(/\D/g, "").slice(0, 7) })} />
            <span className="text-sm font-normal text-ink2">300 on the free plan. These emails use at most two thirds of it, so codes and receipts always have room. The rest go out the next day.</span>
          </label>
          {can ? (
            <button className="btn btn-go justify-self-start !min-h-10 !py-2" disabled={busy}>
              Save
            </button>
          ) : (
            <Msg>Only the communications role or a super admin can change these.</Msg>
          )}
        </form>

        <div className="grid gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className={`${lbl} min-w-64 flex-1`}>
              See an email
              <select className="field" value={kind} onChange={(e) => setKind(e.target.value)}>
                {KINDS.map(([id, t]) => (
                  <option key={id} value={id}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn btn-quiet !min-h-11" disabled={busy || !d.email_on} onClick={sample}>
              Send it to me
            </button>
          </div>
          <Preview key={kind} kind={kind} note={f.note} />
          <p className="text-sm text-ink2">Shown with a sample person. The wording around the content can be changed under Email and WhatsApp, Messages and wording.</p>
        </div>
      </div>

      <div className="plate overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h3 className="text-lg font-semibold">{all ? "All active members" : "Profiles still to finish"}</h3>
          <span className="flex flex-wrap gap-2">
            <button type="button" className={small} onClick={() => setAll(!all)}>
              {all ? "Show unfinished only" : "Show everyone"}
            </button>
            <button type="button" className={small} disabled={!shown.length} onClick={() => downloadCsv("graas-profiles", [["Name", "Member number", "Profile %", "Missing", "Reminders sent", "Last reminder"], ...shown.map((p) => [p.name, p.member_no, p.pct, (p.missing ?? []).join("; "), p.sent, p.last ? String(p.last).slice(0, 10) : ""])])}>
              Download list
            </button>
          </span>
        </div>
        {!shown.length ? (
          <p className="p-5 text-ink2">Every active member has a complete profile.</p>
        ) : (
          <ul className="max-h-[36rem] divide-y divide-line overflow-y-auto">
            {shown.map((p) => (
              <li key={p.id} className="grid gap-2 px-5 py-3 md:grid-cols-[minmax(0,1.1fr)_6.5rem_minmax(0,2fr)_12rem] md:items-center">
                <span className="min-w-0">
                  {onOpen ? (
                    <button type="button" className="block max-w-full truncate text-left font-semibold underline decoration-line decoration-2 underline-offset-4 hover:decoration-go" onClick={() => onOpen(p.id)}>
                      {p.name || "No name"}
                    </button>
                  ) : (
                    <span className="block truncate font-semibold">{p.name || "No name"}</span>
                  )}
                  <span className="readout block text-sm text-ink2">{p.member_no}</span>
                </span>
                <span>{p.done ? <Badge tone="good">Complete</Badge> : p.first ? <Badge tone="bad">Not signed in</Badge> : <Badge tone="warn">{p.pct === null ? "Unfinished" : `${p.pct}%`}</Badge>}</span>
                <span className="text-sm text-ink2">
                  {(p.missing ?? []).slice(0, 3).join(" · ")}
                  {(p.missing ?? []).length > 3 ? ` · ${p.missing.length - 3} more` : ""}
                </span>
                <span className="text-sm text-ink2 md:text-right">{!p.news ? "Stopped these emails" : p.sent ? `${p.sent} of 4 reminders, last ${shortDate(p.last)}` : p.done ? "" : "No reminder yet"}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
