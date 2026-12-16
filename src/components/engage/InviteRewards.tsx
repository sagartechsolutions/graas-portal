"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import Loader from "@/components/site/Loader";
import { LEVELS, levelOf } from "@/lib/levels";
import Icon from "@/components/ui/Icon";
import { browserClient } from "@/lib/browser";
import { inviteLink } from "@/lib/invite";
import { shortDate } from "@/lib/money";

const sb = () => browserClient();
const STATE: Record<string, [string, string]> = {
  active: ["Active", "bg-go-soft text-go-deep"],
  payment: ["Payment left", "bg-[#fff6e5] text-[#7a4b00]"],
  checking: ["GRAAS is checking", "bg-[#fff6e5] text-[#7a4b00]"],
  joined: ["Account created", "bg-mist text-ink2"],
  closed: ["Not active", "bg-mist text-ink2"],
};
const KIND: Record<string, { label: string; icon: string }> = { merchandise: { label: "Merchandise", icon: "star" }, gift: { label: "Gift", icon: "sparkle" }, session: { label: "Session pass", icon: "calendar" }, trophy: { label: "Trophy", icon: "trophy" }, certificate: { label: "Certificate", icon: "certificate" }, membership: { label: "Membership", icon: "id" }, experience: { label: "Experience", icon: "people" } };
const LEDGER: Record<string, string> = { invite_active: "Invite became a member", invite_undo: "Invited membership cancelled", invite_chapter: "Invited chapter approved", invite_expert: "Invited expert approved", quiz: "Quiz taken", quiz_merit: "Quiz merit", skill: "Skill Series completed", award: "Award", claim: "Reward requested", claim_back: "Points returned", staff: "From GRAAS" };
const CLAIM: Record<string, string> = { requested: "With GRAAS", approved: "Approved, being prepared", sent: "On its way", completed: "Complete", declined: "Not approved, points returned", cancelled: "Cancelled, points returned" };

/** Invite link, who joined, points and rewards. The same panel works in every login: members, experts, coordinators and staff. */
export default function InviteRewards({ staff = false }: { staff?: boolean }) {
  const [d, setD] = useState<any>(null);
  const [copied, setCopied] = useState("");
  const [pick, setPick] = useState<any>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [all, setAll] = useState(false);
  const load = useCallback(async () => {
    const { data } = await sb().rpc("my_rewards");
    setD(data?.ok ? data : { failed: true });
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  if (!d) return <Loader size="card" label="Invites and rewards" />;
  if (d.failed) return <p className="card p-6 text-ink2">This could not be loaded. Refresh the page to try again.</p>;
  const link = inviteLink(d.code), pts = d.rules ?? {};
  const active = d.invited.filter((x: any) => x.state === "active").length;
  const level = levelOf(active), next = LEVELS.find((l) => active < l.at);
  const text = `I am part of GRAAS, the Global Robotics And Automation Society: robotics sessions, quizzes, certificates and a verified member ID. Join with my invite: ${link}`;
  const copy = async (what: string, v: string) => {
    try {
      await navigator.clipboard.writeText(v);
      setCopied(what);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setCopied("");
    }
  };
  const earn = [
    ["A person joins with your link and pays the membership fee", pts.invite_active],
    ["A person joins with your link on a free membership", pts.invite_free],
    ["A college or school chapter you invited is approved", pts.invite_chapter],
    ["An expert you invited is approved", pts.invite_expert],
    ["You take a GRAAS quiz", pts.quiz],
    ["You earn a Certificate of Merit in a quiz", pts.quiz_merit],
    ["You complete the Skill Series", pts.skill],
  ].filter(([, n]) => Number(n) > 0) as [string, number][];
  const shown = all ? d.invited : d.invited.slice(0, 8);
  return (
    <div className="grid gap-5">
      {msg && <p role="status" className={`rounded-xl px-4 py-3 font-medium ${msg.ok ? "bg-go-soft text-go-deep" : "bg-[#fff1ef] text-[#8f1a11]"}`}>{msg.text}</p>}
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <section className="relative overflow-hidden rounded-[24px] bg-ink p-6 text-white sm:p-8">
          <h2 className="text-[clamp(1.5rem,1.2rem+1.3vw,2.1rem)] font-semibold leading-tight tracking-tight">{staff ? "Your invite link" : "Invite people to GRAAS. Earn points for each one."}</h2>
          <p className="mt-2 max-w-xl text-white/80">{staff ? "Use your own link whenever you bring someone in, so GRAAS can see who came through whom." : "Share your link with classmates, colleagues, your college or a company. You get points when they become active, and you can see each of them below."}</p>
          <p className="readout mt-5 break-all rounded-2xl bg-white/10 px-4 py-3 text-[0.95rem]">{link}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a className="btn btn-light" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>Share on WhatsApp</a>
            <button type="button" className="btn !border-white/30 !bg-transparent text-white ring-1 ring-white/30" onClick={() => copy("link", link)}>{copied === "link" ? "Copied" : "Copy link"}</button>
            <button type="button" className="btn !border-white/30 !bg-transparent text-white ring-1 ring-white/30" onClick={() => copy("code", d.code)}>{copied === "code" ? "Copied" : <>Code <span className="readout">{d.code}</span></>}</button>
          </div>
        </section>
        <section className="card grid content-start gap-4 p-6">
          <div className="grid grid-cols-3 gap-3">
            {[["Points", d.balance], ["Active", active], ["Invited", d.invited.length]].map(([k, v]) => (
              <div key={k as string}>
                <p className="readout text-3xl font-semibold tracking-tight">{v}</p>
                <p className="text-sm text-ink2">{k}</p>
              </div>
            ))}
          </div>
          <div>
            <p className="font-semibold">{level ? `GRAAS ${level}` : "Your first level is one invite away"}</p>
            {next ? (
              <>
                <span className="mt-2 block h-2 overflow-hidden rounded-full bg-mist" aria-hidden="true"><span className="block h-full rounded-full bg-go" style={{ width: `${Math.min(100, (active / next.at) * 100)}%` }} /></span>
                <p className="mt-1.5 text-sm text-ink2">{next.at - active} more active {next.at - active === 1 ? "person" : "people"} to become a GRAAS {next.name}.</p>
              </>
            ) : <p className="text-sm text-ink2">The highest level. Thank you for building GRAAS.</p>}
          </div>
        </section>
      </div>

      <section className="card p-5 sm:p-7">
        <h2 className="h-card !text-xl">People you invited</h2>
        {d.invited.length === 0 ? (
          <p className="mt-2 text-ink2">Nobody yet. When a person joins with your link, their first name and progress appear here.</p>
        ) : (
          <>
            <ul className="mt-3 divide-y divide-line">
              {shown.map((x: any, i: number) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span><b className="font-semibold">{x.name}</b><span className="block text-sm text-ink2">{x.as}, joined {shortDate(x.joined)}</span></span>
                  <span className="flex items-center gap-3">{x.points > 0 && <span className="readout text-sm font-semibold text-go-deep">+{x.points}</span>}<span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATE[x.state][1]}`}>{STATE[x.state][0]}</span></span>
                </li>
              ))}
            </ul>
            {d.invited.length > 8 && <button type="button" className="link mt-2 text-sm" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${d.invited.length}`}</button>}
          </>
        )}
      </section>

      <section className="card p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="h-card !text-xl">Rewards</h2>
            <p className="text-ink2">Use your points here. They have no cash value and cannot be passed on.</p>
          </div>
          <p className="readout text-lg font-semibold">{d.balance} points</p>
        </div>
        {d.items.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-mist p-5 text-ink2">GRAAS is preparing the reward list: merchandise, gifts, session passes, trophies and certificates. Your points keep adding up until then.</p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {d.items.map((r: any) => {
              const can = d.balance >= r.points && r.left !== 0, k = KIND[r.kind] ?? KIND.gift;
              return (
                <li key={r.id} className="flex flex-col gap-3 rounded-2xl border border-line p-4">
                  <span className="flex items-center justify-between gap-2 text-sm text-ink2"><span className="inline-flex items-center gap-2"><Icon name={k.icon} size={18} />{k.label}</span><b className="readout font-semibold text-ink">{r.points}</b></span>
                  <span><b className="block font-semibold">{r.title}</b>{r.description && <span className="text-[0.95rem] text-ink2">{r.description}</span>}</span>
                  <span className="mt-auto grid gap-2">
                    {!can && r.left !== 0 && <span className="block h-1.5 overflow-hidden rounded-full bg-mist" aria-hidden="true"><span className="block h-full rounded-full bg-go" style={{ width: `${Math.min(100, (Math.max(0, d.balance) / r.points) * 100)}%` }} /></span>}
                    <button type="button" className={`btn !min-h-10 ${can ? "btn-primary" : "btn-ghost"}`} disabled={!can} onClick={() => { setPick(r); setMsg(null); }}>{r.left === 0 ? "Out of stock" : can ? "Get this" : `${r.points - d.balance} more points`}</button>
                    {r.left > 0 && r.left <= 10 && <span className="text-sm text-ink2">{r.left} left</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {pick && <Claim item={pick} young={d.young} onClose={() => setPick(null)} onDone={(ref) => { setPick(null); setMsg({ ok: true, text: `Request ${ref} is with GRAAS. You can follow it below.` }); load(); }} />}
        {d.claims.length > 0 && (
          <div className="mt-6">
            <h3 className="font-semibold">Your requests</h3>
            <ul className="mt-2 divide-y divide-line">
              {d.claims.map((c: any) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span><b className="font-semibold">{c.title}</b><span className="block text-sm text-ink2"><span className="readout">{c.ref}</span>, {shortDate(c.created_at)}, {c.points} points</span>{c.note && <span className="block text-sm">{c.note}</span>}</span>
                  <span className="flex items-center gap-3 text-sm">
                    <span className="font-medium">{CLAIM[c.status]}</span>
                    {c.status === "requested" && <button type="button" className="link" onClick={async () => { const { data } = await sb().rpc("reward_claim_cancel", { p_id: c.id }); setMsg(data?.ok ? { ok: true, text: "Cancelled. Your points are back." } : { ok: false, text: data?.error ?? "Could not cancel." }); load(); }}>Cancel</button>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5 sm:p-7">
          <h2 className="h-card !text-xl">How to earn points</h2>
          <ul className="mt-3 divide-y divide-line">
            {earn.map(([t, n]) => <li key={t} className="flex items-baseline justify-between gap-4 py-2.5"><span>{t}</span><b className="readout font-semibold">{n}</b></li>)}
          </ul>
        </section>
        <section className="card p-5 sm:p-7">
          <h2 className="h-card !text-xl">Points history</h2>
          {d.ledger.length === 0 ? <p className="mt-2 text-ink2">Your points will be listed here.</p> : (
            <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto pr-1">
              {d.ledger.map((l: any, i: number) => <li key={i} className="flex items-baseline justify-between gap-4 py-2.5"><span>{LEDGER[l.kind] ?? "Points"}{l.note ? `: ${l.note}` : ""}<span className="block text-sm text-ink2">{shortDate(l.created_at)}</span></span><b className={`readout font-semibold ${l.points > 0 ? "text-go-deep" : ""}`}>{l.points > 0 ? "+" : "−"}{Math.abs(l.points)}</b></li>)}
            </ul>
          )}
          <AddCode onDone={load} />
        </section>
      </div>
    </div>
  );
}

function Claim({ item, young, onClose, onDone }: { item: any; young: boolean; onClose: () => void; onDone: (ref: string) => void }) {
  const [f, setF] = useState<Record<string, string>>({});
  const [err, setErr] = useState<{ field?: string; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const inp = (k: string, label: string, p: any = {}) => (
    <label className="grid gap-1.5 text-[0.95rem] font-medium">{label}<input className="field" value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={err?.field === k || undefined} {...p} /></label>
  );
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await sb().rpc("reward_claim", { p_item: item.id, p: f });
    setBusy(false);
    if (error || !data?.ok) return setErr({ field: data?.field, error: data?.error ?? "Could not send the request." });
    onDone(data.ref);
  }
  return (
    <form onSubmit={save} className="mt-4 grid gap-4 rounded-2xl bg-mist p-5" noValidate>
      <p><b className="font-semibold">{item.title}</b> for {item.points} points</p>
      {item.needs_address && (
        <>
          {young && <p className="text-sm text-ink2">Ask a parent or your teacher first. Use your school&apos;s or parent&apos;s address and mobile number.</p>}
          <div className="grid gap-4 sm:grid-cols-2">{inp("name", "Name on the parcel", { maxLength: 100 })}{inp("phone", "Mobile number", { maxLength: 20, inputMode: "tel" })}</div>
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">{inp("address", "Full address", { maxLength: 400 })}{inp("pincode", "PIN or postal code", { maxLength: 12 })}</div>
        </>
      )}
      {inp("note", "Anything GRAAS should know, such as size or session (optional)", { maxLength: 300 })}
      {err && <p role="alert" className="font-medium text-[#8f1a11]">{err.error}</p>}
      <div className="flex flex-wrap gap-3"><button className="btn btn-primary !min-h-11" disabled={busy}>{busy ? "Sending…" : `Use ${item.points} points`}</button><button type="button" className="btn btn-ghost !min-h-11" onClick={onClose}>Not now</button></div>
    </form>
  );
}

function AddCode({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  if (!open) return <button type="button" className="link mt-4 text-sm" onClick={() => setOpen(true)}>Did someone invite you? Add their code</button>;
  return (
    <form className="mt-4 flex flex-wrap items-center gap-3" onSubmit={async (e) => { e.preventDefault(); const { data } = await sb().rpc("claim_referral", { p_code: code }); setMsg(data?.ok ? `Thank you. ${data.by} is recorded as the person who invited you.` : data?.error ?? "Could not add the code."); if (data?.ok) onDone(); }}>
      <input className="field readout w-44 uppercase" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} aria-label="Invite code" placeholder="Invite code" />
      <button className="btn btn-ghost !min-h-11" disabled={!code.trim()}>Add</button>
      {msg && <p role="status" className="w-full text-sm font-medium">{msg}</p>}
    </form>
  );
}
