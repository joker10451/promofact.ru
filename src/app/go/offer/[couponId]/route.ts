import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getCoupons } from "@/lib/perfluence";
import { couponAffiliateNetwork } from "@/lib/affiliateNetwork";
import { recordOfferTelemetry } from "@/lib/offerTelemetry";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

function redirectSafe(destination: string, network: string, fallback = false) {
  const response = NextResponse.redirect(destination, 302);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Promofact-Network", network);
  if (fallback) response.headers.set("X-Promofact-Fallback", "store-top");
  return response;
}

/**
 * Unified internal affiliate redirector for all partner networks
 * (Perfluence, GetBlogger, Adv.Cake, GdeSlon, Pampadu, Admitad).
 *
 * Zero open-redirect risk: destinations are looked up strictly from active
 * catalog coupons. If the requested couponId has expired or paused, falls back
 * to the top active offer for `?store=<slug>` (or `/store/<slug>`).
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ couponId: string }> },
) {
  const { couponId } = await context.params;
  if (!/^\d{1,12}$/.test(couponId)) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const id = Number(couponId);
  const coupons = await getCoupons();
  const coupon = coupons.find((c) => c.id === id);

  if (coupon && coupon.affiliate?.link) {
    const target = coupon.affiliate.landingLink || coupon.affiliate.link;
    try {
      const parsed = new URL(target);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        recordOfferTelemetry([coupon.id], "click");
        const net = couponAffiliateNetwork(coupon) || "perfluence";
        return redirectSafe(parsed.href, net, false);
      }
    } catch {
      // Fall through to store fallback
    }
  }

  const storeSlug = (new URL(req.url).searchParams.get("store") || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  if (storeSlug) {
    const replacement = coupons.find(
      (c) => c.store.slug === storeSlug && Boolean(c.affiliate?.link),
    );
    if (replacement) {
      const target = replacement.affiliate.landingLink || replacement.affiliate.link;
      try {
        const parsed = new URL(target);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          recordOfferTelemetry([replacement.id], "click");
          const net = couponAffiliateNetwork(replacement) || "perfluence";
          return redirectSafe(parsed.href, net, true);
        }
      } catch {
        // Fall through to store page
      }
    }
    return redirectSafe(`${SITE_URL}/store/${storeSlug}`, "store", true);
  }

  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}
