/** Remembers an invite while a visitor looks around before joining. Kept in this browser tab only. */
const KEY = "graas-invite";
export function keepInvite(code: string | null | undefined) {
  const c = (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  try {
    if (c) sessionStorage.setItem(KEY, c);
    return c || sessionStorage.getItem(KEY) || "";
  } catch {
    return c;
  }
}
export function clearInvite() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
export const inviteLink = (code: string) => `${typeof window === "undefined" ? "https://graas.org.in" : window.location.origin}/r/${code}`;
