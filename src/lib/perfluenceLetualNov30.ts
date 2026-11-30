import type { Coupon } from "@/lib/types";
import { STABLE_STORES } from "@/lib/stableStores";

/** Website card supplied by the publisher on 30 November; publication is handled separately. */
export const LETUAL_NOV30_SITE_LINK = "https://letu.prfl.me/sites/z1q1jp?erid=2Ranymyura8";
export const LETUAL_NOV30_ERID = "2Ranymyura8";
export const LETUAL_NOV30_ORD = "Реклама. ООО «Алькор и Ко» ИНН 7729265128. erid: 2Ranymyura8";

const definitions = [
  {
    id: 826113001, code: "ZF121A16WYM", expires: "2026-12-31T23:59:59+03:00",
    bonusName: "Скидка 20% от 4 000 ₽, 30% от 7 000 ₽ и 40% от 12 000 ₽",
    terms: "Индивидуальный промокод ZF121A16WYM: скидка 20% при заказе от 4 000 ₽, 30% от 7 000 ₽ и 40% от 12 000 ₽ на первый и повторные заказы. Действует до 31 декабря 2026 года, 23:59 МСК. Проверьте применимость к выбранным товарам и итоговую скидку в корзине.",
    minimum: 4000,
  },
  {
    id: 826113002, code: "НАБЕРИ", expires: "2026-11-30T23:59:59+03:00",
    bonusName: "Скидка 6 000 ₽ от 10 000 ₽, 10 000 ₽ от 15 000 ₽, 20 000 ₽ от 30 000 ₽ и 35 000 ₽ от 50 000 ₽",
    terms: "Общий промокод НАБЕРИ: скидка 6 000 ₽ при заказе от 10 000 ₽, 10 000 ₽ от 15 000 ₽, 20 000 ₽ от 30 000 ₽ и 35 000 ₽ от 50 000 ₽ на первый и повторные заказы. Действует только до 30 ноября 2026 года, 23:59 МСК. Проверьте применимость к выбранным товарам и итоговую скидку в корзине.",
    minimum: 10000,
  },
  {
    id: 826113003, code: "БОЛЬШЕ", expires: "2026-11-30T23:59:59+03:00",
    bonusName: "Скидка 60% от 7 000 ₽",
    terms: "Общий промокод БОЛЬШЕ: скидка 60% при заказе от 7 000 ₽ на первый и повторные заказы. Действует только до 30 ноября 2026 года, 23:59 МСК. Проверьте применимость к выбранным товарам и итоговую скидку в корзине.",
    minimum: 7000,
  },
];

export const LETUAL_NOV30_WEBSITE_OFFERS: Coupon[] = definitions.map((offer) => ({
  id: offer.id,
  promocode: {
    id: offer.id, code: offer.code, bonusName: offer.bonusName, terms: offer.terms,
    expires: offer.expires, isHit: false, isUniversal: true, isFirstOrderOnly: false,
    customerTypeLabel: "Первый и повторный заказ", minimumOrder: { value: offer.minimum, currency: "RUB" },
    region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence",
  },
  store: { ...STABLE_STORES.letual, activeBloggers: STABLE_STORES.letual.activeBloggers ?? 0 },
  affiliate: {
    link: LETUAL_NOV30_SITE_LINK, landingLink: LETUAL_NOV30_SITE_LINK,
    ordMarker: LETUAL_NOV30_ERID, ordText: LETUAL_NOV30_ORD,
  },
  extraLinks: [],
}));

/** Accept this exact website placement, not other codes or a Telegram URL with its marker. */
export function isApprovedLetualNov30WebsitePlacement(coupon: Coupon): boolean {
  const approved = LETUAL_NOV30_WEBSITE_OFFERS.find((offer) => offer.promocode.code === coupon.promocode.code.trim());
  return Boolean(coupon.store.slug === "letual" && approved &&
    coupon.promocode.expires === approved.promocode.expires &&
    coupon.affiliate.link === LETUAL_NOV30_SITE_LINK &&
    coupon.affiliate.landingLink === LETUAL_NOV30_SITE_LINK &&
    coupon.affiliate.ordMarker === LETUAL_NOV30_ERID &&
    coupon.affiliate.ordText === LETUAL_NOV30_ORD);
}
