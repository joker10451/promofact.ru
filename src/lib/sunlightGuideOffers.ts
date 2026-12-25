import type { CatalogCoupon } from "@/lib/catalogCoupon";
import { expiryTimestamp, isCouponActive } from "@/lib/couponExpiry";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";

export const SUNLIGHT_GUIDE_SLUG = "promokody-sunlight-dekabr-2026";

// Deliberately use only finite, currently active public website placements.
// The guide cannot inherit unrelated hits, Telegram markers or an old code
// from static text. The catalog remains the source of the actual offer terms.
export function sunlightGuideOffers(rows: readonly CatalogCoupon[], now: number): CatalogCoupon[] {
  const valid = rows.filter((coupon) => {
    if (coupon?.store?.slug !== "sunlight-ru" || coupon.store.id !== 1100 ||
        !Number.isSafeInteger(coupon.id) || coupon.id <= 0 ||
        coupon.promocode?.id !== coupon.id ||
        typeof coupon.promocode.code !== "string" || !coupon.promocode.code.trim() ||
        typeof coupon.promocode.bonusName !== "string" ||
        typeof coupon.promocode.expires !== "string" ||
        !Number.isFinite(expiryTimestamp(coupon.promocode.expires)) ||
        !isCouponActive(coupon.promocode.expires, now) ||
        typeof coupon.affiliate?.link !== "string" ||
        coupon.affiliate.landingLink !== coupon.affiliate.link ||
        typeof coupon.affiliate.ordText !== "string") return false;
    try {
      const url = new URL(coupon.affiliate.link);
      const marker = url.searchParams.get("erid");
      const disclosure = coupon.affiliate.ordText;
      return url.hostname === "sunlight.prfl.me" &&
        /^\/sites\/[a-z0-9]+$/i.test(url.pathname) &&
        perfluencePlacementChannel(coupon.affiliate.link) === "website" &&
        Boolean(marker && disclosure.match(/\berid\s*[:=]\s*([a-z0-9]{8,40})\b/i)?.[1] === marker &&
          /\b7731316845\b/.test(disclosure) &&
          isPublicPerfluenceWidgetCoupon({ affiliate: { ...coupon.affiliate, ordMarker: marker } }));
    } catch { return false; }
  });
  const result: CatalogCoupon[] = [];
  const ids = new Set<number>();
  const codes = new Set<string>();
  for (const coupon of valid) {
    const code = coupon.promocode.code.trim().toUpperCase();
    if (ids.has(coupon.id) || codes.has(code)) continue;
    ids.add(coupon.id);
    codes.add(code);
    result.push(coupon);
  }
  return result;
}

// Schedule the nearest finite boundary without overflowing a browser timer.
// isCouponActive includes the final millisecond, so removal starts at +1ms.
export function sunlightGuideNextExpiry(rows: readonly CatalogCoupon[], now: number): number | null {
  const next = Math.min(...rows.map((row) => expiryTimestamp(row.promocode.expires) + 1));
  return Number.isFinite(next) && next > now ? next : null;
}
