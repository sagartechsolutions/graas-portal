// Sends GRAAS messages: email through Brevo, WhatsApp through Meta's Cloud API.
// Templates and settings come from the database (svc_messaging). Secrets never leave this module's callers.
// deno-lint-ignore-file no-explicit-any

export const SITE = "https://graas.org.in";
const LOGO = `${SITE}/brand/graas-email-logo.png`;

export type Template = {
  event: string;
  channel: "email" | "whatsapp";
  audience: "member" | "staff";
  enabled: boolean;
  subject: string | null;
  body: string;
  wa_name: string | null;
  wa_lang: string;
  wa_category: string | null;
  wa_params: string[];
  wa_status: string | null;
};
export type Messaging = {
  email: { enabled: boolean; sender_name: string; sender_email: string; reply_to: string | null };
  whatsapp: { enabled: boolean; phone_number_id: string | null; waba_id: string | null; api_version: string };
  brevo_key: string | null;
  wa_token: string | null;
  notify_key: string | null;
  templates: Template[];
  [k: string]: any;
};
export type Sent = { ok: boolean; id?: string | null; error?: string; retry?: boolean; subject?: string | null };

export async function loadMessaging(admin: any): Promise<Messaging> {
  const r = await admin.rpc("svc_messaging");
  return (r.data ?? { email: {}, whatsapp: {}, templates: [] }) as Messaging;
}
export const emailReady = (m: Messaging) => !!(m.email?.enabled && m.brevo_key && m.email?.sender_email);
export const waReady = (m: Messaging) => !!(m.whatsapp?.enabled && m.wa_token && m.whatsapp?.phone_number_id);
export const template = (m: Messaging, event: string, channel: string) =>
  (m.templates ?? []).find((t) => t.event === event && t.channel === channel) ?? null;
export const waTemplateReady = (m: Messaging, event: string) => {
  const t = template(m, event, "whatsapp");
  return !!(waReady(m) && t?.enabled && t.wa_name && t.wa_status === "APPROVED");
};

/** Date and time in India, for "changed on …" lines. */
export const nowIST = () =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date());

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);
const PH = /\{\{\s*(\w+)\s*\}\}/g;

function baseVars(m: Messaging, vars: Record<string, unknown>) {
  const v: Record<string, string> = {};
  for (const [k, val] of Object.entries(vars ?? {})) v[k] = val == null ? "" : String(val);
  v.site ??= SITE;
  v.org ??= "GRAAS";
  v.support_email ??= m.email?.reply_to || "connect@graas.org.in";
  v.when ??= nowIST();
  v.name ||= "there";
  return v;
}
export const fill = (t: string, v: Record<string, string>) => t.replace(PH, (_, k) => v[k] ?? "");

/** Inline formatting on already-escaped text: **bold** and [label](url). */
const inline = (s: string) =>
  s
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" style="color:#067a2e;font-weight:bold">$1</a>');

/** Puts escaped values into placeholders. Multi-line values keep their line breaks. */
const fillHtml = (s: string, v: Record<string, string>, rich = false) =>
  s.replace(PH, (_, k) => {
    const raw = v[k] ?? "";
    const e = esc(raw);
    return (rich ? inline(e) : e).replace(/\r?\n/g, "<br>");
  });

const P = 'style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#1d2430"';

function blockHtml(block: string, v: Record<string, string>, digest: Section[] = []): string {
  const line = block.trim();
  if (/^\{\{\s*digest\s*\}\}$/.test(line)) return digest.map(sectionHtml).join("");
  if (/^\{\{\s*code\s*\}\}$/.test(line)) {
    return `<p style="margin:6px 0 22px"><span style="display:inline-block;padding:14px 22px;border-radius:12px;background:#e7f6ec;border:1px solid #bfe6cc;font-family:'Courier New',monospace;font-size:30px;letter-spacing:8px;font-weight:bold;color:#000e21">${esc(v.code ?? "")}</span></p>`;
  }
  const btn = line.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
  if (btn) {
    const href = fillHtml(esc(btn[2]), v);
    return `<p style="margin:8px 0 22px"><a href="${href}" style="display:inline-block;background:#067a2e;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:10px">${fillHtml(esc(btn[1]), v)}</a></p>`;
  }
  const solo = line.match(/^\{\{\s*(body|reply|message)\s*\}\}$/);
  if (solo) {
    const raw = v[solo[1]] ?? "";
    const rich = solo[1] === "body";
    return raw
      .split(/\r?\n\s*\r?\n/)
      .filter((x) => x.trim())
      .map((para) => {
        const b = para.trim().match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
        if (rich && b) return blockHtml(para, v);
        const e = esc(para.trim());
        return `<p ${P}>${(rich ? inline(e) : e).replace(/\r?\n/g, "<br>")}</p>`;
      })
      .join("");
  }
  return `<p ${P}>${fillHtml(inline(esc(line)), v).replace(/\r?\n/g, "<br>")}</p>`;
}

/* ---- Sections of the weekly email and the profile reminder. The database sends a list of plain sections (`digest`);
   everything in it is escaped here, and only links to graas.org.in are kept. Tables and inline styles, for email apps. */
export type Section = {
  type: "note" | "stats" | "dates" | "list" | "feature" | "progress" | "links" | "question" | "event" | "social";
  title?: string;
  kicker?: string;
  text?: string;
  label?: string;
  link?: string;
  pct?: number | null;
  more?: number;
  items?: { t?: string; d?: string; link?: string; day?: string; mon?: string; n?: number; label?: string }[];
};
const own = (u: unknown) => (typeof u === "string" && /^https:\/\/graas\.org\.in(\/[^\s"'<>]*)?$/.test(u) ? u : "");
/** GRAAS pages on other sites: only these four, for the line at the foot of the weekly email. */
const social = (u: unknown) => (typeof u === "string" && /^https:\/\/([a-z]+\.)?(linkedin|instagram|youtube|facebook)\.com\/[^\s"'<>]+$/.test(u) ? u : "");
const txt = (u: unknown) => esc(String(u ?? "").trim());
const linked = (t: unknown, u: unknown, style: string) => (own(u) ? `<a href="${esc(own(u))}" style="${style};text-decoration:none">${txt(t)}</a>` : `<span style="${style}">${txt(t)}</span>`);
const HEAD = "margin:0 0 12px;font-size:17px;line-height:1.35;font-weight:bold;color:#000e21";
const ITEM = "font-size:16px;line-height:1.4;font-weight:bold;color:#000e21";
const SMALL = "margin:3px 0 0;font-size:14.5px;line-height:1.5;color:#4a515c";
const tbl = (inner: string, style = "", attrs = "") => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ${attrs} style="${style}">${inner}</table>`;

function sectionHtml(x: Section): string {
  const items = Array.isArray(x.items) ? x.items : [];
  const gap = "margin:0 0 26px";
  if (x.type === "note") {
    const body = String(x.text ?? "").split(/\r?\n\s*\r?\n/).filter((b) => b.trim()).map((b) => `<p style="margin:0 0 8px;font-size:16px;line-height:1.6;color:#1d2430">${esc(b.trim()).replace(/\r?\n/g, "<br>")}</p>`).join("");
    return tbl(`<tr><td style="padding:14px 18px 8px;background:#f5f6f8;border-radius:12px"><p style="margin:0 0 6px;font-size:13.5px;font-weight:bold;color:#067a2e">From the GRAAS team</p>${body}</td></tr>`, gap);
  }
  if (x.type === "stats") {
    const w = Math.floor(100 / Math.max(items.length, 1));
    const cells = items.map((i, k) => `<td width="${w}%" valign="top" style="padding:14px 6px;text-align:center;${k ? "border-left:1px solid #e2e4e9;" : ""}"><span style="display:block;font-size:26px;line-height:1.2;font-weight:bold;color:#000e21">${Number(i.n ?? 0)}</span><span style="display:block;font-size:13px;line-height:1.35;color:#4a515c;padding-top:3px">${txt(i.label)}</span></td>`).join("");
    return `<p style="${HEAD}">${txt(x.title)}</p>` + tbl(`<tr>${cells}</tr>`, `${gap};border:1px solid #e2e4e9;border-radius:12px;border-collapse:separate`);
  }
  if (x.type === "dates") {
    const rows = items.map((i) => `<tr><td width="58" valign="top" style="padding:0 14px 16px 0"><table role="presentation" cellpadding="0" cellspacing="0" width="58" style="border:1px solid #e2e4e9;border-radius:10px;border-collapse:separate"><tr><td style="text-align:center;padding:6px 2px 7px"><span style="display:block;font-size:${String(i.day ?? "").length > 2 ? 15 : 21}px;line-height:24px;font-weight:bold;color:#000e21">${txt(i.day)}</span><span style="display:block;font-size:12.5px;line-height:15px;font-weight:bold;color:#067a2e">${txt(i.mon)}</span></td></tr></table></td><td valign="top" style="padding:3px 0 16px">${linked(i.t, i.link, ITEM)}<p style="${SMALL}">${txt(i.d)}</p></td></tr>`).join("");
    return `<p style="${HEAD}">${txt(x.title)}</p>` + tbl(rows, "margin:0 0 12px");
  }
  if (x.type === "list") {
    const rows = items.map((i, k) => `<tr><td style="padding:${k ? 12 : 0}px 0 12px;${k ? "border-top:1px solid #e2e4e9" : ""}">${linked(i.t, i.link, ITEM)}${i.d ? `<p style="${SMALL}">${txt(i.d)}</p>` : ""}</td></tr>`).join("");
    return `<p style="${HEAD}">${txt(x.title)}</p>` + tbl(rows, "margin:0 0 16px");
  }
  if (x.type === "feature") {
    const btn = own(x.link) ? `<a href="${esc(own(x.link))}" style="display:inline-block;background:#ffffff;border:1px solid #067a2e;color:#067a2e;text-decoration:none;font-weight:bold;font-size:15px;padding:10px 18px;border-radius:10px">${txt(x.label || "Open")}</a>` : "";
    return tbl(`<tr><td style="padding:20px 22px 22px;background:#e7f6ec;border-radius:14px"><p style="margin:0 0 5px;font-size:13.5px;font-weight:bold;color:#067a2e">${txt(x.kicker)}</p><p style="margin:0 0 8px;font-size:20px;line-height:1.3;font-weight:bold;color:#000e21">${txt(x.title)}</p><p style="margin:0 0 16px;font-size:15.5px;line-height:1.6;color:#1d2430">${txt(x.text)}</p>${btn}</td></tr>`, gap);
  }
  if (x.type === "progress") {
    const pct = typeof x.pct === "number" ? Math.max(0, Math.min(100, Math.round(x.pct))) : null;
    const bar = pct === null ? "" : tbl(`<tr>${pct > 0 ? `<td width="${pct}%" height="8" style="background:#02ae3e;border-radius:8px;font-size:0;line-height:0">&nbsp;</td>` : ""}${pct < 100 ? `<td height="8" style="font-size:0;line-height:0">&nbsp;</td>` : ""}</tr>`, "margin:0 0 16px;background:#e2e4e9;border-radius:8px");
    const rows = items.map((i) => `<tr><td width="28" valign="top" style="padding:3px 0 13px;font-size:0;line-height:0"><span style="display:block;width:13px;height:13px;border:2px solid #02ae3e;border-radius:50%;font-size:0;line-height:0">&nbsp;</span></td><td valign="top" style="padding:0 0 13px">${linked(i.t, i.link, ITEM)}${i.d ? `<p style="${SMALL}">${txt(i.d)}</p>` : ""}</td></tr>`).join("");
    const more = Number(x.more) > 0 ? `<p style="margin:0 0 6px;font-size:14.5px;color:#4a515c">and ${Number(x.more)} more ${Number(x.more) === 1 ? "step" : "steps"} in your account</p>` : "";
    return tbl(`<tr><td style="padding:20px 22px 10px;border:1px solid #e2e4e9;border-radius:14px"><p style="${HEAD}">${txt(x.title)}</p>${bar}${tbl(rows)}${more}</td></tr>`, `${gap};border-collapse:separate`);
  }
  if (x.type === "question") {
    const opts = items.filter((i) => own(i.link)).map((i) => `<tr><td style="padding:0 0 9px"><a href="${esc(own(i.link))}" style="display:block;padding:11px 16px;background:#ffffff;border:1px solid #b7babf;border-radius:10px;font-size:15.5px;line-height:1.4;font-weight:bold;color:#000e21;text-decoration:none">${txt(i.t)}</a></td></tr>`).join("");
    return tbl(`<tr><td style="padding:20px 22px 13px;background:#f0f3fa;border-radius:14px"><p style="margin:0 0 5px;font-size:13.5px;font-weight:bold;color:#123f8c">${txt(x.kicker)}</p><p style="margin:0 0 15px;font-size:20px;line-height:1.35;font-weight:bold;color:#000e21">${txt(x.title)}</p>${tbl(opts)}<p style="margin:2px 0 8px;font-size:14px;color:#4a515c">Tap an answer to see if it is right, and why.</p></td></tr>`, gap);
  }
  if (x.type === "event") {
    const rows = items.map((i) => `<tr><td width="92" valign="top" style="padding:0 12px 9px 0;font-size:14.5px;line-height:1.5;color:#4a515c">${txt(i.label)}</td><td valign="top" style="padding:0 0 9px;font-size:15.5px;line-height:1.45;font-weight:bold;color:#000e21">${txt(i.t)}</td></tr>`).join("");
    return tbl(`<tr><td style="padding:20px 22px 12px;background:#e7f6ec;border-radius:14px"><p style="margin:0 0 5px;font-size:13.5px;font-weight:bold;color:#067a2e">${txt(x.kicker)}</p><p style="margin:0 0 14px;font-size:21px;line-height:1.3;font-weight:bold">${linked(x.title, x.link, "color:#000e21")}</p>${tbl(rows)}</td></tr>`, "margin:0 0 18px") + (x.text ? `<p ${P}>${txt(x.text).replace(/\r?\n/g, "<br>")}</p>` : "");
  }
  if (x.type === "social") {
    const row = items.filter((i) => social(i.link)).map((i) => `<a href="${esc(social(i.link))}" style="color:#067a2e;font-weight:bold;text-decoration:none">${txt(i.t)}</a>`).join(" &nbsp;·&nbsp; ");
    return row ? `<p style="margin:0 0 22px;font-size:15px;line-height:1.5;color:#4a515c">${txt(x.title)}: ${row}</p>` : "";
  }
  if (x.type === "links") {
    return `<p style="${HEAD}">${txt(x.title)}</p>` + items.map((i) => `<p style="margin:0 0 9px;font-size:15.5px;line-height:1.45">${linked(i.t, i.link, "color:#067a2e;font-weight:bold")}</p>`).join("") + `<p style="margin:0 0 14px;font-size:0;line-height:0">&nbsp;</p>`;
  }
  return "";
}
function sectionText(x: Section): string {
  const items = Array.isArray(x.items) ? x.items : [];
  const line = (i: any) => `- ${[i.n !== undefined ? `${i.n} ${i.label ?? ""}` : i.label ? `${i.label}:` : "", i.day ? `${i.day} ${i.mon}:` : "", i.t].filter(Boolean).join(" ").trim()}${i.d ? `. ${i.d}` : ""}${own(i.link) || social(i.link) ? `\n  ${own(i.link) || social(i.link)}` : ""}`;
  return [x.kicker, x.type === "note" ? "From the GRAAS team" : x.title, x.text, ...items.map(line), Number(x.more) > 0 ? `and ${x.more} more in your account` : "", x.type === "feature" && own(x.link) ? `${x.label}: ${own(x.link)}` : ""].filter(Boolean).join("\n");
}

function layout(content: string, footer: string, top: { preheader?: string; kicker?: string; week?: string } = {}) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f6f8">${top.preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f5f6f8">${esc(top.preheader)}${"&#8199;&#65279;&#847; ".repeat(40)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6f8;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border:1px solid #e2e4e9;border-radius:16px;font-family:Arial,Helvetica,sans-serif">
<tr><td style="padding:22px ${top.kicker ? 26 : 30}px 18px;border-bottom:3px solid #02ae3e">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle"><img src="${LOGO}" width="52" height="44" alt="GRAAS" style="display:block;border:0"></td>
<td style="vertical-align:middle;padding-left:12px;font-size:13px;line-height:1.35;color:#4a515c"><strong style="font-size:15px;color:#000e21">GRAAS</strong><br>Global Robotics And Automation Society</td>
</tr></table></td></tr>
${top.kicker ? `<tr><td style="padding:26px 26px 0"><p style="margin:0;font-size:25px;line-height:1.25;font-weight:bold;color:#000e21">${esc(top.kicker)}</p>${top.week ? `<p style="margin:4px 0 0;font-size:14.5px;color:#4a515c">${esc(top.week)}</p>` : ""}</td></tr>` : ""}
<tr><td style="padding:${top.kicker ? "18px 26px 8px" : "28px 30px 12px"}">${content}</td></tr>
<tr><td style="padding:18px ${top.kicker ? 26 : 30}px 22px;background:#f5f6f8;border-radius:0 0 16px 16px;font-size:12.5px;line-height:1.6;color:#5a616b">
<a href="${SITE}" style="color:#067a2e;text-decoration:none;font-weight:bold">graas.org.in</a>${footer ? `<br>${footer}` : ""}</td></tr>
</table></td></tr></table></body></html>`;
}

/** Emails a member can stop. Each carries the member's own stop link in `vars.stop`. */
const NEWS = ["broadcast", "weekly_member", "weekly_chapter", "profile_reminder", "event_invite"];
function footerFor(t: Template) {
  if (t.audience === "staff") return "Staff alert from the GRAAS website. Change where alerts go in Admin, under Messages.";
  if (t.event === "broadcast") return "You get GRAAS news because you have an account with us.";
  if (t.event === "weekly_chapter") return "You get this weekly email because you coordinate a GRAAS chapter.";
  if (t.event === "weekly_member") return "You get this weekly email because you are a GRAAS member.";
  if (t.event === "profile_reminder") return "You get this reminder because your GRAAS profile is not complete yet.";
  if (t.event === "event_invite") return "You get this invitation because you are part of GRAAS and can attend this event.";
  if (t.event === "followup") return "A personal message from the GRAAS team. Reply to this email to answer us.";
  if (t.event.startsWith("code_")) return "Never share this code. GRAAS staff will never ask you for it.";
  return "This message is about your GRAAS account. Reply to this email if you need help.";
}

export function renderEmail(m: Messaging, t: Template, vars: Record<string, unknown>) {
  const digest: Section[] = Array.isArray(vars?.digest) ? (vars.digest as Section[]) : [];
  const v = baseVars(m, vars);
  const subject = fill(t.subject ?? "GRAAS", v).replace(/\s+/g, " ").trim().slice(0, 180);
  const blocks = t.body.split(/\r?\n\s*\r?\n/).filter((b) => b.trim());
  const stop = NEWS.includes(t.event) ? own(vars?.stop) : "";
  const foot = esc(footerFor(t)) + (stop ? ` <a href="${esc(stop)}" style="color:#5a616b;text-decoration:underline">Stop weekly emails, invitations and reminders</a>. Codes, receipts and account notices still reach you.` : "");
  const html = layout(blocks.map((b) => blockHtml(b, v, digest)).join(""), foot, digest.length ? { preheader: v.preheader, kicker: v.kicker, week: v.week } : {});
  const text =
    blocks
      .map((b) => (/^\{\{\s*digest\s*\}\}$/.test(b.trim()) ? digest.map(sectionText).join("\n\n") : fill(b, v)))
      .join("\n\n")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1: $2") +
    `\n\n--\nGRAAS, Global Robotics And Automation Society\n${SITE}\n${footerFor(t)}${stop ? `\nStop weekly emails, invitations and reminders: ${stop}` : ""}`;
  // Lets Gmail and others show their own unsubscribe button, which then stops only these emails.
  const headers: Record<string, string> = stop
    ? { "List-Unsubscribe": `<${stop.replace("/unsubscribe", "/api/unsubscribe")}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
    : {};
  return { subject, html, text, headers };
}

export async function sendEmail(m: Messaging, to: string, subject: string, html: string, text: string, tag: string, headers: Record<string, string> = {}): Promise<Sent> {
  if (!emailReady(m)) return { ok: false, error: "Email sending is switched off in Admin.", retry: false };
  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": m.brevo_key!, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: m.email.sender_name || "GRAAS", email: m.email.sender_email },
        to: [{ email: to }],
        ...(m.email.reply_to ? { replyTo: { email: m.email.reply_to } } : {}),
        subject,
        htmlContent: html,
        textContent: text,
        ...(Object.keys(headers).length ? { headers } : {}),
        tags: [tag],
      }),
    });
    const j: any = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, id: j.messageId ?? null, subject };
    const why = r.status === 401 ? "Brevo rejected the API key." : j.message ? `Brevo: ${j.message}` : `Brevo answered with error ${r.status}.`;
    return { ok: false, error: why, retry: r.status >= 500 || r.status === 429, subject };
  } catch (_e) {
    return { ok: false, error: "Brevo could not be reached.", retry: true, subject };
  }
}

/** People who used Brevo's own unsubscribe, or marked an email as spam, in the last month. Brevo blocks them for every
 *  email, so the database stops news for them and tells us whom to release, so that codes and receipts still arrive. */
export async function syncBlocked(m: Messaging, admin: any): Promise<number> {
  if (!m.brevo_key) return 0;
  const head = { "api-key": m.brevo_key, accept: "application/json" };
  const day = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
  try {
    const rows: { email: string; code: string }[] = [];
    for (let offset = 0; offset < 1000; offset += 100) {
      const r = await fetch(`https://api.brevo.com/v3/smtp/blockedContacts?startDate=${day(-30)}&endDate=${day(0)}&limit=100&offset=${offset}&sort=desc`, { headers: head });
      if (!r.ok) break;
      const j: any = await r.json().catch(() => ({}));
      const list: any[] = j.contacts ?? [];
      rows.push(...list.map((c) => ({ email: String(c.email ?? ""), code: String(c.reason?.code ?? "") })));
      if (list.length < 100) break;
    }
    if (!rows.length) return 0;
    const free: string[] = (await admin.rpc("svc_news_blocked", { p_rows: rows })).data ?? [];
    for (const e of free.slice(0, 200)) await fetch(`https://api.brevo.com/v3/smtp/blockedContacts/${encodeURIComponent(e)}`, { method: "DELETE", headers: head });
    return free.length;
  } catch (_e) {
    return 0;
  }
}

/** WhatsApp template parameters: one line, no tabs or long runs of spaces, never empty. */
const waText = (s: unknown) =>
  String(s ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ {4,}/g, "   ")
    .trim()
    .slice(0, 900) || "-";

export async function graph(m: Messaging, method: string, path: string, body?: unknown) {
  try {
    const r = await fetch(`https://graph.facebook.com/${m.whatsapp?.api_version || "v25.0"}/${path}`, {
      method,
      headers: { authorization: `Bearer ${m.wa_token}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j: any = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, j };
  } catch (_e) {
    return { ok: false, status: 0, j: {} as any };
  }
}
export const graphError = (r: { status: number; j: any }) =>
  r.j?.error?.error_user_msg ?? r.j?.error?.message ?? (r.status ? `Meta answered with error ${r.status}.` : "Meta could not be reached.");

export async function sendWhatsApp(m: Messaging, t: Template, to: string, vars: Record<string, unknown>): Promise<Sent> {
  if (!waReady(m)) return { ok: false, error: "WhatsApp sending is switched off in Admin.", retry: false };
  if (!t.wa_name || t.wa_status !== "APPROVED") return { ok: false, error: "This WhatsApp template is not approved by Meta yet.", retry: false };
  const v = baseVars(m, vars);
  const components: any[] = [];
  if (t.wa_category === "AUTHENTICATION") {
    components.push(
      { type: "body", parameters: [{ type: "text", text: v.code }] },
      { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: v.code }] },
    );
  } else if (t.wa_params?.length) {
    components.push({ type: "body", parameters: t.wa_params.map((k) => ({ type: "text", text: waText(v[k]) })) });
  }
  const r = await graph(m, "POST", `${m.whatsapp.phone_number_id}/messages`, {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: to.replace(/\D/g, ""),
    type: "template",
    template: { name: t.wa_name, language: { code: t.wa_lang || "en" }, components },
  });
  if (r.ok) return { ok: true, id: r.j?.messages?.[0]?.id ?? null, subject: t.wa_name };
  const code = r.j?.error?.code;
  return { ok: false, error: graphError(r), retry: r.status === 0 || r.status >= 500 || code === 130429 || code === 131000, subject: t.wa_name };
}

/** Renders and sends one message. Codes and tests come through here directly; queued messages through `notify`. */
export async function deliver(m: Messaging, event: string, channel: string, to: string, vars: Record<string, unknown>): Promise<Sent> {
  const t = template(m, event, channel);
  if (!t) return { ok: false, error: `No ${channel} wording is set up for "${event}".`, retry: false };
  if (channel === "email") {
    const e = renderEmail(m, t, vars);
    return await sendEmail(m, to, e.subject, e.html, e.text, event, e.headers);
  }
  return await sendWhatsApp(m, t, to, vars);
}

/** Sample values Meta needs when a template is submitted for approval. */
const SAMPLES: Record<string, string> = {
  name: "Asha",
  plan: "Student Membership",
  amount: "₹590",
  member_no: "GRAAS-STU-26-00001",
  valid_till: "31 Mar 2027",
  receipt_no: "GRAAS/2026-27/00001",
  topic: "membership application",
  subject: "Registrations open for the GRAAS robotics workshop",
  code: "123456",
  event: "Introduction to industrial robots",
  when: "Sat, 06 Dec 2026, 11:00 AM IST",
  title: "Automation intern",
  org: "Nashik Automation Works",
  status: "shortlisted",
};

/** The request that submits a template row to Meta. Rows that share a wa_name are submitted once. */
export function metaTemplate(t: Template) {
  if (t.wa_category === "AUTHENTICATION") {
    return {
      name: t.wa_name,
      language: t.wa_lang || "en",
      category: "AUTHENTICATION",
      components: [
        { type: "BODY", add_security_recommendation: true },
        { type: "FOOTER", code_expiration_minutes: 10 },
        { type: "BUTTONS", buttons: [{ type: "OTP", otp_type: "COPY_CODE", text: "Copy code" }] },
      ],
    };
  }
  return {
    name: t.wa_name,
    language: t.wa_lang || "en",
    category: t.wa_category || "UTILITY",
    components: [
      { type: "BODY", text: t.body, ...(t.wa_params.length ? { example: { body_text: [t.wa_params.map((k) => SAMPLES[k] ?? "sample")] } } : {}) },
      { type: "FOOTER", text: "GRAAS, Global Robotics And Automation Society" },
    ],
  };
}
