"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import InviteRewards from "@/components/engage/InviteRewards";
import { levelOf } from "@/lib/levels";
import Loader from "@/components/site/Loader";
import { SortBox, useSort, type SortCol } from "@/components/ui/Sort";
import { phoneText } from "@/lib/format";
import { shortDate } from "@/lib/money";
import { Badge, Msg, downloadCsv, lbl, refreshSite, sb, small, type Tone } from "./shared";

const KINDS: [string, string][] = [["merchandise", "Merchandise"], ["gift", "Gift"], ["session", "Session pass"], ["trophy", "Physical trophy"], ["certificate", "Certificate"], ["membership", "Membership"], ["experience", "Experience"]];
const RULES: [string, string][] = [["invite_active", "Invited person becomes a paid member"], ["invite_free", "Invited person becomes a free member (school, chapter free seat, given by GRAAS)"], ["invite_chapter", "Invited chapter is approved"], ["invite_expert", "Invited expert is approved"], ["quiz", "Takes a quiz"], ["quiz_merit", "Certificate of Merit in a quiz"], ["skill", "Completes the Skill Series or the Robo Lab (students and professionals)"]];
const CLAIM: Record<string, [string, Tone]> = { requested: ["New", "warn"], approved: ["Approved", "good"], sent: ["Sent", "good"], completed: ["Complete", "plain"], declined: ["Declined", "bad"], cancelled: ["Cancelled", "plain"] };

const INVITER_SORT: SortCol<any>[] = [
  { key: "active", label: "Active people brought", type: "number", get: (p) => Number(p.active) * 10000 + Number(p.invited), asc: "Fewest active people first", desc: "Most active people first" },
  { key: "invited", label: "People invited", type: "number", get: (p) => Number(p.invited), asc: "Invited, fewest first", desc: "Invited, most first" },
  { key: "points", label: "Points", type: "number", get: (p) => Number(p.balance) },
  { key: "name", label: "Name", get: (p) => p.name },
  { key: "latest", label: "Latest person joined", type: "date", get: (p) => p.list?.[0]?.joined, asc: "Latest person joined, oldest first", desc: "Latest person joined, newest first" },
];
const CLAIM_SORT: SortCol<any>[] = [
  { key: "todo", label: "To do", type: "number", only: "asc", get: (c) => ["requested", "approved", "sent"].indexOf(c.status) + (["completed", "declined", "cancelled"].includes(c.status) ? 9 : 0), asc: "New requests first" },
  { key: "date", label: "Asked", type: "date", get: (c) => c.created_at, asc: "Oldest first", desc: "Newest first" },
  { key: "name", label: "Name", get: (c) => c.name },
  { key: "reward", label: "Reward", get: (c) => c.title },
  { key: "points", label: "Points", type: "number", get: (c) => Number(c.points) },
];
const ITEM_SORT: SortCol<any>[] = [
  { key: "order", label: "Order", type: "number", only: "asc", get: () => 0, asc: "In the order members see" },
  { key: "title", label: "Reward", get: (r) => r.title },
  { key: "points", label: "Points", type: "number", first: "asc", get: (r) => Number(r.points) },
  { key: "kind", label: "Kind", get: (r) => KINDS.find((k) => k[0] === r.kind)?.[1] },
  { key: "stock", label: "In stock", type: "number", first: "asc", get: (r) => r.stock },
  { key: "shown", label: "Shown", type: "number", only: "desc", get: (r) => (r.is_published ? 1 : 0), desc: "Shown to members first" },
];

/** Who brought whom, what they earned, what they asked for, and the reward list. */
export function Rewards({ session, role, onAward }: { session: Session; role: string; onAward?: (p: any) => void }) {
  const [d, setD] = useState<any>(null);
  const [tab, setTab] = useState("people");
  const [open, setOpen] = useState<string | null>(null);
  const [item, setItem] = useState<any>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [rules, setRules] = useState<any>(null);
  const [adj, setAdj] = useState<any>(null);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const people = useSort("inviters", INVITER_SORT, "active:desc");
  const claims = useSort("reward-claims", CLAIM_SORT, "todo:asc");
  const items = useSort("reward-items", ITEM_SORT, "order:asc");
  const load = useCallback(async () => {
    const { data } = await sb().rpc("staff_rewards");
    setD(data ?? { ok: false });
    if (data?.ok) setRules({ enabled: data.settings?.enabled !== false, points: Object.fromEntries(RULES.map(([k]) => [k, String(data.settings?.points?.[k] ?? 0)])) });
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const run = async (fn: string, args: any, good: string) => {
    const { data, error } = await sb().rpc(fn, args);
    if (error || !data?.ok) {
      setMsg({ tone: "bad", text: data?.error ?? error?.message ?? "That did not work." });
      return false;
    }
    setMsg({ tone: "good", text: good });
    load();
    return true;
  };
  if (!d) return <Loader size="card" />;
  if (!d.ok) return <Msg tone="bad">{d.error ?? "Could not load this."}</Msg>;
  const waiting = d.claims.filter((c: any) => ["requested", "approved"].includes(c.status)).length;
  const boss = role === "super_admin", editItems = boss || role === "communications";
  const tabs: [string, string][] = [["people", `Who invited whom (${d.people.length})`], ["claims", `Requests${waiting ? ` · ${waiting} to do` : ""}`], ["items", "Reward list"], ["rules", "Points"]];
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-2">{tabs.map(([k, t]) => <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? "bg-ink text-white" : "bg-mist text-ink2 hover:text-ink"}`}>{t}</button>)}</div>
      {msg && <Msg tone={msg.tone}>{msg.text}</Msg>}
      {tab === "people" && (
        d.people.length === 0 ? <p className="plate p-6 text-ink2">Nobody has joined through an invite link yet. Every member, expert, coordinator and staff login has its own link under Invites and rewards.</p> : (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3"><SortBox s={people} /><button type="button" className={small} onClick={() => downloadCsv("invites", [["Invited by", "Email", "Staff", "Person invited", "Their email", "Membership", "Active", "Joined"], ...people.apply(d.people as any[]).flatMap((p: any) => p.list.map((x: any) => [p.name, p.email, p.staff ? "Yes" : "", x.name, x.email, x.plan, x.active ? "Yes" : "", String(x.joined).slice(0, 10)]))])}>CSV</button></div>
            {people.apply(d.people as any[]).map((p: any, i: number) => (
              <div key={p.user_id} className="plate grid gap-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-3"><span className="readout text-ink2">{i + 1}</span><span><b className="font-semibold">{p.name}</b> {p.staff && <Badge tone="ink">Staff</Badge>} {levelOf(p.active) && <Badge tone="good">{levelOf(p.active)}</Badge>}<span className="block text-sm text-ink2">{p.email}, code <span className="readout">{p.code}</span></span></span></p>
                  <p className="flex items-center gap-5 text-sm text-ink2"><span><b className="readout text-lg text-ink">{p.active}</b> active of {p.invited}</span><span><b className="readout text-lg text-ink">{p.balance}</b> points</span></p>
                  <span className="flex flex-wrap gap-2"><button type="button" className={small} onClick={() => setOpen(open === p.user_id ? null : p.user_id)}>{open === p.user_id ? "Hide" : "See people"}</button>{onAward && <button type="button" className={small} onClick={() => onAward({ title: "GRAAS Ambassador", category: "Outreach", citation: `for bringing ${p.active} new ${p.active === 1 ? "member" : "members"} to GRAAS and helping the community grow.`, to: [{ for: "person", id: p.user_id, name: p.name }] })}>Give award</button>}{boss && <button type="button" className={small} onClick={() => setAdj(adj?.id === p.user_id ? null : { id: p.user_id, points: "", note: "" })}>Add or take points</button>}</span>
                </div>
                {adj?.id === p.user_id && <div className="flex flex-wrap gap-2 rounded-2xl bg-mist p-3"><input className="field w-32" placeholder="50 or -50" value={adj.points} onChange={(e) => setAdj({ ...adj, points: e.target.value })} aria-label="Points" /><input className="field min-w-0 flex-1" placeholder="Why (the person sees this)" value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} aria-label="Reason" /><button type="button" className="btn btn-go !min-h-11" onClick={async () => { if (await run("staff_points_adjust", { p_user: adj.id, p_points: Number(adj.points) || 0, p_note: adj.note }, "Points updated.")) setAdj(null); }}>Save</button></div>}
                {open === p.user_id && <ul className="divide-y divide-line rounded-2xl border border-line px-4">{p.list.map((x: any, n: number) => <li key={n} className="flex flex-wrap items-center justify-between gap-2 py-2.5"><span><b className="font-medium">{x.name}</b><span className="block text-sm text-ink2">{[x.email, x.plan, `joined ${shortDate(x.joined)}`].filter(Boolean).join(", ")}</span></span><Badge tone={x.active ? "good" : "plain"}>{x.active ? "Active" : "Not active yet"}</Badge></li>)}</ul>}
              </div>
            ))}
          </div>
        ))}
      {tab === "claims" && (d.claims.length === 0 ? <p className="plate p-6 text-ink2">No reward requests yet.</p> : <>{d.claims.length > 1 && <SortBox s={claims} />}{claims.apply(d.claims as any[]).map((c: any) => (
        <div key={c.id} className="plate grid gap-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p><b className="text-lg font-semibold">{c.title}</b> <Badge tone={CLAIM[c.status][1]}>{CLAIM[c.status][0]}</Badge><span className="block text-sm text-ink2">{c.name}, {c.email ?? (c.phone ? phoneText(c.phone) : "")}. <span className="readout">{c.ref}</span>, {shortDate(c.created_at)}, {c.points} points, {c.balance} left</span></p>
          </div>
          {Object.keys(c.details ?? {}).length > 0 && <p className="rounded-xl bg-mist px-4 py-3 text-[0.95rem]">{["name", "phone", "address", "pincode", "note"].filter((k) => c.details[k]).map((k) => c.details[k]).join(", ")}</p>}
          {c.note && <p className="text-sm text-ink2">Note: {c.note}</p>}
          {["requested", "approved", "sent"].includes(c.status) && (
            <div className="flex flex-wrap items-center gap-2">
              <input className="field min-w-[12rem] flex-1" placeholder="Note for the member: tracking number, pass code, reason" value={notes[c.id] ?? ""} onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })} aria-label="Note" />
              {([["approve", "Approve", ["requested"]], ["send", "Mark sent", ["requested", "approved"]], ["complete", "Complete", ["requested", "approved", "sent"]], ["decline", "Decline", ["requested", "approved"]]] as [string, string, string[]][]).filter((x) => x[2].includes(c.status)).map(([a, t]) => <button key={a} type="button" className={a === "approve" ? "btn btn-go !min-h-10 !py-1.5" : small} onClick={() => run("staff_reward_claim", { p_id: c.id, p_action: a, p_note: notes[c.id] ?? null }, `${c.ref}: updated. The member gets an email.`)}>{t}</button>)}
            </div>
          )}
        </div>
      ))}</>)}
      {tab === "items" && (item ? (
        <form className="plate grid gap-4 p-5 sm:p-6" onSubmit={async (e) => { e.preventDefault(); if (await run("staff_reward_save", { p: { ...item, points: String(item.points), stock: item.stock ?? "" } }, "Saved.")) setItem(null); }}>
          <h2 className="text-xl font-semibold">{item.id ? "Edit reward" : "New reward"}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]">
            <label className={lbl}>Reward<input className="field" maxLength={100} value={item.title} onChange={(e) => setItem({ ...item, title: e.target.value })} /></label>
            <label className={lbl}>Kind<select className="field" value={item.kind} onChange={(e) => setItem({ ...item, kind: e.target.value })}>{KINDS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
            <label className={lbl}>Points it costs<input className="field" inputMode="numeric" value={item.points} onChange={(e) => setItem({ ...item, points: e.target.value.replace(/\D/g, "") })} /></label>
            <label className={lbl}>In stock<input className="field" inputMode="numeric" placeholder="No limit" value={item.stock ?? ""} onChange={(e) => setItem({ ...item, stock: e.target.value.replace(/\D/g, "") })} /></label>
          </div>
          <label className={lbl}>Description<textarea className="field min-h-20" maxLength={400} value={item.description ?? ""} onChange={(e) => setItem({ ...item, description: e.target.value })} /></label>
          <div className="flex flex-wrap gap-x-6 gap-y-2">{([["needs_address", "Ask for a delivery address"], ["is_published", "Show to members"]] as const).map(([k, t]) => <label key={k} className="flex items-center gap-2.5 font-semibold"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" checked={!!item[k]} onChange={(e) => setItem({ ...item, [k]: e.target.checked })} />{t}</label>)}</div>
          <div className="flex gap-3"><button className="btn btn-go">Save</button><button type="button" className="btn btn-quiet" onClick={() => setItem(null)}>Cancel</button></div>
        </form>
      ) : (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-2xl text-ink2">The suggestions below are hidden. Show only what GRAAS can really give, and set a stock for physical items.</p>{editItems && <button type="button" className="btn btn-go !min-h-10" onClick={() => setItem({ title: "", kind: "merchandise", points: "", description: "", stock: "", needs_address: true, is_published: false })}>New reward</button>}</div>
          {d.items.length > 1 && <SortBox s={items} />}
          {items.apply(d.items as any[]).map((r: any) => <div key={r.id} className="plate flex flex-wrap items-center justify-between gap-3 p-4"><p><b className="font-semibold">{r.title}</b> <Badge tone={r.is_published ? "good" : "plain"}>{r.is_published ? "Shown" : "Hidden"}</Badge><span className="block text-sm text-ink2">{KINDS.find((k) => k[0] === r.kind)?.[1]}, {r.points} points{r.stock != null ? `, ${r.stock} in stock` : ""}. {r.description}</span></p>{editItems && <span className="flex gap-2"><button type="button" className={small} onClick={() => run("staff_reward_save", { p: { ...r, points: String(r.points), stock: r.stock ?? "", is_published: !r.is_published } }, r.is_published ? "Hidden from members." : "Members can see it now.")}>{r.is_published ? "Hide" : "Show"}</button><button type="button" className={small} onClick={() => setItem({ ...r })}>Edit</button></span>}</div>)}
        </div>
      ))}
      {tab === "rules" && rules && (
        <form className="plate grid max-w-2xl gap-4 p-5 sm:p-6" onSubmit={(e) => { e.preventDefault(); run("staff_reward_rules", { p: rules }, "Saved. New points use these numbers from now on.").then((ok) => { if (ok) void refreshSite(session); }); }}>
          <label className="flex items-center gap-2.5 font-semibold"><input type="checkbox" className="h-5 w-5 accent-[#067a2e]" disabled={!boss} checked={rules.enabled} onChange={(e) => setRules({ ...rules, enabled: e.target.checked })} />Points are being given</label>
          {RULES.map(([k, t]) => <label key={k} className="flex items-center justify-between gap-4">{t}<input className="field readout w-28" inputMode="numeric" disabled={!boss} value={rules.points[k]} onChange={(e) => setRules({ ...rules, points: { ...rules.points, [k]: e.target.value.replace(/\D/g, "") } })} /></label>)}
          <p className="text-sm text-ink2">Invite points arrive only when the invited person is active, so empty sign-ups earn nothing. Points have no cash value.</p>
          {boss ? <button className="btn btn-go justify-self-start">Save points</button> : <p className="text-sm text-ink2">Only a super admin can change these.</p>}
        </form>
      )}
    </div>
  );
}

/** Each staff member's own invite link. */
export const MyInvites = () => <InviteRewards staff />;
