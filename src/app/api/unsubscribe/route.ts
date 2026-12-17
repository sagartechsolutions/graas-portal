import { NextResponse } from "next/server";
import { publicClient } from "@/lib/data";

/** One-click unsubscribe used by Gmail, Yahoo and others (RFC 8058). The address is in the header of each weekly email
 *  and reminder. It stops news only; codes, receipts and account notices go on. */
export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[0-9a-f]{32}$/.test(t)) return NextResponse.json({ ok: false }, { status: 400 });
  const { data, error } = await publicClient().rpc("news_stop", { p_token: t, p_on: false });
  if (error) return NextResponse.json({ ok: false }, { status: 502 });
  return NextResponse.json({ ok: !!data?.ok }, { status: data?.ok ? 200 : 404 });
}

/** A person who opens the same address in a browser gets the page, where they confirm with a button. */
export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  return NextResponse.redirect(new URL(`/unsubscribe${/^[0-9a-f]{32}$/.test(t) ? `?t=${t}` : ""}`, "https://graas.org.in"), 303);
}
