import type { Coupon } from "@/lib/types";
import { perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";

// #17626751 was confirmed Published at 15:38 MSK on 29 Dec. A second
// signed review at 18:52 confirmed both posts Published through 31 Dec;
// the newer #17658115 is the single website placement from that moment.
export const SUNLIGHT_DEC29_REVIEW_FROM = Date.parse("2026-12-29T15:38:00+03:00");
export const SUNLIGHT_DEC29_ROTATION_FROM = Date.parse("2026-12-29T18:52:00+03:00");
const previousExpiry = "2026-12-28T23:59:59.999+03:00";
const priorRenewedExpiry = "2026-12-29T23:59:59.999+03:00";
// Source bonus cutoff precedes tracking end (28 Jan 2027).
const renewedExpiry = "2026-12-31T23:59:59.999+03:00";
const href = "https://sunlight.prfl.me/sites/0r45r7?erid=2Ranyo7WVqE";
const newHref = "https://sunlight.prfl.me/sites/pb18wl?erid=2RanymoyAhJ";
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
  if (now < SUNLIGHT_DEC29_ROTATION_FROM)
    return { ...c, promocode: { ...c.promocode, expires: priorRenewedExpiry } };
  // Preserve the eight existing public card identities and audited exact terms
  // (the widget's repeat_order=false contradicts explicit all-users eligibility).
  return { ...c, affiliate: { ...c.affiliate, link: newHref, landingLink: newHref,
    ordMarker: "2RanymoyAhJ", ordText: 'Реклама. ООО «Солнечный Свет», ИНН 7731316845. erid: 2RanymoyAhJ' },
    promocode: { ...c.promocode, expires: renewedExpiry } };
}

// Exact raw widget identities of #17658115 before the signed second review.
// The same raw rows remain diagnostic-only after rotation; their corrected
// canonical counterparts use the new published link and stable card IDs.
const sourceIds = new Map([
  ["pfnd92428",1765811517413], ["pfdc64274",1765811515523],
  ["pfd46400",1765811517415], ["pfnd82854",176581151741383],
  ["pfdc53396",176581151552385], ["pfd18869",176581151741587],
  ["pfdn87833",1765811517412], ["pfdn53615",176581151741290],
]);
export function isKnownSunlightDec29FeedIdentity(c: Coupon): boolean {
  return c.store.id === 1100 && c.store.slug === "sunlight-ru" &&
    c.affiliate.link === newHref && c.affiliate.ordMarker === "2RanymoyAhJ" &&
    sourceIds.get(c.promocode.code) === c.id;
}

// Only the exact reviewed/withdrawn personal codes on this merchant's
// Perfluence placements are superseded, never other merchants or Admitad.
// Keep this guard after the bonus cutoff so stale widget rows cannot revive.
export function isSunlightDec29SourceCopy(c: Coupon, now: number): boolean {
  if (!Number.isFinite(now) || now < SUNLIGHT_DEC29_ROTATION_FROM ||
      c.store.id !== 1100 || c.store.slug !== "sunlight-ru") return false;
  const code = c.promocode.code.trim().toLowerCase();
  if (!verifiedCodes.has(code) && code !== "pfnm26688" && code !== "pfny28746") return false;
  try {
    const link = new URL(c.affiliate.link);
    const channel = perfluencePlacementChannel(c.affiliate.link);
    return link.origin === "https://sunlight.prfl.me" && (channel === "website" || channel === "telegram");
  } catch { return false; }
}
