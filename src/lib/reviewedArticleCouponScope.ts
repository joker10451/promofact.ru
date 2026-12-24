import type { Coupon } from "@/lib/types";

// Only these reviewed articles use a strict placement scope. If an offer is
// gone from the active catalog or the website placement changes, do not insert
// an unrelated hit or silently advertise an old link in its place.
const reviewedOfferByArticle = {
  "promokody-start-ru-gayd-2026": {
    store: "start-ru", id: 1759577015586, code: "pf38bxpf773r",
    link: "https://start.prfl.me/sites/diaot6?erid=2RanymZBxtk", erid: "2RanymZBxtk",
  },
  "promokody-premier-podpiska": {
    store: "premier", id: 1752222115508, code: "55fnncd8",
    link: "https://premier.prfl.me/sites/ih509h?erid=2RanykmGgTn", erid: "2RanykmGgTn",
  },
} as const;

export function reviewedArticleCouponScope(articleSlug: string, activeCoupons: Coupon[]): Coupon[] {
  if (articleSlug === "promokody-dodo-pizza") return [];
  if (!Object.hasOwn(reviewedOfferByArticle, articleSlug)) return activeCoupons;
  const expected = reviewedOfferByArticle[articleSlug as keyof typeof reviewedOfferByArticle];
  return activeCoupons.filter((c) => c.store.slug === expected.store && c.id === expected.id &&
    c.promocode.code === expected.code && c.affiliate.link === expected.link &&
    c.affiliate.landingLink === expected.link &&
    c.affiliate.ordMarker === expected.erid && c.affiliate.ordText.includes(expected.erid));
}
