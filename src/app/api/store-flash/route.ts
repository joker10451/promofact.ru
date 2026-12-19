import { NextResponse, type NextRequest } from "next/server";
import { isDec19ShortSiteStore, readDec19FlashOffer } from "@/lib/perfluenceDec19SitePlacements";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const headers = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  "CDN-Cache-Control": "no-store",
  "Cloudflare-CDN-Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

// This is a read-only request; use POST so shared caches do not reuse it.
export async function POST(request: NextRequest) {
  const input = await request.json().catch(() => null) as { slug?: unknown; nonce?: unknown } | null;
  const slug = typeof input?.slug === "string" ? input.slug : "";
  const nonce = typeof input?.nonce === "string" ? input.nonce : "";
  if (!isDec19ShortSiteStore(slug) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(nonce)) {
    return NextResponse.json({ error: "invalid request" }, { status: 400, headers });
  }
  const now = Date.now();
  // Untouched intermediaries cannot replay a positive response across a cutoff:
  // the client verifies a fresh nonce and checks its own relative deadline.
  return NextResponse.json({ nonce, now, ...readDec19FlashOffer(slug, now) }, { headers });
}
