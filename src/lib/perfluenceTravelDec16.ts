import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import type { Coupon, Store } from "@/lib/types";

export const TRAVEL_DEC16_SLUG = "yandeks-puteshestviya";
const travelCode = "PF-CHUDO27-ASVQH";
const releaseFrom = Date.parse("2026-12-16T00:00:00+03:00");
const bookingFrom = Date.parse("2026-12-29T00:00:00+03:00");
const bookingEndsAt = "2027-01-09T23:59:59+03:00";
const bookingEnd = Date.parse(bookingEndsAt);
const link = "https://travelyandex.prfl.me/sites/ixnb85?erid=2RanymGo4Zz";
const affiliate = {
  link, landingLink: link, ordMarker: "2RanymGo4Zz",
  ordText: 'Реклама. ООО "ЯНДЕКС.ВЕРТИКАЛИ", ИНН 7704340327. erid: 2RanymGo4Zz',
};

export const TRAVEL_DEC16_TERMS = "Бронирование с 29 декабря 2026 года по 9 января 2027 года включительно. Проживание с 29 декабря 2026 года по 10 января 2027 года. Один раз на аккаунт. Не суммируется с баллами Яндекс Плюс.";

// The independently checked site placement is shown only on its own store page.
export function isTravelDec16Standalone(c: Coupon): boolean {
  return c.store.slug === TRAVEL_DEC16_SLUG && c.promocode.code.trim().toUpperCase() === travelCode;
}

export function travelDec16Offer(store: Store, now = Date.now()): { pending: boolean; coupon: Coupon } | null {
  if (store.slug !== TRAVEL_DEC16_SLUG || now < releaseFrom || now > bookingEnd ||
    isPausedPublisherStore(store.slug) || isPausedPublisherProject(1135) ||
    perfluencePlacementChannel(affiliate.link) !== "website" ||
    !isPublicPerfluenceWidgetCoupon({ affiliate }) || carriesOverduePlacement({ affiliate })) return null;
  const { name, slug, logo, category, categorySlug, about, conditions, site, activeBloggers } = store;
  const coupon: Coupon = {
    id: 17595158, store: { id: 1135, name, slug, logo, category, categorySlug, about, conditions, site, activeBloggers },
    promocode: {
      id: 17595158, code: travelCode, bonusName: "Скидка 15% до 2 000 ₽ на одно бронирование отеля",
      terms: `Для всех пользователей на сайте и в приложении. ${TRAVEL_DEC16_TERMS}`,
      expires: bookingEndsAt, isHit: false, isUniversal: true, isFirstOrderOnly: false,
      customerTypeLabel: "Одно бронирование", region: null, isBarcode: false, barcodeImage: null, group: "perfluence",
    },
    affiliate, extraLinks: [],
  };
  if (isExhaustedCode(coupon)) return null;
  return { pending: now < bookingFrom, coupon };
}
