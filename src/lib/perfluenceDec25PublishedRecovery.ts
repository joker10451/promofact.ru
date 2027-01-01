import { expiryTimestamp, isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPerfluencePartnerLink, isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import { STABLE_STORES } from "@/lib/stableStores";
import type { Coupon } from "@/lib/types";

// Existing Published website placements confirmed 25 Dec in account 3074542.
// Avito #17626795, notice #118783: promotional trip window 23–29 Dec;
// tracking through 22 Jan. Fish #17540776, notice #118500: corrected
// SPTB1068 minimum. Code expiry 31 Jan but tracking ends 3 Jan; retain only
// through 31 Dec 23:59 MSK, as for the other two codes of this same placement.
// Rechecked 1 Jan 2027: SITE account 3074542 approved, same published post,
// exact three codes active until 31 Jan, tracking DATE-only 3 Jan. Restore
// the same identities only from the new review until 2 Jan 23:59:59.999 MSK.
const fishJan01ReviewStart = Date.parse("2027-01-01T18:33:00+03:00");
const reviewedFrom = Date.parse("2026-12-25T15:27:00+03:00");
const avitoLink = "https://avito.prfl.me/sites/sh1ilg?erid=2RanynQ1BRW";
const fishLink = "https://vipfish1.prfl.me/sites/uhb8g1?erid=2RanykqA4ya";
const fishCodes = ["SPTB1068", "УГОРЬ549", "ТЕМПУРА291"] as const;
const end = (date: string) => date + "T23:59:59.999+03:00";
function make(id: number, slug: string, code: string, title: string, terms: string, expires: string,
  min: number, audience: "all" | "first" | "one-booking", link: string, marker: string, legal: string): Coupon {
  const store = STABLE_STORES[slug];
  return { id, store: { ...store, activeBloggers: store.activeBloggers ?? 0 },
    promocode: { id, code, bonusName: title, terms, expires, isHit: false,
      isUniversal: audience === "all", isFirstOrderOnly: audience === "first",
      customerTypeLabel: audience === "one-booking" ? "Одно первое или повторное бронирование" : audience === "first" ? "1-й заказ" : "На каждый заказ",
      minimumOrder: { value: min, currency: "RUB" }, region: slug === "vazhnaya-ryba" ? "Санкт-Петербург" : "RU",
      isBarcode: false, barcodeImage: null, group: "perfluence" },
    affiliate: { link, landingLink: link, ordMarker: marker, ordText: legal }, extraLinks: [] };
}
const avito = make(17626795, "avito-puteshestviya", "",
  "Скидка 5 000 ₽ на одно первое или повторное оплаченное бронирование жилья от 40 000 ₽",
  "Для поездок с 23 по 29 декабря 2026 года включительно при стоимости бронирования от 40 000 ₽ на сайте или в приложении Авито. Скидка на одно первое или повторное оплаченное бронирование применяется автоматически, промокод не нужен, суммируется с другими скидками. Если сумма не изменилась, проверьте чат поддержки Авито. Полные правила: https://www.avito.ru/legal/promo/affmarketing_discount_rules/.",
  end("2026-12-29"), 40000, "one-booking", avitoLink, "2RanynQ1BRW",
  'Реклама. ООО "КЕХ еКоммерц", ИНН 7710668349, ОГРН 5077746422859 erid: 2RanynQ1BRW');
const fish = ([
  ["SPTB1068", "Скидка 15% при каждом заказе от 5 499 ₽", "Скидка 15% при каждом заказе от 5 499 ₽.", 5499, "all"],
  ["УГОРЬ549", "Запечённый ролл «Угорь» в подарок при каждом заказе от 3 999 ₽", "Запечённый ролл «Угорь» в подарок при каждом заказе от 3 999 ₽.", 3999, "all"],
  ["ТЕМПУРА291", "Ролл с креветкой темпура и соусом манго в подарок при первом заказе от 2 999 ₽", "Ролл с креветкой темпура и соусом манго в подарок при первом заказе от 2 999 ₽.", 2999, "first"],
] as const).map(([code, title, terms, min, audience], i) => make(17540776 * 1000 + i + 1, "vazhnaya-ryba", code, title, terms,
  end("2026-12-31"), min, audience, fishLink, "2RanykqA4ya", "Реклама. ООО «КЕЙТЕРИНГ-РЕНТ», ИНН 7804597213. erid: 2RanykqA4ya"));
const exactStore = (c: Coupon, r: Coupon) => c.store.id === r.store.id && c.store.slug === r.store.slug;
const sameKnownPath = (a: string, b: string) => {
  const x = new URL(a), y = new URL(b);
  return x.origin === y.origin && x.pathname === y.pathname;
};
function isAvitoSource(c: Coupon): boolean {
  // No-code offers cannot be matched by an empty code alone: keep all other
  // Avito campaigns, including distinct placements sharing the project.
  return exactStore(c, avito) && c.id === avito.id && !c.promocode.code.trim() &&
    isPerfluencePartnerLink(c.affiliate.link) && sameKnownPath(c.affiliate.link, avitoLink);
}
function isExactAvitoWidgetSource(c: Coupon): boolean {
  return isAvitoSource(c) && c.affiliate.link === avitoLink && c.affiliate.ordMarker === avito.affiliate.ordMarker &&
    (c.affiliate.landingLink === avitoLink || c.affiliate.landingLink === "https://avito.ru/c/Bb254PeKnbbrn8nddqs") && isPublicPerfluenceWidgetCoupon(c);
}
export function supersededByPublishedRecovery(c: Coupon, now = Date.now()): boolean {
  if (!Number.isFinite(now) || now < reviewedFrom || !isPerfluencePartnerLink(c.affiliate.link)) return false;
  if (isAvitoSource(c)) return true;
  if (!exactStore(c, fish[0]) || !fishCodes.some(code => code === c.promocode.code.trim().toUpperCase())) return false;
  const actual = new URL(c.affiliate.link);
  if (actual.origin !== new URL(fishLink).origin) return false;
  return perfluencePlacementChannel(c.affiliate.link) === "telegram" || sameKnownPath(c.affiliate.link, fishLink);
}
export function getReviewedPublishedRecovery(raw: readonly Coupon[] = [], now = Date.now()): Coupon[] {
  // Preserve the established Dec23 rule: an exact Avito widget source can
  // shorten, never extend the independent deadline. A malformed exact date
  // fails closed. Missing source is the specific recovery case.
  let expires = avito.promocode.expires;
  for (const c of raw.filter(isExactAvitoWidgetSource)) {
    const ts = expiryTimestamp(c.promocode.expires);
    if ((!Number.isFinite(ts) && ts !== Infinity) || ts < expiryTimestamp(expires)) expires = c.promocode.expires;
  }
  const reviewedFish = now >= fishJan01ReviewStart ? fish.map(c => ({ ...c, promocode: { ...c.promocode, expires: end("2027-01-02") } })) : fish;
  const rows = [{ ...avito, promocode: { ...avito.promocode, expires } }, ...reviewedFish];
  return rows.filter(c => now >= reviewedFrom && isCouponActive(c.promocode.expires, now) &&
    !isPausedPublisherStore(c.store.slug) && !isPausedPublisherProject(c.store.id) &&
    !carriesOverduePlacement(c) && !isExhaustedCode(c) && perfluencePlacementChannel(c.affiliate.link) === "website" && isPublicPerfluenceWidgetCoupon(c));
}
export function isReviewedPublishedRecovery(c: Coupon, now = Date.now()): boolean {
  const match = getReviewedPublishedRecovery([], now).find(r => exactStore(c, r) && c.id === r.id);
  if (!match) return false;
  const p = c.promocode, q = match.promocode;
  const expiryMatches = match.id === avito.id ? Number.isFinite(expiryTimestamp(p.expires)) &&
    expiryTimestamp(p.expires) <= expiryTimestamp(q.expires) && isCouponActive(p.expires, now) : p.expires === q.expires;
  return expiryMatches && p.id === q.id && p.code === q.code && p.bonusName === q.bonusName && p.terms === q.terms &&
    p.isUniversal === q.isUniversal && p.isFirstOrderOnly === q.isFirstOrderOnly && p.customerTypeLabel === q.customerTypeLabel &&
    p.region === q.region && p.group === q.group && p.isBarcode === q.isBarcode && p.barcodeImage === q.barcodeImage &&
    JSON.stringify(p.minimumOrder) === JSON.stringify(q.minimumOrder) && c.affiliate.link === match.affiliate.link &&
    c.affiliate.landingLink === match.affiliate.landingLink && c.affiliate.ordMarker === match.affiliate.ordMarker &&
    c.affiliate.ordText === match.affiliate.ordText;
}
