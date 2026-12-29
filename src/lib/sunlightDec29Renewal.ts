import type { Coupon } from "@/lib/types";

// Published website post #17626751, rechecked 29 Dec 2026 at 15:38 MSK.
// All eight same personal codes and the same marker are valid through 29 Dec
// 23:59 Moscow. Tracking continues to 22 Jan 2027, so the bonus cutoff wins.
// Preserve the original review dates and identities before this verification.
export const SUNLIGHT_DEC29_REVIEW_FROM = Date.parse("2026-12-29T15:38:00+03:00");
const previousExpiry = "2026-12-28T23:59:59.999+03:00";
const renewedExpiry = "2026-12-29T23:59:59.999+03:00";
const href = "https://sunlight.prfl.me/sites/0r45r7?erid=2Ranyo7WVqE";
const verifiedCodes = new Set([
  "pfnd82854", "pfdc53396", "pfd18869", "pfdn87833",
  "pfnd92428", "pfdc64274", "pfd46400", "pfdn53615",
]);

export function renewSunlightDec29Offer(c: Coupon, now: number): Coupon {
  if (!Number.isFinite(now) || now < SUNLIGHT_DEC29_REVIEW_FROM ||
      c.store.id !== 1100 || c.store.slug !== "sunlight-ru" ||
      c.affiliate.link !== href || c.affiliate.landingLink !== href ||
      c.affiliate.ordMarker !== "2Ranyo7WVqE" ||
      !verifiedCodes.has(c.promocode.code) ||
      c.promocode.expires !== previousExpiry) return c;
  return { ...c, promocode: { ...c.promocode, expires: renewedExpiry } };
}

// Separate auto-fed post #17658115 was still an unapproved draft at review.
// Suppress only these exact source identities in public views; retain raw
// audit records and never extend the published placement's approval to it.
const draftHref = "https://sunlight.prfl.me/sites/pb18wl?erid=2RanymoyAhJ";
const draftIds = new Map([
  ["pfnd92428",1765811517413], ["pfdc64274",1765811515523],
  ["pfd46400",1765811517415], ["pfnd82854",176581151741383],
  ["pfdc53396",176581151552385], ["pfd18869",176581151741587],
  ["pfdn87833",1765811517412], ["pfdn53615",176581151741290],
]);
export function isUnapprovedSunlightDec29Draft(c: Coupon): boolean {
  return c.store.id === 1100 && c.store.slug === "sunlight-ru" &&
    c.affiliate.link === draftHref && c.affiliate.ordMarker === "2RanymoyAhJ" &&
    draftIds.get(c.promocode.code) === c.id;
}
