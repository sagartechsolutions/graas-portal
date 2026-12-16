/** GRAAS pages on other sites. The addresses are saved in Admin, Settings; only the ones that are filled in are shown. */
export const SOCIAL: { key: string; label: string; hosts: string[]; example: string }[] = [
  { key: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"], example: "https://www.linkedin.com/company/…" },
  { key: "instagram", label: "Instagram", hosts: ["instagram.com"], example: "https://www.instagram.com/…" },
  { key: "youtube", label: "YouTube", hosts: ["youtube.com", "youtu.be"], example: "https://www.youtube.com/@…" },
  { key: "facebook", label: "Facebook", hosts: ["facebook.com"], example: "https://www.facebook.com/…" },
];
/** A clean address on the right site, or null. The tracking part that share buttons add ("?igsh=…") is left out. */
export function socialUrl(key: string, v: unknown): string | null {
  const s = SOCIAL.find((x) => x.key === key), t = typeof v === "string" ? v.trim() : "";
  if (!s || !t) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`), host = u.hostname.toLowerCase();
    if (!s.hosts.some((h) => host === h || host.endsWith(`.${h}`)) || u.pathname.length < 2) return null;
    return `https://${host}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}
export const socialLinks = (org: unknown) => SOCIAL.map((s) => ({ key: s.key, label: s.label, href: socialUrl(s.key, (org as Record<string, unknown> | null)?.[s.key]) })).filter((x): x is { key: string; label: string; href: string } => !!x.href);
