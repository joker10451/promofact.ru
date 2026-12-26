import { isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPerfluencePartnerLink, isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import { STABLE_STORES } from "@/lib/stableStores";
import type { Coupon } from "@/lib/types";

// Verified 25 Dec in the authenticated promofact.ru account (3074542).
// The source placements are Scheduled, not reported as Published. Use
// only the new personal site codes and the verified nominal expiration.
// No tracking extension or permission for Telegram/YouTube is inferred.
const reviewedFrom = Date.parse("2026-12-25T14:01:00+03:00");
const end = (date: string) => date + "T23:59:59.999+03:00";
type Slug = "yandeks-puteshestviya" | "yandeks-tsvety" | "fmart" | "m-kosmetik";
type Placement = { slug: Slug; post: number; url: string; marker: string; legal: string };
const travel: Placement = { slug: "yandeks-puteshestviya", post: 17640213,
  url: "https://travelyandex.prfl.me/sites/jnxxoa", marker: "2RanymjP94g",
  legal: 'Реклама. ООО "ЯНДЕКС.ВЕРТИКАЛИ", ИНН 7704340327.' };
// Separate 26 Dec authenticated site post #17645277, notice #118945.
// Do not rotate the older distinct published site codes to this new link.
const travelDec26: Placement = { slug: "yandeks-puteshestviya", post: 17645277,
  url: "https://travelyandex.prfl.me/sites/mkixbj", marker: "2Ranynhdy7A",
  legal: 'Реклама. ООО "ЯНДЕКС.ВЕРТИКАЛИ", ИНН 7704340327.' };
const travelDec26Start = Date.parse("2026-12-26T14:30:00+03:00");
const flowers: Placement = { slug: "yandeks-tsvety", post: 17640218,
  url: "https://yaflowers.prfl.me/sites/yheddd", marker: "2Ranymum436",
  legal: 'Реклама. ООО "ЯНДЕКС.ЕДА", ИНН 9705114405.' };
const fmart: Placement = { slug: "fmart", post: 17640222,
  url: "https://fmart-flowers.prfl.me/sites/jw2iec", marker: "2Ranyn1h1AU",
  legal: 'Реклама. ООО "ФМАРТ" ОГРН 1237700524060 г. Москва' };
const kosmetik: Placement = { slug: "m-kosmetik", post: 17640225,
  url: "https://mgntksm1.prfl.me/sites/2ykolz", marker: "2RanynStnxL",
  legal: 'Реклама. АО "Тандер", ИНН 2310031475.' };
type Row = Placement & { index: number; code: string; title: string; terms: string;
  ends: string; starts?: number; audience: "first" | "all" | "first-one-repeat" | "one-order"; min?: number };
const definitions: readonly Row[] = [
  { ...travelDec26, index: 1, code: "PF-ZAGAR2O-VL9AA",
    title: "Скидка 20% на одно бронирование жилья (максимум 100 000 ₽), проживание 01.07–31.08.2027",
    terms: "Для всех пользователей приложения и сайта при бронировании отелей и иного жилья. Максимальная скидка 100 000 ₽. Бронирование с 26 декабря 2026 года, 00:01 МСК, по 27 декабря 2026 года, 23:59 МСК включительно; проживание с 01.07.2027 по 31.08.2027. Одно бронирование, одно применение на аккаунт. 100% предоплата. Не суммируется с баллами Яндекс Плюс.",
    starts: travelDec26Start, ends: end("2026-12-27"), audience: "one-order" },
  { ...travel, index: 1, code: "PF-SHASHLYK2O-T64QZ",
    title: "Скидка 20% на одно бронирование жилья (максимум 100 000 ₽), проживание 01–14.05.2027",
    terms: "Для всех пользователей приложения и сайта при бронировании отелей и иного жилья. Максимальная скидка 100 000 ₽. Бронирование с 00:01 до 23:59 МСК 25 декабря 2026 года включительно; проживание с 01.05.2027 по 14.05.2027. Одно бронирование, одно применение на аккаунт. 100% предоплата. Не суммируется с баллами Яндекс Плюс.",
    ends: end("2026-12-25"), audience: "one-order" },
  { ...flowers, index: 1, code: "mxd162",
    title: "Скидка 40% на первый заказ в приложении от 3 000 ₽ (максимум 1 200 ₽)",
    terms: "На первый заказ в приложении Яндекс Цветы. Минимальная сумма 3 000 ₽, максимальная скидка 1 200 ₽.",
    ends: end("2026-12-27"), audience: "first", min: 3000 },
  { ...fmart, index: 1, code: "FMPE10000cbak",
    title: "Скидка 1 000 ₽ на первый или один повторный заказ букетов от 3 000 ₽",
    terms: "На первый или один повторный заказ букетов на сайте fmart-flowers.ru. Не суммируется с другими промокодами и сертификатами.",
    ends: end("2026-12-27"), audience: "first-one-repeat", min: 3000 },
  { ...fmart, index: 2, code: "FMPE25mjwz9",
    title: "Скидка 25% на первый или один повторный заказ (максимум 700 ₽)",
    terms: "На первый или один повторный заказ. Максимальная скидка 700 ₽.",
    ends: end("2026-12-31"), audience: "first-one-repeat" },
  { ...kosmetik, index: 1, code: "25DFKI3VCN",
    title: "Скидка 42% на один любой заказ в Магнит Доставка от 2 500 ₽ (максимум 2 000 ₽)",
    terms: "На один любой заказ в Магнит Доставка от 2 500 ₽. Максимальная скидка 2 000 ₽. Суммируется с другими акциями. Только 25 декабря 2026 года.",
    ends: end("2026-12-25"), audience: "one-order", min: 2500 },
  { ...kosmetik, index: 2, code: "Гирлянда",
    title: "Скидка 41% на каждый заказ от 1 500 ₽ на подборку М.Косметик",
    terms: "На каждый заказ от 1 500 ₽ на подборку «Магнит», раздел М.Косметик.",
    ends: end("2026-12-29"), audience: "all", min: 1500 },
];

const labels = {
  first: "1-й заказ", all: "Для всех пользователей",
  "first-one-repeat": "Первый или один повторный заказ", "one-order": "Для всех пользователей, одно применение",
} as const;
const reviewed: Coupon[] = definitions.map(r => {
  const store = STABLE_STORES[r.slug];
  const id = r.post * 1000 + r.index;
  const link = r.url + "?erid=" + r.marker;
  return { id, store: { ...store, activeBloggers: store.activeBloggers ?? 0 },
    promocode: { id, code: r.code, bonusName: r.title, terms: r.terms,
      expires: r.ends, isHit: false, isUniversal: r.audience === "all" || r.audience === "one-order",
      isFirstOrderOnly: r.audience === "first", customerTypeLabel: labels[r.audience],
      minimumOrder: r.min ? { value: r.min, currency: "RUB" } : null,
      region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence" },
    affiliate: { link, landingLink: link, ordMarker: r.marker, ordText: r.legal + " erid: " + r.marker },
    extraLinks: [] };
});
const key = (c: Coupon) => c.store.id + ":" + c.store.slug + ":" + c.promocode.code.trim().toUpperCase();
const byCode = new Map(reviewed.map((c, i) => [key(c), { coupon: c, starts: definitions[i].starts ?? reviewedFrom }]));

/** Keep same-code raw site/TG copies out of the public catalog, including
 * after expiry, without changing unrelated codes or their historic reports.
 * A distinct later website issue remains subject to ordinary review. The
 * known path with a conflicting marker is not a new legitimate placement. */
export function supersededByDec25SitePlacement(c: Coupon, now = Date.now()): boolean {
  if (!Number.isFinite(now) || now < reviewedFrom || !isPerfluencePartnerLink(c.affiliate.link)) return false;
  const match = byCode.get(key(c));
  if (!match || now < match.starts) return false;
  const channel = perfluencePlacementChannel(c.affiliate.link);
  if (channel === "telegram") return true;
  if (channel !== "website") return false;
  const actual = new URL(c.affiliate.link);
  const known = new URL(match.coupon.affiliate.link);
  return actual.origin === known.origin && actual.pathname === known.pathname;
}

export function getReviewedDec25SitePlacements(now = Date.now()): Coupon[] {
  return reviewed.filter((c, i) => now >= (definitions[i].starts ?? reviewedFrom) && isCouponActive(c.promocode.expires, now) &&
    !isPausedPublisherStore(c.store.slug) && !isPausedPublisherProject(c.store.id) &&
    !carriesOverduePlacement(c) && !isExhaustedCode(c) &&
    perfluencePlacementChannel(c.affiliate.link) === "website" && isPublicPerfluenceWidgetCoupon(c));
}

/** Exact canonical site row only; never grant a broad allowlist exception. */
export function isReviewedDec25SitePlacement(c: Coupon, now = Date.now()): boolean {
  const match = getReviewedDec25SitePlacements(now).find(r => key(r) === key(c));
  return Boolean(match && c.id === match.id && c.promocode.id === match.promocode.id &&
    c.affiliate.link === match.affiliate.link && c.affiliate.landingLink === match.affiliate.landingLink &&
    c.affiliate.ordMarker === match.affiliate.ordMarker && c.affiliate.ordText === match.affiliate.ordText &&
    c.promocode.expires === match.promocode.expires && c.promocode.bonusName === match.promocode.bonusName &&
    c.promocode.terms === match.promocode.terms && c.promocode.isUniversal === match.promocode.isUniversal &&
    c.promocode.isFirstOrderOnly === match.promocode.isFirstOrderOnly &&
    c.promocode.customerTypeLabel === match.promocode.customerTypeLabel &&
    JSON.stringify(c.promocode.minimumOrder ?? null) === JSON.stringify(match.promocode.minimumOrder ?? null));
}
