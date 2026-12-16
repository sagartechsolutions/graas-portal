import type { NextRequest } from "next/server";

/** Short invite link: graas.org.in/r/ABCD1234 opens the join page with the invite filled in. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  return new Response(null, { status: 307, headers: { location: code ? `/join?ref=${code}` : "/join", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}
