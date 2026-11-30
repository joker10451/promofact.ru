import type { Coupon } from "@/lib/types";
import { STABLE_STORES } from "@/lib/stableStores";

/** Publisher-supplied website placement; retains stricter same-code widget conditions. */
export const YANDEX_PLUS_NOV30_SITE_LINK = "https://yaplus45.prfl.me/sites/yl3bv1?erid=2RanyneTsP2";
export const YANDEX_PLUS_NOV30_ERID = "2RanyneTsP2";
export const YANDEX_PLUS_NOV30_ORD = "Реклама. ООО «ЯНДЕКС» ИНН 7736207543. erid: 2RanyneTsP2";

export const YANDEX_PLUS_NOV30_WEBSITE_OFFER: Coupon = {
  id: 826113101,
  promocode: {
    id: 826113101, code: "2DPEP4GFQF",
    bonusName: "45 дней Яндекс Плюс бесплатно или 30 дней за 1 ₽",
    terms: "45 дней доступа к Яндекс Плюс бесплатно для новых пользователей или 30 дней за 1 ₽ для пользователей без активной мультиподписки. Вариант 30 дней за 1 ₽ доступен тем, кто не пользовался сервисом более 30 дней и ранее не использовал услугу реактивации за 1 ₽. Промокод 2DPEP4GFQF действует до 31 декабря 2026 года, 23:59 МСК. Применимость к аккаунту, необходимость привязки карты и стоимость автопродления проверяйте до активации.",
    expires: "2026-12-31T23:59:59+03:00", isHit: false, isUniversal: false,
    isFirstOrderOnly: false, customerTypeLabel: "Новые пользователи или без активной подписки — по условиям",
    region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence",
  },
  store: { ...STABLE_STORES["yandex-plus"], activeBloggers: STABLE_STORES["yandex-plus"].activeBloggers ?? 0 },
  affiliate: {
    link: YANDEX_PLUS_NOV30_SITE_LINK, landingLink: YANDEX_PLUS_NOV30_SITE_LINK,
    ordMarker: YANDEX_PLUS_NOV30_ERID, ordText: YANDEX_PLUS_NOV30_ORD,
  },
  extraLinks: [],
};

export function isApprovedYandexPlusNov30WebsitePlacement(coupon: Coupon): boolean {
  const approved = YANDEX_PLUS_NOV30_WEBSITE_OFFER;
  return coupon.store.slug === "yandex-plus" && coupon.promocode.code.trim() === approved.promocode.code &&
    coupon.promocode.expires === approved.promocode.expires &&
    coupon.affiliate.link === YANDEX_PLUS_NOV30_SITE_LINK &&
    coupon.affiliate.landingLink === YANDEX_PLUS_NOV30_SITE_LINK &&
    coupon.affiliate.ordMarker === YANDEX_PLUS_NOV30_ERID &&
    coupon.affiliate.ordText === YANDEX_PLUS_NOV30_ORD;
}
