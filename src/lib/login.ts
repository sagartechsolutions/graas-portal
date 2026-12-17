/* School students sign in with a simple user ID such as aarav.patil, made from their name. Supabase needs an
   email-shaped login, so behind the scenes the ID gets this ending. The address receives no mail and is never shown. */
export const STUDENT_DOMAIN = "student.graas.org.in";

/** What a person typed in the sign-in box, turned into the login Supabase knows. */
export function toLogin(v: string) {
  const s = v.trim();
  return s.includes("@") ? s : `${s.toLowerCase().replace(/\s+/g, "")}@${STUDENT_DOMAIN}`;
}

/** The login a person types: their user ID if they have one, otherwise their email. */
export const loginOf = (p: { login_id?: string | null; email?: string | null } | null | undefined) => p?.login_id ?? p?.email ?? "";

/** Sign-in address that brings the person back to the part of their account they were opening, for example from a link in
 *  an email (/account?tab=career). Anything that is not a plain account address goes to the normal sign-in page. */
export function signInHere(extra = "") {
  const here = typeof window === "undefined" ? "" : window.location.pathname + window.location.search;
  const next = /^\/(account|chapter|studio)\?tab=[a-z]{2,20}$/.test(here) ? `next=${encodeURIComponent(here)}` : "";
  const q = [extra, next].filter(Boolean).join("&");
  return q ? `/signin?${q}` : "/signin";
}
