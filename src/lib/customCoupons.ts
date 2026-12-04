import type { Coupon } from "@/lib/types";
import { STABLE_STORES } from "@/lib/stableStores";
import { isCouponActive } from "@/lib/couponExpiry";
import { isPausedPublisherStore } from "@/lib/publisherPauses";
import { SBER_ANALIZY_NOV28_OFFERS, SBER_ANALIZY_OCT29_OFFERS } from "@/lib/perfluenceSberAnalizyOct29";
import pampaduOffersData from "@/data/pampadu-offers.json";
import { LETUAL_NOV30_WEBSITE_OFFERS } from "@/lib/perfluenceLetualNov30";
import { PERFLUENCE_NOV24_OFFERS } from "@/lib/perfluenceNov24Offers";
import { YANDEX_PLUS_NOV30_WEBSITE_OFFER } from "@/lib/perfluenceYandexPlusNov30";

/**
 * Approved Adjust website placement for Samokat (project 305, 35% first order).
 * GQCWSD2 and NVGBDBJS8 come directly from perfluence-feed.json.
 */
export const SAMOKAT_LINK =
  "https://vml8.adj.st/main?showcaseType=MINIMARKET&adj_t=14mofhu6&adj_campaign=CPA&adj_adgroup=3074542&adj_fallback=https%3A%2F%2Fsamokat.ru%3Futm_source%3Dperfluence%26utm_medium%3Dcpa%26utm_campaign%3D3074542&adj_redirect_macos=https%3A%2F%2Fsamokat.ru%3Futm_source%3Dperfluence%26utm_medium%3Dcpa%26utm_campaign%3D3074542&erid=2RanymVswDd";

const PAMPADU_COUPONS: Coupon[] = pampaduOffersData.offers.map((offer) => {
  const baseStore = STABLE_STORES[offer.storeSlug];
  if (!baseStore) {
    throw new Error(`Unknown Pampadu storeSlug "${offer.storeSlug}" in src/data/pampadu-offers.json`);
  }
  return {
    id: offer.id,
    promocode: {
      id: offer.id,
      code: offer.code,
      bonusName: offer.bonusName,
      terms: offer.terms,
      expires: offer.expires,
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: offer.customerTypeLabel,
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
      highlights: Array.isArray(offer.highlights) ? offer.highlights : undefined,
      productType:
        offer.productType === "credit" ||
        offer.productType === "debit" ||
        offer.productType === "installment" ||
        offer.productType === "rko" ||
        offer.productType === "loan"
          ? offer.productType
          : undefined,
    },
    store: {
      ...baseStore,
      activeBloggers: offer.activeBloggers ?? baseStore.activeBloggers ?? 0,
    },
    affiliate: {
      link: offer.link,
      landingLink: offer.landingLink,
      ordMarker: offer.ordMarker,
      ordText: offer.ordText,
    },
    extraLinks: [],
  };
});

/**
 * Custom catalog only holds:
 * 1. Structured Pampadu finance offers from src/data/pampadu-offers.json.
 * 2. Active website placements from Perfluence not present in the widget feed.
 * All stores available in perfluence-feed.json are served directly from the feed.
 */
const GETBLOGGER_COUPONS: Coupon[] = [
  {
    id: 7700003,
    promocode: {
      id: 7700003,
      code: "GBXIHEDV",
      bonusName: "Скидка по промокоду в РИВ ГОШ",
      terms: "Промокод GBXIHEDV применяется при оформлении онлайн-заказа в РИВ ГОШ. Проверьте перечень брендов-исключений и итоговую сумму в корзине.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: false,
      customerTypeLabel: "Уточните условия",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "getblogger",
    },
    store: { ...STABLE_STORES["riv-gosh"], activeBloggers: STABLE_STORES["riv-gosh"].activeBloggers ?? 0 },
    affiliate: {
      link: "https://gtblg.ru/BzARp?erid=2SDnjeLYrzQ",
      landingLink: "https://gtblg.ru/BzARp?erid=2SDnjeLYrzQ",
      ordMarker: "2SDnjeLYrzQ",
      ordText: "Реклама. ООО «АромаЛюкс», ИНН 7810022460. erid: 2SDnjeLYrzQ",
    },
    extraLinks: [],
  },
  {
    id: 7700004,
    promocode: {
      id: 7700004,
      code: "",
      bonusName: "Специальные предложения и скидки на AliExpress",
      terms: "Перейдите на AliExpress по партнёрской ссылке, чтобы активировать актуальные скидки и акции маркетплейса.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "Для всех покупателей",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "getblogger",
    },
    store: { ...STABLE_STORES["aliexpress"], activeBloggers: STABLE_STORES["aliexpress"].activeBloggers ?? 500 },
    affiliate: {
      link: "https://gtblg.ru/PldI8?erid=2SDnjepidLx",
      landingLink: "https://gtblg.ru/PldI8?erid=2SDnjepidLx",
      ordMarker: "2SDnjepidLx",
      ordText: "Реклама. ООО «АЛИБАБА.КОМ (РУ)», ИНН 7703380158. erid: 2SDnjepidLx",
    },
    extraLinks: [],
  },
];

export const CUSTOM_COUPONS: Coupon[] = [
  YANDEX_PLUS_NOV30_WEBSITE_OFFER,
  ...LETUAL_NOV30_WEBSITE_OFFERS,
  // Restore only the reviewed M.Kosmetik website placement, with its original expiry.
  ...PERFLUENCE_NOV24_OFFERS.filter(c => c.store.slug === "m-kosmetik" && c.id === 25482401),
  ...GETBLOGGER_COUPONS,
  ...PAMPADU_COUPONS,
  // Verified medical placements for SberZdorovie with mandatory contraindications marking
  ...SBER_ANALIZY_NOV28_OFFERS,
  ...SBER_ANALIZY_OCT29_OFFERS.filter(
    (c) => c.promocode.code === "SHD56E28" || c.promocode.code === "PERE7A4E5",
  ),
  {
    id: 1734561501,
    promocode: {
      id: 1734561501,
      code: "GZP8FU6",
      bonusName: "Скидка 35% от 1 000 ₽ на первый заказ",
      terms:
        "Промокод GZP8FU6: скидка 35% от 1 000 ₽ на первый заказ в Самокате (максимальная скидка 500 ₽). Промокод суммируется со скидками на товары внутри сервиса. При скидке более 35% на товары применяется наиболее выгодная цена. Действует до 30 ноября 2026 года 23:59 МСК.",
      expires: "2026-11-30T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: true,
      customerTypeLabel: "Первый заказ",
      minimumOrder: { value: 1000, currency: "RUB" },
      region: "Россия",
      isBarcode: false,
      barcodeImage: null,
      group: "Доставка продуктов",
    },
    store: {
      id: 305,
      name: "Самокат",
      slug: "samokat",
      logo: "/brands/samokat.png",
      category: "Доставка продуктов",
      categorySlug: "dostavka-produktov",
      about: "«Самокат» — сервис мгновенной доставки продуктов, готовой еды и полезных мелочей для дома от 15 минут.",
      conditions: "Промокод действует на первый заказ в приложении и на сайте Самоката. Суммируется со скидками на товары внутри каталога.",
      site: "https://samokat.ru",
      activeBloggers: 2500,
    },
    affiliate: {
      link: SAMOKAT_LINK,
      landingLink: SAMOKAT_LINK,
      ordMarker: "2RanymVswDd",
      ordText:
        "Реклама. Предложение действует с 15.10.2026 по 31.12.2026. Организатор: ООО «Умный ритейл», ИНН 7811657720. erid: 2RanymVswDd",
    },
    extraLinks: [],
  },
  {
    id: 82430035,
    promocode: {
      id: 82430035,
      code: "begrnta7swiz",
      bonusName: "35 дней подписки Иви бесплатно по промокоду",
      terms:
        "Промокод begrnta7swiz активируется до 31 декабря 2026 года включительно только для новых пользователей на территории РФ по специальной ссылке. 35 дней бесплатного пробного доступа. Требуется привязка банковской карты; при проверке карты возможно временное удержание с последующим возвратом. После окончания пробного периода подписка автоматически продлевается на 30 дней с оплатой согласно условиям Иви. Сервис 18+. Условия: www.ivi.ru/info/agreement.",
      expires: "2026-12-31",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "Только новые пользователи в РФ",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: { ...STABLE_STORES["ivi"], activeBloggers: STABLE_STORES["ivi"].activeBloggers ?? 0 },
    affiliate: {
      link: "https://ivi1.prfl.me/sites/xpmis8?erid=2RanynVXhiB",
      landingLink: "https://ivi1.prfl.me/sites/xpmis8?erid=2RanynVXhiB",
      ordMarker: "2RanynVXhiB",
      ordText: "Реклама. ivi.ru. erid: 2RanynVXhiB. Сервис 18+.",
    },
    extraLinks: [],
  },
  {
    id: 50029,
    promocode: {
      id: 50029,
      code: "",
      bonusName: "СберПрайм на 60 дней за 2 ₽ + 185 бонусов Спасибо в подарок",
      terms:
        "Подписка СберПрайм на 60 дней всего за 2 рубля и 185 бонусов Спасибо в приветствие! Повышенный кешбэк до 37% бонусами Спасибо за покупки в «Ашан», «Gloria Jeans», «Вкусно и точка». Действует для новых пользователей или клиентов без активной подписки более 150 дней при оплате картой Сбербанка.",
      expires: "2026-11-30T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "Новые пользователи или >150 дней без подписки",
      region: "RU",
      isBarcode: false,
      barcodeImage: "/images/sberprime.png",
      group: "perfluence",
    },
    store: {
      id: 5030,
      name: "СберПрайм",
      slug: "sberprime",
      logo: "https://favicon.yandex.net/favicon/v2/sberbank.ru?size=120",
      category: "Сервисы и подписки",
      categorySlug: "servisy-i-podpiski",
      about:
        "СберПрайм — единая подписка на сервисы: фильмы в Okko, музыка в Звуке, бесплатная доставка продуктов и повышенный кэшбэк бонусами Спасибо на покупки.",
      conditions: "Промокод не требуется. Перейдите по официальной ссылке и подключите подписку на 60 дней за 2 ₽.",
      site: "https://sberbank1.prfl.me/sites/96qfi8?erid=2RanynswGSF",
      activeBloggers: 15400,
    },
    affiliate: {
      link: "https://sberbank1.prfl.me/sites/96qfi8?erid=2RanynswGSF",
      landingLink: "https://sberbank1.prfl.me/sites/96qfi8?erid=2RanynswGSF",
      ordMarker: "2RanynswGSF",
      ordText: "Реклама. Рекламодатель — АО «ЦПЛ» (ОГРН: 1117746689840, г. Москва). erid: 2RanynswGSF",
    },
    extraLinks: [],
  },
  {
    id: 82643831,
    promocode: {
      id: 82643831,
      code: "СПАСИБО",
      bonusName: "Розыгрыш 18,5 млн бонусов Спасибо за вклад в Сбере",
      terms:
        "Откройте любой вклад в Сбере по ссылке и станьте участником розыгрыша 18,5 млн бонусов Спасибо. Всего 1000 победителей! Ставка до 13,5% годовых на срок 3–7 месяцев.",
      expires: "2026-11-30",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "Для всех клиентов",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: {
      ...STABLE_STORES["vklad-v-sbere"],
      activeBloggers: STABLE_STORES["vklad-v-sbere"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://sberbank1.prfl.me/sites/iqsdgq?erid=2RanykueVCo",
      landingLink: "https://sberbank1.prfl.me/sites/iqsdgq?erid=2RanykueVCo",
      ordMarker: "2RanykueVCo",
      ordText:
        "Реклама. Рекламодатель: ПАО Сбербанк. ИНН: 7707083893, Ген. лицензия ЦБ РФ № 1481 от 11.08.2015 г. erid: 2RanykueVCo",
    },
    extraLinks: [],
  },
  {
    id: 81483071,
    promocode: {
      id: 81483071,
      code: "PERFCITY107",
      bonusName: "Первая поездка в Ситидрайв: скидка 500 ₽ + сертификат 700 ₽ в OZON",
      terms:
        "Скидка 500 ₽ на первую поездку и сертификат на 700 ₽ в OZON по промокоду PERFCITY107 при заказе каршеринга Ситидрайв. Действует до 30 ноября 2026 года.",
      expires: "2026-11-30",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "Только первая поездка",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: { ...STABLE_STORES.citydrive, activeBloggers: STABLE_STORES.citydrive.activeBloggers ?? 0 },
    affiliate: {
      link: "https://citydrive.prfl.me/sites/uf2lsb?erid=2RanymUeEjv",
      landingLink: "https://citydrive.prfl.me/sites/uf2lsb?erid=2RanymUeEjv",
      ordMarker: "2RanymUeEjv",
      ordText:
        "Реклама. Рекламодатель: ООО «НТС», Москва, вн. тер. г. м. о. Филевский парк, пр-д Береговой, д. 5А, к. 1, помещ. 1/13. ИНН 7704314221, ОГРН 1157746368999, citydrive.ru — «Ситидрайв» сервис аренды автомобилей. 0+ erid: 2RanymUeEjv",
    },
    extraLinks: [],
  },
  // Verified promofact.ru site placements for PREMIER (project 812) — keeps /sites/ ERID separate from @smart_zakupka widget
  {
    id: 81202611271,
    promocode: {
      id: 81202611271,
      code: "yrgm69y3",
      bonusName: "65 дней доступа к PREMIER + RUTUBE или 15 дней за 1 ₽",
      terms:
        "Оформить бесплатный период на 65 дней доступа к сервисам PREMIER + RUTUBE или оформить подписку на 15 дней за 1 ₽ по промокоду yrgm69y3. Действует до 29 ноября 2026 года 23:59 МСК.",
      expires: "2026-11-29T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "Новым или без активной подписки",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: {
      ...STABLE_STORES["premier"],
      activeBloggers: STABLE_STORES["premier"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://premier.prfl.me/sites/9zztzk?erid=2RanymRJo7A",
      landingLink: "https://premier.prfl.me/sites/9zztzk?erid=2RanymRJo7A",
      ordMarker: "2RanymRJo7A",
      ordText: 'Реклама. Рекламодатель: ООО "ПРЕМЬЕР" 16+ ИНН 9702011190 erid: 2RanymRJo7A',
    },
    extraLinks: [],
  },
  {
    id: 81202611272,
    promocode: {
      id: 81202611272,
      code: "",
      bonusName: "70 дней доступа к PREMIER + RUTUBE или 15 дней за 1 ₽",
      terms:
        "Флеш-акция: оформите бесплатный период на 70 дней доступа к сервисам PREMIER + RUTUBE или подписку на 15 дней за 1 ₽ по ссылке. С 27 по 29 ноября 2026 года.",
      expires: "2026-11-29T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "Флеш-акция до 29 ноября",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: {
      ...STABLE_STORES["premier"],
      activeBloggers: STABLE_STORES["premier"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://premier.prfl.me/sites/ga7ey8?erid=2RanynPoPjz",
      landingLink: "https://premier.prfl.me/sites/ga7ey8?erid=2RanynPoPjz",
      ordMarker: "2RanynPoPjz",
      ordText: 'Реклама. Рекламодатель: ООО "ПРЕМЬЕР" 16+ ИНН 9702011190 erid: 2RanynPoPjz',
    },
    extraLinks: [],
  },
  {
    id: 99225601,
    promocode: {
      id: 99225601,
      code: "СТАРТ",
      bonusName: "Скидка до 20% на первый заказ в Золотом Яблоке",
      terms:
        "Промокод СТАРТ даёт скидку до 20% на первый оплаченный заказ от 500 ₽ при переходе по ссылке. Действует до 31 декабря 2026 года; проверяйте бренды-исключения в корзине.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ от 500 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["zolotoe-yabloko"],
      activeBloggers: STABLE_STORES["zolotoe-yabloko"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=2256&erid=2SDnjdg2ZZk&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/5uc2AHXO?erid=2SDnjdg2ZZk&siteId=30575",
      ordMarker: "2SDnjdg2ZZk",
      ordText: "Реклама. Золотое Яблоко erid: 2SDnjdg2ZZk",
    },
    extraLinks: [],
  },
  {
    id: 99225801,
    promocode: {
      id: 99225801,
      code: "РАСПРОДАЖА",
      bonusName: "Скидка на заказ в Ситилинк по акции «Остатки без недостатков»",
      terms:
        "Промокод РАСПРОДАЖА действует на акционные товары раздела «Остатки без недостатков» при переходе по ссылке. Срок действия до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: false,
      customerTypeLabel: "Для всех покупателей",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["citilink"],
      activeBloggers: STABLE_STORES["citilink"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=2258&erid=2SDnjco8SfD&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/otOuXq4a?erid=2SDnjco8SfD&siteId=30575",
      ordMarker: "2SDnjco8SfD",
      ordText: "Реклама. Ситилинк erid: 2SDnjco8SfD",
    },
    extraLinks: [],
  },
  {
    id: 99299301,
    promocode: {
      id: 99299301,
      code: "WEBADV851",
      bonusName: "Скидка 20% на первый онлайн-заказ от 1 800 ₽ в Дикси",
      terms:
        "Промокод WEBADV851 даёт скидку 20% на первый онлайн-заказ от 1 800 ₽ при переходе по ссылке. Действует с 1 по 16 декабря 2026 года.",
      expires: "2026-12-16T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ от 1 800 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["diksi"],
      activeBloggers: STABLE_STORES["diksi"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=2993&erid=2SDnjcAhxtL&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/XREWbVkX?erid=2SDnjcAhxtL&siteId=30575",
      ordMarker: "2SDnjcAhxtL",
      ordText: "Реклама. Дикси erid: 2SDnjcAhxtL",
    },
    extraLinks: [],
  },
  {
    id: 99299302,
    promocode: {
      id: 99299302,
      code: "WEBADV1381",
      bonusName: "Скидка 15% при покупке от 1 500 ₽ в Дикси",
      terms:
        "Промокод WEBADV1381 даёт скидку 15% на онлайн-заказ от 1 500 ₽ при переходе по ссылке. Действует с 1 по 6 декабря 2026 года.",
      expires: "2026-12-06T23:59:59+03:00",
      isHit: false,
      isUniversal: false,
      isFirstOrderOnly: false,
      customerTypeLabel: "На заказ от 1 500 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["diksi"],
      activeBloggers: STABLE_STORES["diksi"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=2993&erid=2SDnjcAhxtL&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/XREWbVkX?erid=2SDnjcAhxtL&siteId=30575",
      ordMarker: "2SDnjcAhxtL",
      ordText: "Реклама. Дикси erid: 2SDnjcAhxtL",
    },
    extraLinks: [],
  },
  {
    id: 99232301,
    promocode: {
      id: 99232301,
      code: "1стрит70",
      bonusName: "Скидка 7% на товары по полной цене в Street Beat",
      terms:
        "Промокод 1стрит70 даёт скидку 7% на ассортимент без скидок (фулпрайс) при переходе по ссылке. Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "На товары без скидок",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["street-beat"],
      activeBloggers: STABLE_STORES["street-beat"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=2323&erid=25H8d7vbP8SRTvFaD7PaEE&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/xby9ifD4?erid=25H8d7vbP8SRTvFaD7PaEE&siteId=30575",
      ordMarker: "25H8d7vbP8SRTvFaD7PaEE",
      ordText: "Реклама. Street Beat erid: 25H8d7vbP8SRTvFaD7PaEE",
    },
    extraLinks: [],
  },
  {
    id: 99145501,
    promocode: {
      id: 99145501,
      code: "pampadu226h",
      bonusName: "Скидка 20% в Globus на подборку «Собственное производство» от 8 790 ₽",
      terms:
        "Промокод pampadu226h даёт скидку 20% на первый заказ от 8 790 ₽ на товары хиты продаж из подборки «Собственное производство» в онлайн-гипермаркете Globus. Действует до 25 декабря 2026 года.",
      expires: "2026-12-25T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ от 8 790 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["globus"],
      activeBloggers: STABLE_STORES["globus"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1455&erid=2SDnjceTx18&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/bWMiAufj?erid=2SDnjceTx18&siteId=30575",
      ordMarker: "2SDnjceTx18",
      ordText: "Реклама. Globus erid: 2SDnjceTx18",
    },
    extraLinks: [],
  },
  {
    id: 99145502,
    promocode: {
      id: 99145502,
      code: "a126sale",
      bonusName: "Скидка 12% при покупке от 5 500 ₽ в Globus",
      terms:
        "Промокод a126sale даёт скидку 12% на первый онлайн-заказ от 5 500 ₽ в Globus. Действует до 25 декабря 2026 года.",
      expires: "2026-12-25T23:59:59+03:00",
      isHit: false,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ от 5 500 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["globus"],
      activeBloggers: STABLE_STORES["globus"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1455&erid=2SDnjceTx18&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/bWMiAufj?erid=2SDnjceTx18&siteId=30575",
      ordMarker: "2SDnjceTx18",
      ordText: "Реклама. Globus erid: 2SDnjceTx18",
    },
    extraLinks: [],
  },
  {
    id: 99145503,
    promocode: {
      id: 99145503,
      code: "a8326sale",
      bonusName: "Скидка 8% на заказ от 6 790 ₽ в Globus",
      terms:
        "Промокод a8326sale даёт скидку 8% на один заказ от 6 790 ₽ в онлайн-гипермаркете Globus. Действует до 25 декабря 2026 года.",
      expires: "2026-12-25T23:59:59+03:00",
      isHit: false,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На заказ от 6 790 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["globus"],
      activeBloggers: STABLE_STORES["globus"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1455&erid=2SDnjceTx18&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/bWMiAufj?erid=2SDnjceTx18&siteId=30575",
      ordMarker: "2SDnjceTx18",
      ordText: "Реклама. Globus erid: 2SDnjceTx18",
    },
    extraLinks: [],
  },
  {
    id: 99127701,
    promocode: {
      id: 99127701,
      code: "SIMASL1K5V",
      bonusName: "Скидка до 10% на первый заказ от 1 000 ₽ в Сима-ленд",
      terms:
        "Промокод SIMASL1K5V даёт скидку до 10% на розничные цены при сумме заказа от 1 000 ₽ в Сима-ленд. Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ от 1 000 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["sima-land"],
      activeBloggers: STABLE_STORES["sima-land"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1277&erid=2SDnjdDT6zW&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/UEvGon5Y?erid=2SDnjdDT6zW&siteId=30575",
      ordMarker: "2SDnjdDT6zW",
      ordText: "Реклама. Сима-ленд erid: 2SDnjdDT6zW",
    },
    extraLinks: [],
  },
  {
    id: 99127702,
    promocode: {
      id: 99127702,
      code: "ПРИВЕТ",
      bonusName: "Скидка до 10% на первый заказ в Сима-ленд",
      terms:
        "Промокод ПРИВЕТ даёт скидку до 10% на первый заказ для новых покупателей Сима-ленд. Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: false,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "Для новых клиентов",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["sima-land"],
      activeBloggers: STABLE_STORES["sima-land"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1277&erid=2SDnjdDT6zW&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/UEvGon5Y?erid=2SDnjdDT6zW&siteId=30575",
      ordMarker: "2SDnjdDT6zW",
      ordText: "Реклама. Сима-ленд erid: 2SDnjdDT6zW",
    },
    extraLinks: [],
  },
  {
    id: 99147701,
    promocode: {
      id: 99147701,
      code: "PAMPADU10",
      bonusName: "Скидка 10% на смартфоны, умные устройства и аксессуары Xiaomi",
      terms:
        "Промокод PAMPADU10 даёт скидку 10% на смартфоны, умные устройства и аксессуары в официальном магазине Xiaomi (Россия). Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "На смартфоны и умные устройства",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["xiaomi"],
      activeBloggers: STABLE_STORES["xiaomi"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1477&erid=2SDnjdyhz8p&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/3cExYYb5?erid=2SDnjdyhz8p&siteId=30575",
      ordMarker: "2SDnjdyhz8p",
      ordText: "Реклама. Xiaomi erid: 2SDnjdyhz8p",
    },
    extraLinks: [],
  },
  {
    id: 99139601,
    promocode: {
      id: 99139601,
      code: "Pampadu",
      bonusName: "Скидка 25% при заказе от 1 990 ₽ в Домино Пицца",
      terms:
        "Промокод Pampadu даёт скидку 25% при заказе от 1 990 ₽ в Домино Пицца. Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "На заказ от 1 990 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["domino-pizza"],
      activeBloggers: STABLE_STORES["domino-pizza"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1396&erid=2bL9aMPo2e49hMef4pgyQk9mYq&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/HnjypHuC?erid=2bL9aMPo2e49hMef4pgyQk9mYq&siteId=30575",
      ordMarker: "2bL9aMPo2e49hMef4pgyQk9mYq",
      ordText: "Реклама. Домино Пицца erid: 2bL9aMPo2e49hMef4pgyQk9mYq",
    },
    extraLinks: [],
  },
  {
    id: 99139301,
    promocode: {
      id: 99139301,
      code: "NEWELEVEN500",
      bonusName: "Скидка 500 ₽ на первый заказ от 1 500 ₽ на AliExpress",
      terms:
        "Промокод NEWELEVEN500 даёт скидку 500 ₽ на первый оплаченный заказ от 1 500 ₽ на AliExpress. Действует с 30 ноября по 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ от 1 500 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["aliexpress"],
      activeBloggers: STABLE_STORES["aliexpress"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1393&erid=2SDnjcM2X3K&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/ogxM1Z3h?erid=2SDnjcM2X3K",
      ordMarker: "2SDnjcM2X3K",
      ordText: "Реклама. AliExpress erid: 2SDnjcM2X3K",
    },
    extraLinks: [],
  },
  {
    id: 99138501,
    promocode: {
      id: 99138501,
      code: "Pampadu",
      bonusName: "Скидка 10% на всё в Joom по промокоду",
      terms:
        "Промокод Pampadu даёт скидку 10% на оплаченные заказы на сайте и в приложении Joom. Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "Для всех покупателей",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["joom"],
      activeBloggers: STABLE_STORES["joom"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1385&erid=5jtCeReNwxHpfQTFuc3CS5J&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/D8zXi5ov?erid=5jtCeReNwxHpfQTFuc3CS5J&siteId=30575",
      ordMarker: "5jtCeReNwxHpfQTFuc3CS5J",
      ordText: "Реклама. Joom erid: 5jtCeReNwxHpfQTFuc3CS5J",
    },
    extraLinks: [],
  },
  {
    id: 99154101,
    promocode: {
      id: 99154101,
      code: "SOK2026",
      bonusName: "Скидка до 2 000 ₽ на заказ в Созвездии Красоты",
      terms:
        "Промокод SOK2026 даёт скидку до 2 000 ₽ на бьюти-гаджеты, косметику и приборы в магазине Созвездие Красоты. Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "На онлайн-заказ",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["sozvezdie-krasoty"],
      activeBloggers: STABLE_STORES["sozvezdie-krasoty"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1541&erid=2SDnjdx1WmG&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/PPinpsWA?erid=2SDnjdx1WmG&siteId=30575",
      ordMarker: "2SDnjdx1WmG",
      ordText: "Реклама. Созвездие Красоты erid: 2SDnjdx1WmG",
    },
    extraLinks: [],
  },
  {
    id: 99109901,
    promocode: {
      id: 99109901,
      code: "COUPONS",
      bonusName: "Скидка 1% на консольные игры, приставки и фигурки в ИгроРай",
      terms:
        "Промокод COUPONS даёт дополнительную скидку 1% на онлайн-заказ в магазине ИгроРай. Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: false,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "На онлайн-заказ",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "pampadu",
    },
    store: {
      ...STABLE_STORES["igroray"],
      activeBloggers: STABLE_STORES["igroray"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://trk.ppdu.ru/click?uid=263585&oid=1099&erid=2SDnjeU1sUG&siteId=30575",
      landingLink: "https://trk.ppdu.ru/click/0vTQKPz6?erid=2SDnjeU1sUG&siteId=30575",
      ordMarker: "2SDnjeU1sUG",
      ordText: "Реклама. ИгроРай erid: 2SDnjeU1sUG",
    },
    extraLinks: [],
  },
  {
    id: 307720261204,
    promocode: {
      id: 307720261204,
      code: "ALL35_4OBWEAPSJ",
      bonusName: "Скидка 35% на первый заказ в Netprint",
      terms:
        "Промокод ALL35_4OBWEAPSJ даёт скидку 35% на первый заказ фотопечати, фотокниг, календарей и сувениров в Netprint. Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: {
      ...STABLE_STORES["netprint"],
      activeBloggers: STABLE_STORES["netprint"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://ntprnt.prfl.me/sites/7mxtry?erid=2RanykzSpVz",
      landingLink: "https://ntprnt.prfl.me/sites/7mxtry?erid=2RanykzSpVz",
      ordMarker: "2RanykzSpVz",
      ordText: 'Реклама. ООО "Фотоэксперт", ИНН 7724709637. ОГРН 1097746355266 erid: 2RanykzSpVz',
    },
    extraLinks: [],
  },
  {
    id: 179020261204,
    promocode: {
      id: 179020261204,
      code: "PFNYYBQD",
      bonusName: "Скидка 20% на первый заказ от 4 000 ₽ в Ашане",
      terms:
        "Промокод PFNYYBQD даёт скидку 20% на первый онлайн-заказ от 4 000 ₽ на сайте или в приложении Ашан (максимальная скидка 850 ₽). Действует до 28 февраля 2027 года.",
      expires: "2027-02-28T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ от 4 000 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: {
      ...STABLE_STORES["ashan"],
      activeBloggers: STABLE_STORES["ashan"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://auchan.prfl.me/sites/jaty8g?erid=2RanynBt9Me",
      landingLink: "https://auchan.prfl.me/sites/jaty8g?erid=2RanynBt9Me",
      ordMarker: "2RanynBt9Me",
      ordText: 'Реклама. ООО "Ашан", ИНН 7703270067. erid: 2RanynBt9Me',
    },
    extraLinks: [],
  },
  {
    id: 4643202612041,
    promocode: {
      id: 4643202612041,
      code: "DSMM10LW33",
      bonusName: "Скидка 50% на первый заказ от 1 000 ₽ в Магнит Доставке (раздел «Мигом»)",
      terms:
        "Промокод DSMM10LW33 даёт скидку 50% на первый заказ от 1 000 ₽ в разделе «Мигом». Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ от 1 000 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: {
      ...STABLE_STORES["magnit-dostavka"],
      activeBloggers: STABLE_STORES["magnit-dostavka"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://mgnt2.prfl.me/sites/aw2t78?erid=2RanyoK7bkp",
      landingLink: "https://mgnt2.prfl.me/sites/aw2t78?erid=2RanyoK7bkp",
      ordMarker: "2RanyoK7bkp",
      ordText: 'Реклама. АО "Тандер", ИНН 2310031475. erid: 2RanyoK7bkp',
    },
    extraLinks: [],
  },
  {
    id: 4643202612042,
    promocode: {
      id: 4643202612042,
      code: "PLMGT8HZD",
      bonusName: "Скидка 35% на первый заказ от 1 200 ₽ в Магнит Экспресс и М.Косметик",
      terms:
        "Промокод PLMGT8HZD даёт скидку 35% на первый заказ от 1 200 ₽ в разделе «Экспресс» или «М.Косметик». Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: true,
      isUniversal: false,
      isFirstOrderOnly: true,
      customerTypeLabel: "На первый заказ от 1 200 ₽",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: {
      ...STABLE_STORES["magnit-dostavka"],
      activeBloggers: STABLE_STORES["magnit-dostavka"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://mgnt2.prfl.me/sites/aw2t78?erid=2RanyoK7bkp",
      landingLink: "https://mgnt2.prfl.me/sites/aw2t78?erid=2RanyoK7bkp",
      ordMarker: "2RanyoK7bkp",
      ordText: 'Реклама. АО "Тандер", ИНН 2310031475. erid: 2RanyoK7bkp',
    },
    extraLinks: [],
  },
  {
    id: 3247202612041,
    promocode: {
      id: 3247202612041,
      code: "PFA50OI0WU",
      bonusName: "50 дней подписки Магнит Плюс Премиум бесплатно",
      terms:
        "Промокод PFA50OI0WU открывает 50 дней подписки Магнит Плюс Премиум бесплатно для всех пользователей. Действует до 13 декабря 2026 года.",
      expires: "2026-12-13T23:59:59+03:00",
      isHit: true,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "Для всех пользователей",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: {
      ...STABLE_STORES["magnit-plus-premium"],
      activeBloggers: STABLE_STORES["magnit-plus-premium"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://mgntplus.prfl.me/sites/66fw5z?erid=2RanymDz9FJ",
      landingLink: "https://mgntplus.prfl.me/sites/66fw5z?erid=2RanymDz9FJ",
      ordMarker: "2RanymDz9FJ",
      ordText: 'Реклама. АО "Тандер", ИНН 2310031475. erid: 2RanymDz9FJ',
    },
    extraLinks: [],
  },
  {
    id: 4643202612043,
    promocode: {
      id: 4643202612043,
      code: "PFP3HIP5",
      bonusName: "45 дней подписки Магнит Плюс Премиум бесплатно",
      terms:
        "Промокод PFP3HIP5 открывает 45 дней подписки Магнит Плюс Премиум бесплатно для всех пользователей. Действует до 31 декабря 2026 года.",
      expires: "2026-12-31T23:59:59+03:00",
      isHit: false,
      isUniversal: true,
      isFirstOrderOnly: false,
      customerTypeLabel: "Для всех пользователей",
      region: "RU",
      isBarcode: false,
      barcodeImage: null,
      group: "perfluence",
    },
    store: {
      ...STABLE_STORES["magnit-plus-premium"],
      activeBloggers: STABLE_STORES["magnit-plus-premium"].activeBloggers ?? 0,
    },
    affiliate: {
      link: "https://mgntplus.prfl.me/sites/8dx5jd?erid=2RanyoHdcUU",
      landingLink: "https://mgntplus.prfl.me/sites/8dx5jd?erid=2RanyoHdcUU",
      ordMarker: "2RanyoHdcUU",
      ordText: 'Реклама. АО "Тандер", ИНН 2310031475. erid: 2RanyoHdcUU',
    },
    extraLinks: [],
  },
];

const PUBLISH_FROM: Record<number, string> = {};

export function getCustomCoupons(now = Date.now()): Coupon[] {
  return CUSTOM_COUPONS.filter((c) => {
    if (isPausedPublisherStore(c.store.slug)) return false;
    const from = PUBLISH_FROM[c.id];
    if (from && now < new Date(from).getTime()) return false;
    return isCouponActive(c.promocode.expires, now);
  });
}
