import type { Coupon } from "@/lib/types";
import { isConditionOnlyOfferTitle } from "@/lib/admitadOfferHeadline";
import { isPromoHighlightEligible, pickExpiringDeals } from "@/lib/hotDeals";
import { isPerfluencePartnerLink, isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isDec24WebsiteOnlyPlacement } from "@/lib/perfluenceDec24SitePlacements";

// Editorial priority for the homepage only. Actual cards, terms, audience,
// validity and advertising identifiers always come from the active catalogue.
const HOME_ORDER = ["kassir-ru", "plati-po-miru", "poizon", "start-ru", "flowwow", "dodo-pizza"] as const;
const HOME_ORDER_SET: ReadonlySet<string> = new Set(HOME_ORDER);
const KASSIR_GENERAL_CODES = ["NSP529", "NPP1580"];

function isVerifiedWebsiteCoupon(coupon: Coupon): boolean {
  return perfluencePlacementChannel(coupon.affiliate.link) === "website" &&
    perfluencePlacementChannel(coupon.affiliate.landingLink || coupon.affiliate.link) === "website" &&
    isPublicPerfluenceWidgetCoupon(coupon);
}

/** A prominent homepage ad must not direct website visitors to a Telegram placement. */
export function isHomeWebsitePlacementAllowed(coupon: Coupon): boolean {
  if (coupon.store.slug === "plati-po-miru") {
    // Fail closed until the exact reviewed website placement has actually
    // arrived in the catalogue. A plausible /sites/ URL alone is not proof.
    return isDec24WebsiteOnlyPlacement(coupon) && isVerifiedWebsiteCoupon(coupon);
  }
  if (coupon.promocode.group === "perfluence" || isPerfluencePartnerLink(coupon.affiliate.link) ||
      isPerfluencePartnerLink(coupon.affiliate.landingLink || "")) {
    return isVerifiedWebsiteCoupon(coupon);
  }
  // Preserve other networks' existing public highlight eligibility checks.
  return true;
}

function kassirRank(coupon: Coupon): number {
  const rank = KASSIR_GENERAL_CODES.indexOf(coupon.promocode.code.trim().toUpperCase());
  return rank === -1 ? KASSIR_GENERAL_CODES.length : rank;
}

/** Called with the homepage's already active, co-promotion-filtered catalogue. */
export function selectHomeEditorialOffers(coupons: Coupon[], limit = 4) {
  const now = Date.now();
  const safe = coupons.filter(isHomeWebsitePlacementAllowed);
  const eligible = safe.filter(c => isPromoHighlightEligible(c, now) &&
    Boolean(c.promocode.bonusName?.trim()) && !isConditionOnlyOfferTitle(c.promocode.bonusName || ""));
  const best = new Map<string, Coupon>();
  for (const coupon of eligible) {
    const slug = coupon.store.slug;
    if (!HOME_ORDER_SET.has(slug) || !isVerifiedWebsiteCoupon(coupon)) continue;
    const previous = best.get(slug);
    // Prefer a broad service-fee code over one specific event when both are
    // current; never revive a missing/expired code to fill an editorial slot.
    if (!previous || (slug === "kassir-ru" && kassirRank(coupon) < kassirRank(previous))) best.set(slug, coupon);
  }
  const primary = HOME_ORDER.flatMap(slug => best.get(slug) ? [best.get(slug)!] : []).slice(0, limit);
  const excludedStores = new Set(primary.map(c => c.store.slug));
  const hotDeals = pickExpiringDeals(safe.filter(c => !excludedStores.has(c.store.slug)), limit);
  for (const coupon of hotDeals) excludedStores.add(coupon.store.slug);

  const featuredCoupons = [...primary];
  for (const coupon of eligible) {
    if (featuredCoupons.length >= limit) break;
    if (excludedStores.has(coupon.store.slug)) continue;
    featuredCoupons.push(coupon);
    excludedStores.add(coupon.store.slug);
  }
  return { featuredCoupons, hotDeals };
}
