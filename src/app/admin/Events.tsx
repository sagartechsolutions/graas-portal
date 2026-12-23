"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { phoneText } from "@/lib/format";
import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EV_STATUS, EventBody, fmtWhen, priceLine } from "@/components/events/EvBits";
import EventForm from "@/components/events/EventForm";
import { Registrations } from "@/components/events/HostEvents";
import { inr } from "@/lib/money";
import { ExpertReview } from "./ExpertReview";
import { Badge, Msg, navParams, refreshSite, sb, small, type Tone } from "./shared";
import Loader from "@/components/site/Loader";
import EventPromo from "./EventPromo";
import { useRefresh, chatTime } from "@/components/engage/ExpertChat";
import { SortBox, SortTh, useSort, type SortCol } from "@/components/ui/Sort";

const TONE: Record<string, Tone> = { pending: "warn", awaiting_fee: "warn", approved: "good", rejected: "bad", paused: "plain", cancelled: "bad", completed: "plain", removed: "bad", draft: "plain" };
const HOST: Record<string, string> = { graas: "GRAAS", chapter: "Chapter", expert: "Expert" };

const EVENT_SORT: SortCol<any>[] = [
  { key: "when", label: "Date", type: "date", get: (e) => e.starts_at, asc: "Date, earliest first", desc: "Date, latest first" },
  { key: "title", label: "Event", get: (e) => e.title },
  { key: "host", label: "Host", get: (e) => e.host?.name },
  { key: "fee", label: "Fee", type: "number", get: (e) => Math.max(Number(e.price_public_paise ?? 0), Number(e.price_member_paise ?? 0)) },
  { key: "registered", label: "Registered", type: "number", get: (e) => Number(e.registered ?? 0) },
  { key: "status", label: "Status", get: (e) => EV_STATUS[e.status]?.label },
];
/** What an expert row is waiting for, most urgent first. */
const urgency = (x: any) => (x.chat?.needs_reply ? 0 : x.status === "pending" ? 1 : 2);
const EXPERT_SORT: SortCol<any>[] = [
  { key: "todo", label: "Needs GRAAS", type: "number", only: "asc", get: urgency, asc: "Needs a reply first" },
  { key: "message", label: "Last message", type: "date", get: (x) => x.chat?.at },
  { key: "applied", label: "Applied", type: "date", get: (x) => x.created_at },
  { key: "name", label: "Name", get: (x) => x.full_name },
  { key: "status", label: "Status", get: (x) => x.status },
  { key: "sessions", label: "Sessions", type: "number", get: (x) => Number(x.sessions ?? 0) },
];
const gross = (e: any) => Number(e.gross_paise ?? 0);
const PAY_SORT: SortCol<any>[] = [
  { key: "when", label: "Session date", type: "date", get: (e) => e.starts_at },
  { key: "due", label: "Payout", type: "number", only: "asc", get: (e) => (e.payout ? 1 : 0), asc: "Not paid yet first" },
  { key: "host", label: "Expert", get: (e) => e.host?.name },
  { key: "title", label: "Session", get: (e) => e.title },
  { key: "sales", label: "Ticket sales", type: "number", get: gross },
];

/** Events, experts and expert payouts. */
export function Events({ session, role }: { session: Session; role: string }) {
  const [d, setD] = useState<any>(null);
  const [view, setView] = useState<"events" | "experts" | "payouts">(() => (navParams("events").view === "experts" ? "experts" : "events"));
  // A link from Follow-ups opens one expert application straight away.
  const [review, setReview] = useState<string | null>(() => (/^[0-9a-f-]{36}$/.test(navParams("events").open ?? "") ? navParams("events").open : null));
  const [filter, setFilter] = useState("pending");
  const [open, setOpen] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [regs, setRegs] = useState<any>(null);
  const [note, setNote] = useState("");
  const [model, setModel] = useState<{ m: string; pct: string; fee: string }>({ m: "ticket_share", pct: "20", fee: "1000" });
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const sortEvents = useSort("events", EVENT_SORT, "when:desc");
  const sortExperts = useSort("experts", EXPERT_SORT, "todo:asc");
  const sortPay = useSort("payouts", PAY_SORT, "when:desc");
  const isEvents = role === "super_admin" || role === "event_manager";
  const isFinance = role === "super_admin" || role === "finance";
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc("staff_events");
    // A refresh that fails leaves the list as it was.
    setD((old: any) => (error && old ? old : (data ?? { events: [], experts: [] })));
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  // New messages from experts show up while this page is open.
  useRefresh(load, 60000);
  // The open conversation is part of the address: a refresh stays on it, and the Back button returns to the list.
  const show = useCallback((id: string | null) => {
    window.history.pushState(null, "", `/admin?tab=events&view=experts${id ? `&open=${id}` : ""}`);
    setView("experts");
    setReview(id);
    window.scrollTo({ top: 0 });
  }, []);
  const events: any[] = useMemo(() => d?.events ?? [], [d]);
  const shown = events.filter((e) => filter === "all" || e.status === filter);
  const paid = (e: any) => e.host_type === "expert" && (e.price_member_paise > 0 || e.price_public_paise > 0 || e.money?.model === "listing_fee");

  async function act(e: any, action: string) {
    const args: any = { p_id: e.id, p_action: action, p_note: note || null, p_model: null, p_fee_pct: null, p_listing_inr: null };
    if (action === "approve" && paid(e)) {
      args.p_model = model.m;
      if (model.m === "ticket_share") args.p_fee_pct = Number(model.pct);
      else args.p_listing_inr = Number(model.fee);
    }
    const { data } = await sb().rpc("staff_event_action", args);
    if (!data?.ok) return setMsg({ tone: "bad", text: data?.error ?? "Could not do that." });
    setMsg({ tone: "good", text: `${e.title}: ${EV_STATUS[data.status]?.label ?? data.status}.${action === "approve" && data.status === "approved" ? " Members have not been emailed. Open the event and use Tell members when you are ready." : ""}` });
    setOpen(null);
    setNote("");
    await refreshSite(session);
    load();
  }
  async function payout(e: any, ref: string, on: string) {
    const { data } = await sb().rpc("staff_record_payout", { p_event: e.id, p_reference: ref, p_paid_on: on || null });
    setMsg(data?.ok ? { tone: "good", text: `Payout of ${inr(data.net_paise)} recorded for ${e.title}.` } : { tone: "bad", text: data?.error ?? "Could not record." });
    load();
  }

  if (form)
    return (
      <EventForm
        mode="staff"
        initial={form === "new" ? undefined : form}
        onCancel={() => setForm(null)}
        onDone={async (m) => {
          setForm(null);
          setMsg({ tone: "good", text: m });
          await refreshSite(session);
          load();
        }}
      />
    );
  if (review) return <ExpertReview id={review} onBack={() => { show(null); load(); }} onChanged={load} />;
  const pendingExperts = (d?.experts ?? []).filter((x: any) => x.status === "pending").length;
  const replies = (d?.experts ?? []).filter((x: any) => x.chat?.needs_reply).length;
  const share = events.filter((e) => e.host_type === "expert" && e.money?.model === "ticket_share" && ["approved", "completed", "paused"].includes(e.status));
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full bg-white p-1 shadow-[var(--shadow-card)]">
          {(
            [
              ["events", `Events (${events.length})`],
              ["experts", `Experts${replies ? ` · ${replies} to answer` : pendingExperts ? ` · ${pendingExperts} new` : ""}`],
              ["payouts", "Expert payouts"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setView(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${view === k ? "bg-ink text-white" : "text-ink2"}`}>
              {l}
            </button>
          ))}
        </div>
        {isEvents && view === "events" && (
          <button type="button" className="btn btn-go !min-h-10 !py-2" onClick={() => setForm("new")}>
            Create a GRAAS event
          </button>
        )}
      </div>
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      {!d ? (
        <Loader size="card" />
      ) : view === "events" ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {["pending", "awaiting_fee", "approved", "paused", "rejected", "completed", "cancelled", "removed", "all"].map((k) => {
              const n = events.filter((e) => k === "all" || e.status === k).length;
              return (
                <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${filter === k ? "bg-ink text-white" : "bg-white text-ink2 shadow-[var(--shadow-card)]"}`}>
                  {k === "all" ? "All" : EV_STATUS[k]?.label} {n ? `(${n})` : ""}
                </button>
              );
            })}
          </div>
          {shown.length > 1 && <SortBox s={sortEvents} className="justify-self-start" />}
          {shown.length === 0 ? (
            <p className="plate p-6 text-ink2">Nothing here.</p>
          ) : (
            <div className="plate overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-line text-ink2">
                  <tr>
                    {[["title", "Event"], ["host", "Host"], ["when", "When"], ["fee", "Fee"], ["registered", "Registered"], ["status", "Status"]].map(([k, h]) => (
                      <SortTh key={k} s={sortEvents} k={k} className="p-3">
                        {h}
                      </SortTh>
                    ))}
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {sortEvents.apply(shown).map((e) => (
                    <tr key={e.id} className="border-b border-line last:border-0">
                      <td className="p-3">
                        <p className="font-semibold">{e.title}</p>
                        <p className="text-ink2">
                          {e.kind_label} · {e.ref}
                        </p>
                      </td>
                      <td className="p-3">
                        <p className="font-medium">{e.host?.name}</p>
                        <p className="text-ink2">{HOST[e.host_type]}</p>
                      </td>
                      <td className="p-3">{fmtWhen(e)}</td>
                      <td className="p-3">
                        {priceLine(e)}
                        {e.money?.model === "ticket_share" && <span className="block text-ink2">Ticket share {Number(e.money.fee_pct)}%</span>}
                        {e.money?.model === "listing_fee" && <span className="block text-ink2">Listing fee {inr(e.money.listing_fee_paise)}{e.money.listing_paid ? ", paid" : ""}</span>}
                      </td>
                      <td className="readout p-3">
                        {e.registered}
                        {e.attended ? ` / ${e.attended} came` : ""}
                      </td>
                      <td className="p-3">
                        <Badge tone={TONE[e.status]}>{EV_STATUS[e.status]?.label}</Badge>
                      </td>
                      <td className="p-3 text-right">
                        <button type="button" className={small} onClick={() => { setOpen(e); setNote(""); }}>
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : view === "experts" ? (
        (d.experts ?? []).length === 0 ? (
          <p className="plate p-6 text-ink2">No expert applications yet. Experts apply at graas.org.in/studio.</p>
        ) : (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <p className="max-w-3xl text-ink2">Open an application to see the full profile, read and answer the messages, tick your checks and then decide.</p>
              {d.experts.length > 1 && <SortBox s={sortExperts} />}
            </div>
            {sortExperts.apply(d.experts as any[]).map((x) => (
              <div key={x.user_id} className="plate grid gap-2 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold">
                      {x.full_name} <Badge tone={x.status === "approved" ? "good" : x.status === "pending" ? "warn" : "plain"}>{x.status}</Badge>{" "}
                      {x.chat?.needs_reply && <Badge tone="ink">{x.chat.unread ? "New message" : "Reply needed"}</Badge>}
                      {x.chat?.staff && x.status === "pending" && <Badge>Waiting for their answer</Badge>}
                    </p>
                    <p className="text-ink2">{[x.headline, x.organisation, x.designation].filter(Boolean).join(" · ")}</p>
                    <p className="text-sm text-ink2">
                      {x.email} · {x.phone ? phoneText(x.phone) : "no phone"} · {x.sessions} sessions
                      {x.linkedin && (
                        <>
                          {" · "}
                          <a href={x.linkedin} target="_blank" rel="noreferrer" className="font-semibold underline">
                            LinkedIn
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  {isEvents && (
                    <button type="button" className={`btn ${x.chat?.needs_reply || x.status === "pending" ? "btn-go" : "btn-quiet"} !min-h-10 !py-2`} onClick={() => show(x.user_id)}>
                      {x.chat?.needs_reply ? "Read and answer" : x.status === "pending" ? "Review and chat" : "Open"}
                    </button>
                  )}
                </div>
                {x.chat?.text && (
                  <p className="rounded-xl bg-mist px-4 py-2.5 text-[0.95rem]">
                    <span className="block text-xs text-ink2">{x.chat.staff ? "GRAAS wrote" : "They wrote"}, {chatTime(x.chat.at)}</span>
                    <span className="line-clamp-2 [overflow-wrap:anywhere]">{x.chat.text}</span>
                  </p>
                )}
                {x.bio && <p className="line-clamp-4 whitespace-pre-line text-sm">{x.bio}</p>}
                {(x.expertise ?? []).length > 0 && <p className="text-sm text-ink2">Topics: {x.expertise.join(", ")}</p>}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="grid gap-3">
          <p className="max-w-3xl text-ink2">Ticket-share expert sessions. After a session, pay the expert their share by bank transfer or UPI, then record the reference here. The expert sees it in their studio.</p>
          {share.length === 0 ? (
            <p className="plate p-6 text-ink2">No ticket-share sessions yet.</p>
          ) : (
            <>{share.length > 1 && <SortBox s={sortPay} />}
            {sortPay.apply(share).map((e) => <PayoutRow key={e.id} e={e} canPay={isFinance} onPay={payout} />)}</>
          )}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[60] flex justify-end bg-ink/40" onClick={() => setOpen(null)}>
          <div className="h-full w-full max-w-3xl overflow-y-auto bg-white p-6 sm:p-8" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-go-deep">
                  {open.kind_label} · {open.ref} · {HOST[open.host_type]}: {open.host?.name}
                </p>
                <h2 className="text-2xl font-semibold tracking-tight">{open.title}</h2>
                {open.join_link && <p className="text-sm text-ink2">Joining link: {open.join_link}</p>}
              </div>
              <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line text-xl" onClick={() => setOpen(null)} aria-label="Close">
                ×
              </button>
            </div>
            {isEvents && (
              <div className="mt-5 grid gap-3 rounded-2xl bg-mist p-4">
                {paid(open) && !["approved", "cancelled", "completed", "removed"].includes(open.status) && (
                  <fieldset className="grid gap-2">
                    <legend className="text-sm font-semibold">Fee model for this paid expert session</legend>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="radio" name="model" checked={model.m === "ticket_share"} onChange={() => setModel({ ...model, m: "ticket_share" })} />
                      Ticket share: GRAAS sells tickets and keeps
                      <input className="field !min-h-9 w-20 !py-1" type="number" min={0} max={100} value={model.pct} onChange={(e) => setModel({ ...model, pct: e.target.value })} />%
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="radio" name="model" checked={model.m === "listing_fee"} onChange={() => setModel({ ...model, m: "listing_fee" })} />
                      Listing fee: the expert pays ₹
                      <input className="field !min-h-9 w-28 !py-1" type="number" min={1} value={model.fee} onChange={(e) => setModel({ ...model, fee: e.target.value })} />
                      and attendees join free
                    </label>
                  </fieldset>
                )}
                <label className="grid gap-1 text-sm font-semibold">
                  Note (needed to send back or cancel; sent to the host and, for a cancellation, to everyone registered)
                  <textarea className="field min-h-16" value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
                <div className="flex flex-wrap gap-2">
                  {["pending", "rejected", "paused", "draft", "awaiting_fee"].includes(open.status) && (
                    <button type="button" className="btn btn-go !min-h-10 !py-2" onClick={() => act(open, "approve")}>
                      Approve{open.status === "paused" ? "" : " and publish"}
                    </button>
                  )}
                  {["pending", "approved", "paused", "awaiting_fee"].includes(open.status) && (
                    <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => act(open, "reject")}>
                      Send back
                    </button>
                  )}
                  {open.status === "approved" && (
                    <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => act(open, "pause")}>
                      Pause registrations
                    </button>
                  )}
                  {open.status === "paused" && (
                    <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => act(open, "resume")}>
                      Resume
                    </button>
                  )}
                  {["approved", "paused"].includes(open.status) && (
                    <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => act(open, "complete")}>
                      Mark completed
                    </button>
                  )}
                  {["approved", "paused", "awaiting_fee", "pending"].includes(open.status) && (
                    <button type="button" className="btn btn-quiet !min-h-10 !py-2 !text-[#8f1a11]" onClick={() => confirm("Cancel this event? Everyone registered is told, and paid tickets are flagged for refund.") && act(open, "cancel")}>
                      Cancel event
                    </button>
                  )}
                  {open.status !== "removed" ? (
                    <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => confirm("Remove this event from every list?") && act(open, "remove")}>
                      Remove
                    </button>
                  ) : (
                    <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => act(open, "restore")}>
                      Restore for checking
                    </button>
                  )}
                  <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => { setForm(open); setOpen(null); }}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-quiet !min-h-10 !py-2" onClick={() => setRegs(open)}>
                    Registrations ({open.registered})
                  </button>
                </div>
                {open.staff_note && <p className="text-sm text-ink2">Last note: {open.staff_note}</p>}
              </div>
            )}
            {isEvents && open.status === "approved" && !open.past && (
              <div className="mt-5">
                <EventPromo id={open.id} />
              </div>
            )}
            <div className="mt-6">
              <EventBody e={open} />
            </div>
          </div>
        </div>
      )}
      {regs && <Registrations e={regs} staff onClose={() => { setRegs(null); load(); }} />}
    </div>
  );
}

function PayoutRow({ e, canPay, onPay }: { e: any; canPay: boolean; onPay: (e: any, ref: string, on: string) => void }) {
  const [ref, setRef] = useState("");
  const [on, setOn] = useState("");
  const gross = Number(e.gross_paise), fee = Math.round((gross * Number(e.money.fee_pct)) / 100);
  const ended = new Date(e.ends_at ?? e.starts_at).getTime() < Date.now();
  return (
    <div className="plate flex flex-wrap items-center gap-4 p-5">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{e.title}</p>
        <p className="text-sm text-ink2">
          {e.host?.name} · {fmtWhen(e)}
        </p>
        <p className="readout mt-1 text-sm">
          Tickets {inr(gross)} · GRAAS {Number(e.money.fee_pct)}% {inr(fee)} · Expert {inr(gross - fee)}
        </p>
      </div>
      {e.payout ? (
        <Badge tone="good">
          Paid {e.payout.paid_on}, ref. {e.payout.reference}
        </Badge>
      ) : !ended ? (
        <Badge>After the session</Badge>
      ) : canPay ? (
        <span className="flex flex-wrap items-center gap-2">
          <input className="field !min-h-10 w-44 !py-1.5 text-sm" placeholder="Bank or UPI reference" value={ref} onChange={(x) => setRef(x.target.value)} />
          <input className="field !min-h-10 w-40 !py-1.5 text-sm" type="date" value={on} onChange={(x) => setOn(x.target.value)} />
          <button type="button" className="btn btn-go !min-h-10 !py-2" disabled={!ref.trim()} onClick={() => onPay(e, ref, on)}>
            Record payout
          </button>
        </span>
      ) : (
        <Badge tone="warn">Due</Badge>
      )}
    </div>
  );
}
