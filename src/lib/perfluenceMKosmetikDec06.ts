import type { Coupon } from "@/lib/types";
import { STABLE_STORES } from "@/lib/stableStores";

/** Renewed M.Kosmetik website placement approved on 2026-12-06 (Post #17548477). */
export const M_KOSMETIK_DEC06_LINK = "https://mgntksm1.prfl.me/sites/6i3lek?erid=2RanymwWofA";
export const M_KOSMETIK_DEC06_ERID = "2RanymwWofA";
export const M_KOSMETIK_DEC06_LEGAL = 'Реклама. АО "Тандер", ИНН 2310031475. erid: 2RanymwWofA';

export const M_KOSMETIK_DEC06_AFFILIATE: Coupon["affiliate"] = {
  link: M_KOSMETIK_DEC06_LINK,
  landingLink: M_KOSMETIK_DEC06_LINK,
  ordMarker: M_KOSMETIK_DEC06_ERID,
  ordText: M_KOSMETIK_DEC06_LEGAL,
};

const M_KOSMETIK_STORE: Coupon["store"] = {
  ...STABLE_STORES["m-kosmetik"],
  activeBloggers: STABLE_STORES["m-kosmetik"]?.activeBloggers ?? 8083,
};

export const M_KOSMETIK_DEC06_OFFERS: Coupon[] = [
  {
    id: 254812061,
    promocode: {
      id: 254812061,
      code: "PK4GMWJUK",
      bonusName: "Скидка 51% на первый заказ от 1 500 ₽ в приложении «Магнит Доставка»",
      terms:
        "Промокод PK4GMWJUK даёт скидку 51% на первый заказ от 1 500 ₽ в приложении «Магнит Доставка» (раздел М.Косметик). Действует до 31 декабря 2026 года 23:59 МСК.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "Только первый заказ",
      minimumOrder: { value: 1500, currency: "RUB" },
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: M_KOSMETIK_STORE,
    affiliate: M_KOSMETIK_DEC06_AFFILIATE,
    extraLinks: [],
  },
  {
    id: 254812062,
    promocode: {
      id: 254812062,
      code: "Декабрь",
      bonusName: "Скидка 41% от 1 500 ₽ на каждый заказ из подборки «Магнит» в М.Косметик",
      terms:
        "Промокод Декабрь даёт скидку 41% при заказе от 1 500 ₽ на каждый заказ из подборки «Магнит» в разделе М.Косметик приложения «Магнит Доставка». Действует до 8 декабря 2026 года 23:59 МСК.",
      expires: "2026-12-08T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "На каждый заказ",
      minimumOrder: { value: 1500, currency: "RUB" },
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: M_KOSMETIK_STORE,
    affiliate: M_KOSMETIK_DEC06_AFFILIATE,
    extraLinks: [],
  },
];
