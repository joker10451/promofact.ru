import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { isBearerAuthorized } from "@/lib/apiAuth";
import { parsePayload, invalidatePerfluenceRuntimeCache, isPublishableWidgetOffer } from "@/lib/perfluence";
import { isPausedPublisherStore } from "@/lib/publisherPauses";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isCouponActive } from "@/lib/couponExpiry";
import { getCustomCoupons } from "@/lib/customCoupons";
import { getReviewedDec21OzonPlacements } from "@/lib/perfluenceDec21OzonPlacements";
import { getReviewedDec22SitePlacements } from "@/lib/perfluenceDec22SitePlacements";
import { getReviewedPublishedRecovery, supersededByPublishedRecovery } from "@/lib/perfluenceDec25PublishedRecovery";
import { reviewedDec23WebsiteCoupon } from "@/lib/perfluenceDec23AvitoSunlight";
import { getReviewedDec24SitePlacements, supersededByDec24SitePlacement } from "@/lib/perfluenceDec24SitePlacements";
import { getReviewedDec24Attribution, supersededByDec24Attribution } from "@/lib/perfluenceDec24Attribution";
import { dec26SiteOffers, supersededByDec26Offer } from "@/lib/perfluenceDec26Reconciliation";
import { reviewedSamokatDec28Offers } from "@/lib/samokatDec28Renewal";
import { getReviewedDec25SitePlacements, supersededByDec25SitePlacement } from "@/lib/perfluenceDec25SitePlacements";
import { MAX_LIVE_WIDGET_BYTES, normalizeWidgetPayload, readLiveWidgetSnapshot,
  saveLiveWidgetSnapshot, widgetDigest } from "@/lib/perfluenceLiveSnapshot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RefreshResult = { ok: true; changed: boolean; revalidated: boolean; verified: number; active: number; updatedAt: string };
let inFlight: Promise<RefreshResult> | null = null;
let lastInvalidatedSignature: string | null = null;

async function refresh(): Promise<RefreshResult> {
  const widgetUrl = process.env.PERFLUENCE_WIDGET_URL;
  if (!widgetUrl || process.env.VERCEL) throw new Error("LIVE_WIDGET_NOT_CONFIGURED_ON_VPS");
  const res = await fetch(widgetUrl, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error("WIDGET_HTTP_" + res.status);
  if (Number(res.headers.get("content-length")) > MAX_LIVE_WIDGET_BYTES) throw new Error("WIDGET_TOO_LARGE");
  const payload = normalizeWidgetPayload(await res.text());
  const verified = parsePayload(payload).filter(c =>
    isPublishableWidgetOffer(c) && !isPausedPublisherStore(c.store.slug) &&
    !carriesOverduePlacement(c) && !isExhaustedCode(c));
  const now = Date.now();
  const active = verified.filter(c => isCouponActive(c.promocode.expires, now));
  if (!active.length) throw new Error("NO_ACTIVE_VERIFIED_WIDGET_OFFERS");
  const previous = readLiveWidgetSnapshot();
  const snapshot = saveLiveWidgetSnapshot(payload, verified.length);
  const changed = previous?.digest !== snapshot.digest;
  // Exact reviewed site placements and their adjusted deadlines can be
  // independent of the raw widget. Include only currently effective rows,
  // preserving the same Dec24 precedence as the public catalog merger.
  const reviewedActive = [
    ...getReviewedDec21OzonPlacements(now),
    ...getReviewedDec22SitePlacements(now).filter(c => !supersededByDec26Offer(c, now) && !supersededByDec24SitePlacement(c, now) && !supersededByDec24Attribution(c, now) && !supersededByDec25SitePlacement(c, now)),
    ...getReviewedDec24SitePlacements(now),
    ...getReviewedDec24Attribution(now),
    ...getReviewedDec25SitePlacements(now),
    ...dec26SiteOffers(now),
    ...reviewedSamokatDec28Offers(now),
    ...getReviewedPublishedRecovery(verified, now),
    ...active.filter(c => !supersededByPublishedRecovery(c, now) && !supersededByDec26Offer(c, now)).flatMap(c => reviewedDec23WebsiteCoupon(c, now).filter(reviewed => reviewed !== c)),
  ];
  // Even an unchanged payload can have newly expired offers. Do not trigger
  // a full cache invalidation every minute when nothing actually changed.
  const signature = widgetDigest(JSON.stringify([
    snapshot.digest,
    active.map(c => [c.id, c.promocode.expires, c.affiliate.ordMarker]).sort(),
    getCustomCoupons(now).map(c => [c.id, c.promocode.expires]).sort(),
    reviewedActive.map(c => [c.id, c.promocode.expires, c.affiliate.ordMarker]).sort(),
  ]));
  const revalidated = signature !== lastInvalidatedSignature;
  if (revalidated) {
    invalidatePerfluenceRuntimeCache();
    // Next 16 immediate expiration for an external update, not SWR "max".
    revalidateTag("perfluence-catalog", { expire: 0 });
    revalidatePath("/", "layout");
    revalidatePath("/catalog");
    revalidatePath("/api/catalog");
    revalidatePath("/sitemap.xml");
    lastInvalidatedSignature = signature;
  }
  return { ok: true, changed, revalidated, verified: verified.length, active: active.length, updatedAt: snapshot.updatedAt };
}

export async function POST(req: NextRequest) {
  if (!isBearerAuthorized(req.headers.get("authorization"), [
    process.env.TELEGRAM_POSTING_SECRET_DEPLOYED,
    process.env.TELEGRAM_POSTING_SECRET,
    process.env.CRON_SECRET,
  ])) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    if (!inFlight) inFlight = refresh().finally(() => { inFlight = null; });
    return NextResponse.json(await inFlight, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    // Network exceptions can contain a credential-bearing widget URL. Do not
    // print or return raw error messages, bodies, or coupon data.
    const message = error instanceof Error ? error.message : "";
    const reason = /^(?:WIDGET_HTTP_\d+|WIDGET_TOO_LARGE|EMPTY_OR_INVALID_WIDGET|NO_VERIFIED_WIDGET_OFFERS|NO_ACTIVE_VERIFIED_WIDGET_OFFERS|SUSPICIOUS_WIDGET_SHRINK|LIVE_WIDGET_NOT_CONFIGURED_ON_VPS)$/.test(message)
      ? message : "LIVE_WIDGET_REFRESH_FAILED";
    return NextResponse.json({ ok: false, error: reason, retainedLastSnapshot: Boolean(readLiveWidgetSnapshot()) },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
