import type { Coupon, Store } from "@/lib/types";
import { isKassirDec26ReviewedOffer, KASSIR_DEC26_REVIEW_FROM, withDec16SitePlacement } from "@/lib/perfluenceDec16SitePlacements";
import { isCouponActive } from "@/lib/couponExpiry";
import { getCouponAudience } from "@/lib/storeCouponAudience";
import { isPublicPerfluenceWidgetCoupon } from "@/lib/perfluenceAffiliateSafety";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";

// The standalone store route already owns these reviewed website placements.
// This guide promotes those exact placements, never the widget's separate
// Telegram codes, unrelated events, or offers with an unreviewed newer ERID.
const reviewed = [
  { id: 17595106, code: "NPP1580", path: "jc8ldt", erid: "2Ranynrhd5W", audience: "first-order" },
  { id: 1756778909724, code: "NSP529", path: "svofmw", erid: "2Ranykj8R3S", audience: "repeat-order" },
] as const;

export function isKassirFeeGuideCode(c: Coupon): boolean {
  return c.store.id === 2533 && c.store.slug === "kassir-ru" &&
    reviewed.some(r => r.code === c.promocode.code.trim().toUpperCase());
}

export function getKassirFeeGuideOffers(
  store: (Store & { coupons: Coupon[] }) | undefined,
  now = Date.now(),
): Coupon[] {
  const end = "2026-12-31T23:59:59+03:00";
  if (!store || !Number.isFinite(now) || store.slug !== "kassir-ru" ||
      now < Date.parse("2026-12-16T00:00:00+03:00") ||
      isPausedPublisherProject(2533) || isPausedPublisherStore(store.slug)) return [];
  const candidates = withDec16SitePlacement(store, now).coupons;
  if (now >= KASSIR_DEC26_REVIEW_FROM) {
    return reviewed.flatMap(r => {
      const c = candidates.find(c => c.promocode.code === r.code && isKassirDec26ReviewedOffer(c, now));
      return c ? [c] : [];
    });
  }
  if (!isCouponActive(end, now)) return [];
  return reviewed.flatMap(r => {
    const link = `https://kssr.prfl.me/sites/${r.path}?erid=${r.erid}`;
    const c = candidates.find(c => isKassirFeeGuideCode(c) && c.id === r.id &&
      c.promocode.code === r.code && getCouponAudience(c.promocode) === r.audience &&
      c.promocode.expires === end && isCouponActive(c.promocode.expires, now) &&
      c.affiliate.link === link && c.affiliate.landingLink === link &&
      c.affiliate.ordMarker === r.erid && isPublicPerfluenceWidgetCoupon(c) &&
      !carriesOverduePlacement(c) && !isExhaustedCode(c));
    return c ? [c] : [];
  });
}
