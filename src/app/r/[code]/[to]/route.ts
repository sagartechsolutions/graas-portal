import type { NextRequest } from "next/server";
import { INVITE_PATH } from "@/lib/invite";

/** An invite link for one kind of person: graas.org.in/r/ABCD1234/college opens the chapter application with the invite filled in. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ code: string; to: string }> }) {
  const p = await params, code = p.code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12), path = INVITE_PATH[p.to] ?? "/join";
  return new Response(null, { status: 307, headers: { location: code ? `${path}${path.includes("?") ? "&" : "?"}ref=${code}` : path, "cache-control": "no-store", "x-robots-tag": "noindex" } });
}
