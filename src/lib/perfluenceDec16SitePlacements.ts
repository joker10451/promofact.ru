import { isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import type { Affiliate, Coupon, Store } from "@/lib/types";

const from = Date.parse("2026-12-16T00:00:00+03:00");
const expires = "2026-12-31T23:59:59+03:00";

function siteAffiliate(href: string, marker: string, advertiser: string): Affiliate {
  const url = new URL(href);
  url.searchParams.set("erid", marker);
  return { link: url.href, landingLink: url.href, ordMarker: marker, ordText: advertiser + " erid: " + marker };
}

const placements = {
  "m-kosmetik": {
    project: 2548,
    id: 17595105,
    code: "MKDFPXX17",
    bonusName: "Скидка 41% на один любой заказ от 2 500 ₽ в приложении «Магнит Доставка»",
    terms: "Скидка 41% на один любой заказ от 2 500 ₽ в разделе М.Косметик в приложении «Магнит Доставка». Максимальная скидка — 1 100 ₽. Промокод действует по 31 декабря 2026 года включительно.",
    label: "На один любой заказ",
    first: false,
    min: 2500,
    affiliate: siteAffiliate("https://mgntksm1.prfl.me/sites/8xgeqd", "2RanynojeWp", 'Реклама. АО "Тандер", ИНН 2310031475.'),
  },
  "kassir-ru": {
    project: 2533,
    id: 17595106,
    code: "NPP1580",
    bonusName: "Скидка 60% на сервисный сбор на первый заказ",
    terms: "Скидка 60% только на сервисный сбор, а не на стоимость билета. Первый заказ определяется по адресу электронной почты: по этому адресу раньше не должно быть заказов. Акция действует по 31 декабря 2026 года включительно.",
    label: "Только первый заказ",
    first: true,
    min: null,
    affiliate: siteAffiliate("https://kssr.prfl.me/sites/jc8ldt", "2Ranynrhd5W", 'Реклама. ООО "Кассир.Ру-Национальный Билетный Оператор", ИНН 7841075409.'),
  },
} as const;

// These freshly issued placements run on the two standalone store pages.
// Prefer the confirmed site record for this exact code until its published expiry.
export function withDec16SitePlacement<T extends Store & { coupons: Coupon[] }>(store: T, now = Date.now()): T {
  const p = placements[store.slug as keyof typeof placements];
  if (!p || now < from || !isCouponActive(expires, now) || isPausedPublisherStore(store.slug) || isPausedPublisherProject(p.project)) return store;
  const { coupons: existingCoupons, ...baseStore } = store;
  const coupon: Coupon = {
    id: p.id,
    store: { ...baseStore, id: p.project },
    promocode: {
      id: p.id, code: p.code, bonusName: p.bonusName, terms: p.terms, expires, isHit: false,
      isUniversal: !p.first, isFirstOrderOnly: p.first, customerTypeLabel: p.label,
      minimumOrder: p.min === null ? null : { value: p.min, currency: "RUB" },
      region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence",
    },
    affiliate: p.affiliate,
    extraLinks: [],
  };
  if (perfluencePlacementChannel(coupon.affiliate.link) !== "website" || !isPublicPerfluenceWidgetCoupon(coupon) || carriesOverduePlacement(coupon) || isExhaustedCode(coupon)) return store;
  return { ...store, coupons: [coupon, ...existingCoupons.filter(c => c.promocode.code.trim().toUpperCase() !== p.code)] };
}

export const DENTAL_SITE_AFFILIATE = siteAffiliate(
  "https://sberanalizy.prfl.me/sites/owp2ch",
  "2RanynaPkyi",
  "Реклама. ООО «Докдок» ИНН 9710011437.",
);
export const DENTAL_REVIEW_BY = "2026-12-23T23:59:59+03:00";
export function isDentalPlacementLive(now = Date.now()): boolean {
  // Partner did not publish an end date. Fail closed at our internal review deadline.
  return now >= from && now <= Date.parse(DENTAL_REVIEW_BY) && !isPausedPublisherProject(2451) &&
    perfluencePlacementChannel(DENTAL_SITE_AFFILIATE.link) === "website" &&
    isPublicPerfluenceWidgetCoupon({ affiliate: DENTAL_SITE_AFFILIATE }) &&
    !carriesOverduePlacement({ affiliate: DENTAL_SITE_AFFILIATE });
}
