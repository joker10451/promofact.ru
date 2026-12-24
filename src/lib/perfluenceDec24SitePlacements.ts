import { isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import { STABLE_STORES } from "@/lib/stableStores";
import type { Coupon } from "@/lib/types";

// Verified promofact.ru account 3074542, 24 December 2026. These reviewed
// website publications replace only their exact coupon codes, not an entire
// project, another landing, or another publication channel.
const citydrive = { slug: "citydrive", post: 17634783, url: "https://citydrive.prfl.me/sites/e55o8s", erid: "2RanynKJSYL",
  legal: "Реклама. Рекламодатель: ООО «НТС», Москва, вн. тер. г. м. о. Филевский парк, пр-д Береговой, д. 5А, к. 1, помещ. 1/13 ИНН 7704314221, ОГРН 1157746368999, citydrive.ru — «Ситидрайв» сервис аренды автомобилей. 0+" };
const lavka = { slug: "yandeks-lavka", post: 17634805, url: "https://yalavka.prfl.me/sites/03dg9x", erid: "2Ranyo8k3ZN",
  legal: 'Реклама. ООО "Яндекс.Лавка", ИНН 9718101499' };
const travel = { slug: "yandeks-puteshestviya", post: 17634800, url: "https://travelyandex.prfl.me/sites/7dd9s9", erid: "2RanynpxCBE",
  legal: 'Реклама. ООО "ЯНДЕКС.ВЕРТИКАЛИ", ИНН 7704340327' };
const platiTravel = { slug: "plati-po-miru", post: 17527860, url: "https://platipomiru.prfl.me/sites/wm8rh9", erid: "2RanykT6Ky6",
  legal: "Реклама ООО КАПИБАРА. ИНН 9703231520" };
const platiPremium = { slug: "plati-po-miru", post: 17527862, url: "https://platipomiru.prfl.me/sites/g3crku", erid: "2RanykW4JXn",
  legal: "Реклама ООО КАПИБАРА. ИНН 9703231520" };
const cities = "Москва, Санкт-Петербург, Сочи, Екатеринбург, Нижний Новгород, Краснодар";
const start = Date.parse("2026-12-24T00:00:00+03:00");
const dec31 = "2026-12-31T23:59:59.999+03:00";
const cityTerms = "Срок действия — до 31 декабря 2026 года, 23:59 МСК.";
type Row = typeof citydrive & { index: number; code: string; title: string; terms: string;
  ends: string; starts?: number; audience: "first" | "repeat" | "all" | "card"; label?: string; min?: number; region?: string };
const rows: Row[] = [
  // The account-specific tracking links are valid into January, but the
  // coupons expire earlier. Never extend the coupon to the tracking deadline.
  { ...platiTravel, index: 1, code: "PRFLS-27NEA", title: "Скидка 800 ₽ на оформление карты для путешествий и подписок + кешбэк 5 $ + сертификат на 1 000 ₽",
    terms: "Скидка 800 ₽ на оформление виртуальной карты для путешествий и подписок, кешбэк 5 $ после оформления и сертификат на 1 000 ₽. До 31 декабря 2026 года, 00:59 МСК. Условия начисления бонусов уточните при оформлении.",
    ends: "2026-12-31T00:59:59+03:00", audience: "card", label: "На оформление карты" },
  { ...platiPremium, index: 1, code: "PFPLPCGN", title: "Скидка 3 000 ₽ на оформление пластиковой Премиальной карты + кешбэк 5 $",
    terms: "Скидка 3 000 ₽ на оформление пластиковой Премиальной карты и кешбэк 5 $ после оформления. До 31 декабря 2026 года, 23:59 МСК. Условия начисления кешбэка уточните при оформлении.",
    ends: dec31, audience: "card", label: "На оформление карты" },
  { ...citydrive, index: 1, code: "SAVE1480", title: "Скидка 50% на первые 2 поездки (максимум 500 ₽ на каждую)",
    terms: "Только для новых пользователей. " + cityTerms, ends: dec31, audience: "first", region: cities },
  { ...citydrive, index: 2, code: "1500DRIVE202", title: "Скидка 1 500 ₽ на первые 5 поездок (максимум 300 ₽ на каждую)",
    terms: cityTerms, ends: dec31, audience: "first", region: cities },
  { ...citydrive, index: 3, code: "POEHALI92", title: "Скидка до 200 ₽ на одну поездку, но не более 50%, для тех, кто не ездил более 30 дней",
    terms: cityTerms, ends: dec31, audience: "repeat", label: "Не ездили более 30 дней", region: cities },
  { ...citydrive, index: 4, code: "BACK163", title: "Скидка 200 ₽ на повторную поездку для тех, кто не ездил более 60 дней",
    terms: cityTerms, ends: dec31, audience: "repeat", label: "Не ездили более 60 дней" },
  { ...lavka, index: 1, code: "55LUG6", title: "Скидка 55% на первый заказ от 900 ₽ (максимум 850 ₽)",
    terms: "На первый заказ. Максимальная скидка 850 ₽.", ends: dec31, audience: "first", min: 900 },
  { ...lavka, index: 2, code: "300SOK463", title: "Скидка 300 ₽ на первый заказ от 600 ₽",
    terms: "На первый заказ от 600 ₽.", ends: dec31, audience: "first", min: 600 },
  { ...lavka, index: 3, code: "40AIST5", title: "Скидка 40% от 900 ₽ на один заказ для тех, кто не пользовался сервисом более года (максимум 700 ₽)",
    terms: "Одно применение для тех, кто не пользовался сервисом более года. Максимальная скидка 700 ₽.", ends: dec31, audience: "repeat", label: "Не заказывали >1 года", min: 900 },
  { ...lavka, index: 4, code: "56PFNY117", title: "Скидка 56% на первый заказ от 900 ₽ (максимум 1 000 ₽)",
    terms: "На первый заказ от 900 ₽ до 27 декабря 2026 года, 23:59 МСК. Максимальная скидка 1 000 ₽.", ends: "2026-12-27T23:59:59.999+03:00", audience: "first", min: 900 },
  { ...travel, index: 1, code: "PF-ALL2O27-CP3PS", title: "Скидка 1 000 ₽ от 10 000 ₽ на бронирование",
    terms: "На одно бронирование для всех пользователей приложения и сайта, действует на проживание с 1 января 2027 года.", ends: dec31, audience: "all", min: 10000 },
  { ...travel, index: 2, code: "PF-ESHELETO-IENGEX", title: "Скидка 20% на одно бронирование жилья (максимум 100 000 ₽), проживание 25.10–14.11.2027",
    terms: "Для всех пользователей приложения и сайта при бронировании отелей и иного жилья. Максимальная скидка 100 000 ₽. Бронирование с 00:01 до 23:59 МСК 24 декабря 2026 года включительно; проживание с 25.10.2027 по 14.11.2027. Одно бронирование, одно применение на аккаунт. 100% предоплата. Не суммируется с баллами Яндекс Плюс.",
    starts: Date.parse("2026-12-24T00:01:00+03:00"), ends: "2026-12-24T23:59:59.999+03:00", audience: "all" },
  { ...travel, index: 3, code: "PF-CHUDO27-ASVQH", title: "Скидка 15% на отели (максимум 2 000 ₽)",
    terms: "Максимальная скидка 2 000 ₽. Для всех пользователей сайта и приложения при бронировании отелей, период бронирования с 29.12.2026 по 10.01.2027 включительно. Сам промокод действителен до 09.01.2027 23:59 МСК.", ends: "2027-01-09T23:59:59.999+03:00", audience: "all" },
  { ...travel, index: 4, code: "SHARJAH26", title: "Скидка 25% на бронирование жилья в Шардже (максимум 3 000 ₽)",
    terms: "Максимальная скидка 3 000 ₽. На бронирование отелей и иного жилья в эмирате Шарджа для всех пользователей в приложении и на сайте.", ends: dec31, audience: "all" },
];

const reviewed: Coupon[] = rows.map(r => {
  const store = STABLE_STORES[r.slug];
  const id = r.post * 1000 + r.index;
  const link = r.url + "?erid=" + r.erid;
  return { id, store: { ...store, activeBloggers: store.activeBloggers ?? 0 },
    promocode: { id, code: r.code, bonusName: r.title, terms: r.terms,
      expires: r.ends, isHit: false, isUniversal: r.audience === "all", isFirstOrderOnly: r.audience === "first",
      customerTypeLabel: r.label ?? (r.audience === "all" ? "Для всех пользователей" : r.audience === "first" ? "1-й заказ" : "На повторный заказ"),
      minimumOrder: r.min ? { value: r.min, currency: "RUB" } : null,
      region: r.region ?? "RU", isBarcode: false, barcodeImage: null, group: "perfluence" },
    affiliate: { link, landingLink: link, ordMarker: r.erid, ordText: r.legal + ". erid: " + r.erid }, extraLinks: [] };
});

function matches(a: Coupon, b: Coupon): boolean {
  return a.store.id === b.store.id && a.store.slug === b.store.slug && a.promocode.code.trim().toUpperCase() === b.promocode.code;
}

/** Replace an old website publication even if cached with stale validity. */
export function supersededByDec24SitePlacement(c: Coupon, now = Date.now()): boolean {
  if (!Number.isFinite(now) || now < start) return false;
  return reviewed.some(r => matches(c, r));
}

export function getReviewedDec24SitePlacements(now = Date.now()): Coupon[] {
  return reviewed.filter((c, i) => now >= (rows[i].starts ?? start) &&
    isCouponActive(c.promocode.expires, now) && !isPausedPublisherStore(c.store.slug) &&
    !isPausedPublisherProject(c.store.id) && !carriesOverduePlacement(c) &&
    !isExhaustedCode(c) && perfluencePlacementChannel(c.affiliate.link) === "website" &&
    isPublicPerfluenceWidgetCoupon(c));
}

/** The new website ERIDs are not a grant to post to Telegram or VK. */
export function isDec24WebsiteOnlyPlacement(c: Coupon): boolean {
  return reviewed.some(r => matches(c, r) && c.affiliate.ordMarker === r.affiliate.ordMarker &&
    c.affiliate.link === r.affiliate.link);
}
