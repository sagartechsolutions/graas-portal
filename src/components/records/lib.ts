/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/browser";

/** Activity records: what was held, who came, and the photos. Portal events and activities held elsewhere look the same here. */
export type Rec = {
  id: string | null; event_id: string | null; ref: string; title: string; kind: string; kind_label: string; mode: "online" | "offline" | "hybrid"; days: string[]; timing: string | null; hours: number | null;
  venue: string | null; city: string | null; state: string | null; organiser: string | null; partner: string | null; trainer: string | null; trainer_title: string | null; audience: string | null;
  summary: string | null; outcomes: string | null; headcount: number | null; in_profile: boolean; photo_ok: boolean;
  registered: number; attended: number; listed: number; present: number; participants: number; photos: number; sheets: number; cover: string | null;
};
export type RecFile = { id?: string; kind?: "photo" | "sheet"; path: string; caption: string | null; cover?: boolean; w: number | null; h: number | null };
export type RecPerson = { id: string; name: string; organisation: string | null; detail: string | null; phone: string | null; email: string | null; days: string[] };
export type Opened = { record: Rec; staff: boolean; registrations: any[]; people: RecPerson[]; files: RecFile[] };

export const KINDS: [string, string][] = [["training", "Training programme"], ["workshop", "Workshop"], ["seminar", "Seminar"], ["webinar", "Webinar"], ["live_session", "Live session"], ["lecture", "Industry-leader lecture"], ["conference", "Conference"], ["competition", "Competition"], ["meetup", "Meetup"], ["industrial_visit", "Industrial visit"], ["outreach", "School or community outreach"], ["mou", "MoU signing"], ["other", "Other activity"]];
export const MODE: Record<string, string> = { online: "Online", offline: "In person", hybrid: "In person and online" };

export async function rpc(fn: string, args: Record<string, unknown> = {}): Promise<any> {
  const { data, error } = await browserClient().rpc(fn, args);
  return error || !data ? { ok: false, error: "This could not be done. Check your internet and try again." } : data;
}

const D = (iso: string) => new Date(`${iso}T00:00:00Z`);
const part = (iso: string, o: Intl.DateTimeFormatOptions) => D(iso).toLocaleDateString("en-GB", { timeZone: "UTC", ...o }).replace("Sept", "Sep");
export const oneDay = (iso: string) => part(iso, { day: "numeric", month: "short", year: "numeric" });
/** "12 to 14 Dec 2026", "12, 14 and 20 Dec 2026", "30 Dec 2026 to 2 Jan 2027". */
export function dayText(days: string[]): string {
  if (!days?.length) return "";
  if (days.length === 1) return oneDay(days[0]);
  const a = days[0], z = days[days.length - 1], run = (D(z).getTime() - D(a).getTime()) / 864e5 === days.length - 1, one = a.slice(0, 7) === z.slice(0, 7), year = a.slice(0, 4) === z.slice(0, 4);
  if (run || days.length > 6) return `${one ? part(a, { day: "numeric" }) : year ? part(a, { day: "numeric", month: "short" }) : oneDay(a)} to ${oneDay(z)}${run ? "" : `, ${days.length} days`}`;
  const list = days.map((d) => (one ? part(d, { day: "numeric" }) : part(d, { day: "numeric", month: "short" })));
  return `${list.slice(0, -1).join(", ")} and ${one ? oneDay(z) : list[list.length - 1] + " " + z.slice(0, 4)}`;
}
export const placeText = (r: Rec) => (r.mode === "online" ? "Online" : [r.venue, r.city, r.state].filter(Boolean).join(", ") || MODE[r.mode]);
/** What would make this record complete. */
export function gaps(r: Rec): string[] {
  return [!r.participants && "participants", !r.photos && "photos", !(r.summary && r.summary.length > 40) && "a short report"].filter(Boolean) as string[];
}

/** A photo made ready to store: turned the right way up, at most 1,600 pixels, JPEG. */
export async function readyPicture(file: File): Promise<{ blob: Blob; w: number; h: number } | string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return `${file.name}: choose a JPG, PNG or WebP picture.`;
  if (file.size > 25 * 1024 * 1024) return `${file.name}: larger than 25 MB.`;
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error("bad"));
      i.src = src;
    });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    if (Math.min(w, h) < 200) return `${file.name}: too small for a document. Use one at least 200 pixels wide.`;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, w, h);
    x.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.84));
    return blob ? { blob, w, h } : `${file.name}: could not be prepared.`;
  } catch {
    return `${file.name}: could not be opened as a picture.`;
  } finally {
    URL.revokeObjectURL(src);
  }
}

/** Short-lived links for the private pictures, fetched together. */
export function useUrls(paths: string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = paths.join("|");
  useEffect(() => {
    const list = key ? key.split("|") : [];
    if (!list.length) return;
    let live = true;
    (async () => {
      const out: Record<string, string> = {};
      for (let i = 0; i < list.length; i += 100) {
        const { data } = await browserClient().storage.from("activity-files").createSignedUrls(list.slice(i, i + 100), 7200);
        for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
      }
      if (live) setUrls((u) => ({ ...u, ...out }));
    })();
    return () => {
      live = false;
    };
  }, [key]);
  return urls;
}

/* ---------- names from Excel, CSV or a pasted list ---------- */
export type NewPerson = { name: string; organisation?: string; detail?: string; phone?: string; email?: string };
const HEAD: [RegExp, keyof NewPerson][] = [
  [/^(fullname|name|studentname|participantname|participant|nameofstudent|nameofthestudent|nameofparticipant|nameoftheparticipant)/, "name"],
  [/^(email|mail)/, "email"],
  [/^(mobile|phone|contact|whatsapp)/, "phone"],
  [/^(organisation|organization|college|school|company|institute|institution|employer)/, "organisation"],
  [/^(class|year|branch|department|designation|course|role|detail|std|standard)/, "detail"],
];
const bare = (h: unknown) => String(h ?? "").toLowerCase().replace(/[^a-z]/g, "");
export function peopleFromTable(table: unknown[][]): { rows: NewPerson[]; error?: string } {
  const at = table.findIndex((r) => r.some((c) => HEAD[0][0].test(bare(c))));
  if (at < 0) return { rows: [], error: "No column called Name was found. Put the headings Name, Organisation, Detail, Mobile and Email in the first row." };
  const cols = table[at].map((h) => HEAD.find(([re]) => re.test(bare(h)))?.[1] ?? null);
  const rows = table.slice(at + 1).map((r) => {
    const p: NewPerson = { name: "" };
    cols.forEach((k, i) => {
      const v = String(r[i] ?? "").replace(/\s+/g, " ").trim();
      if (!k || !v) return;
      if (k === "detail" && p.detail) p.detail = `${p.detail}, ${v}`;
      else if (!p[k]) p[k] = v;
    });
    return p;
  }).filter((p) => p.name.length >= 2);
  return rows.length ? { rows } : { rows, error: "No names were found under the heading row." };
}
/** One person on each line: "Name, organisation, mobile or email". Commas, tabs and semicolons all work. */
export function peopleFromText(text: string): NewPerson[] {
  return text.split(/\r?\n/).map((l) => {
    const bits = l.replace(/^\s*\d+[.)]\s*/, "").split(/[,;\t]/).map((x) => x.trim()).filter(Boolean), p: NewPerson = { name: bits[0] ?? "" };
    for (const b of bits.slice(1)) {
      if (/@/.test(b)) p.email ??= b;
      else if (/^[+\d][\d\s-]{7,}$/.test(b)) p.phone ??= b;
      else if (!p.organisation) p.organisation = b;
      else p.detail ??= b;
    }
    return p;
  }).filter((p) => p.name.length >= 2);
}
