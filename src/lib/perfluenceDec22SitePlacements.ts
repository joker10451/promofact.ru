import { isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode, SBER_PREGNANCY_TRACKING_END } from "@/lib/overduePlacements";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import { STABLE_STORES } from "@/lib/stableStores";
import { renewKassirDec28Offer } from "@/lib/kassirDec28Renewal";
import type { Coupon } from "@/lib/types";

type Placement = { post?: number; id?: number; starts?: string; slug: string; code: string; title: string; terms: string; expires: string; url: string; erid: string; legal: string; audience: "all" | "first" | "repeat" | "pregnant"; min?: number };
const dec31 = "2026-12-31T23:59:59+03:00";
const travel = { slug: "yandeks-puteshestviya", url: "https://travelyandex.prfl.me/sites/cku29l", erid: "2RanymejR8p", legal: 'Реклама. ООО "ЯНДЕКС.ВЕРТИКАЛИ", ИНН 7704340327', audience: "all" as const };
const poizon = { slug: "poizon", url: "https://poizon.prfl.me/sites/m58lru", erid: "2RanykwDmFA", legal: "Реклама Филиал ПРО НЬЮ ВОРД (Гонг Конг) Лимитед НЗА 10250004545 ИНН 9909735626 КПП 774791001" };
const sber = { slug: "sberzdorovie", legal: "Реклама. ООО Инновационная медицина, 115432, г.Москва, вн.тер.г. муниципальный округ Даниловский, пр-кт Андропова, д. 10, помещ. 115, ОГРН 1197746310618" };

const kassir = { slug: "kassir-ru", audience: "all" as const, legal: 'Реклама. ООО «Кассир.Ру-Национальный Билетный Оператор», ИНН 7841075409' };

const placements: Placement[] = [
  { ...travel, code: "PF-TEPLOI5-AKLTE", title: "Скидка 15% на бронирование (максимум 100 000 ₽)", terms: "Максимальная скидка 100 000 ₽. Для всех пользователей, одно бронирование и одно применение на аккаунт. 100% предоплата, не суммируется с баллами Яндекс Плюс. Бронирование с 21 декабря 08:30 по 22 декабря 23:59 МСК включительно, проживание с 1 мая по 30 июня 2027 года.", expires: "2026-12-22T23:59:59+03:00" },
  { ...travel, code: "PF-ALL2O27-CP3PS", title: "Скидка 1 000 ₽ от 10 000 ₽ на бронирование", terms: "На одно бронирование для всех пользователей приложения и сайта, действует на проживание с 1 января 2027 года.", expires: dec31, min: 10000 },
  { ...travel, code: "PF-CHUDO27-ASVQH", title: "Скидка 15% на отели (максимум 2 000 ₽)", terms: "Максимальная скидка 2 000 ₽. Для всех пользователей сайта и приложения при бронировании отелей, период бронирования с 29.12.2026 по 10.01.2027 включительно. Сам промокод действителен до 09.01.2027 23:59 МСК.", expires: "2027-01-09T23:59:59+03:00" },
  { ...travel, code: "SHARJAH26", title: "Скидка 25% на бронирование жилья в Шардже (максимум 3 000 ₽)", terms: "Максимальная скидка 3 000 ₽. На бронирование отелей и иного жилья в эмирате Шарджа для всех пользователей в приложении и на сайте.", expires: dec31 },
  { ...travel, url: "https://yandextravel.prfl.me/sites/ezrjip", erid: "2RanynDFjCG", code: "PF-PREMIUMPRO2O27-DIUH3", title: "Скидка 2 500 ₽ от 25 000 ₽ на бронирование из подборки", terms: "На одно бронирование из подборки для всех пользователей приложения и сайта, действует на проживание с 1 января 2027 года.", expires: dec31, min: 25000 },
  { ...poizon, code: "PERF79WJXX5E", title: "Скидка 12% на первый заказ (максимум 4 000 ₽)", terms: "На первый заказ на сайте и в приложении по промокоду блогера. Максимальная скидка 4 000 ₽.", expires: "2027-07-30T23:59:59+03:00", audience: "first" },
  { ...poizon, code: "ENCER8XKX", title: "Скидка 8% на каждый повторный заказ (максимум 4 000 ₽)", terms: "На каждый повторный заказ на сайте и в приложении по промокоду. Максимальная скидка 4 000 ₽.", expires: "2027-03-31T23:59:59+03:00", audience: "repeat" },
  { ...poizon, code: "ENCEKY55M", title: "Скидка 8% на каждый повторный заказ (максимум 4 000 ₽)", terms: "На каждый повторный заказ на сайте и в приложении по промокоду. Максимальная скидка 4 000 ₽.", expires: "2027-03-31T23:59:59+03:00", audience: "repeat" },
  { ...sber, code: "PERPREGA309361", title: "Скидка 30% на анализы для беременных от 1 000 ₽", terms: "На первые и все повторные заказы анализов для беременных от 1 000 ₽.", expires: dec31, audience: "pregnant", url: "https://sberanalizy.prfl.me/sites/n15pye", erid: "2Ranym67gwE", min: 1000 },
  { slug: "netology", code: "", title: "До 55% на отдельные курсы + курс в записи в подарок", terms: "До 31 декабря 2026 года: при покупке обучения на перечисленных курсах предоставляется курс в записи в подарок: 1С-аналитик, специалист по ИИ, промпт-инженер, DevOps-инженер, специалист по информационной безопасности + ИИ, системный администратор, инженер по автоматизации, сетевой инженер, фулстек-разработчик на Python, аналитик данных, Data Scientist, бизнес-аналитик; цены уже учитывают скидку. До 55% на расширенные курсы 1С-программиста, инженера по тестированию, Python-разработчика, системного и бизнес-аналитика, системного аналитика. Условия акции: https://netology.ru/legal/305.", expires: dec31, audience: "all", url: "https://ntlg.prfl.me/sites/w340gi", erid: "2RanyoF1UK6", legal: 'Реклама. ООО "НЕТОЛОГИЯ", ИНН 7726464125' },
  { ...sber, code: "SHD56E28", title: "Скидка 20% на анализы от 1 000 ₽", terms: "На первый и все повторные заказы анализов от 1 000 ₽.", expires: dec31, audience: "all", url: "https://sberanalizy.prfl.me/sites/ola18p", erid: "2Ranym4dhet", min: 1000 },
  { ...kassir, post: 17624817, code: "SHP108", title: "Скидка 20% на билеты на «Щелкунчик» в Москве",
    terms: "Скидка 20% на билеты на ледовое шоу Евгения Плющенко с балетом «Щелкунчик» в Москве. Действует на каждый заказ, первый и повторные, до 4 января 2027 года, 17:59 МСК включительно.",
    expires: "2027-01-04T17:59:59.999+03:00", url: "https://kassir.prfl.me/sites/oyud5y", erid: "2RanynVj3DN" },
  { ...kassir, post: 17624430, code: "LPP101", title: "Скидка 20% на билеты на «Лебединое озеро» в Москве",
    terms: "Скидка 20% на билеты на ледовое шоу Евгения Плющенко с балетом «Лебединое озеро» в Москве. Действует на каждый заказ, первый и повторные, до 8 января 2027 года, 17:59 МСК включительно.",
    expires: "2027-01-08T17:59:59.999+03:00", url: "https://kassiroz.prfl.me/sites/ar2pjb", erid: "2RanynSi3KJ" },
  // #17625713 verified published on promofact.ru on 24 Dec. The widget now
  // emits the same two codes only for Telegram #17630756. Retain the original
  // website identity (post*100000 + bonus) and exact reviewed terms/deadline.
  { ...poizon, post: 17625713, id: 1762571317853, starts: "2026-12-22T21:55:05+03:00", url: "https://poizon.prfl.me/sites/d5p6i7", erid: "2Ranymxi1vk",
    code: "STDECGEOW37", title: "Скидка 17% на первый заказ товаров из подборки (максимум 2 000 ₽)",
    terms: "На первый заказ товаров из подборки на сайте и в приложении. Максимальная скидка 2 000 ₽. Промокод применяется к самому дорогому товару в корзине. Без минимальной суммы заказа. Суммируется со скидками. До 31 января 2027, 23:59 МСК.",
    expires: "2027-01-31T23:59:00+03:00", audience: "first" },
  { ...poizon, post: 17625713, id: 1762571317854, starts: "2026-12-22T21:55:05+03:00", url: "https://poizon.prfl.me/sites/d5p6i7", erid: "2Ranymxi1vk",
    code: "STDEC2LGQ6D", title: "Скидка 12% на каждый повторный заказ товаров из подборки (максимум 2 000 ₽)",
    terms: "На каждый повторный заказ товаров из подборки на сайте и в приложении. Максимальная скидка 2 000 ₽. Промокод применяется к самому дорогому товару в корзине. Без минимальной суммы заказа. Суммируется со скидками. До 31 января 2027, 23:59 МСК.",
    expires: "2027-01-31T23:59:00+03:00", audience: "repeat" },
];

const labels = { all: "Для всех пользователей", first: "1-й заказ", repeat: "На повторный заказ", pregnant: "Первый и повторные заказы для беременных" };
const reviewed: Coupon[] = placements.map((p, index) => {
  const store = STABLE_STORES[p.slug];
  const id = p.id ?? p.post ?? 2026122201 + index;
  const link = `${p.url}?erid=${p.erid}`;
  return {
    id, store: { ...store, activeBloggers: store.activeBloggers ?? 0 },
    promocode: { id, code: p.code, bonusName: p.title, terms: p.terms, expires: p.expires, isHit: false,
      isUniversal: p.audience === "all", isFirstOrderOnly: p.audience === "first", customerTypeLabel: labels[p.audience],
      minimumOrder: p.min ? { value: p.min, currency: "RUB" } : null,
      region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence" },
    affiliate: { link, landingLink: link, ordMarker: p.erid,
      ordText: `${p.legal}. erid: ${p.erid}${p.slug === "sberzdorovie" ? ". ИМЕЮТСЯ ПРОТИВОПОКАЗАНИЯ, НЕОБХОДИМА КОНСУЛЬТАЦИЯ СПЕЦИАЛИСТА" : ""}` },
    extraLinks: [],
  };
});

export function getReviewedDec22SitePlacements(now = Date.now()): Coupon[] {
  // On 26 Dec the same Published post #17624276 (code PERPREGA309361,
  // source project 2332) was rechecked: 30% from 1,000 ₽, first/repeat for
  // pregnant users, code valid through 31 Jan; tracking only through 20 Jan.
  // Preserve the pre-review deadline for historical evaluations.
  const offerRows = reviewed.map(c => now >= Date.parse("2026-12-26T17:33:00+03:00") &&
    c.promocode.code === "PERPREGA309361" && c.affiliate.ordMarker === "2Ranym67gwE" &&
    c.affiliate.link === "https://sberanalizy.prfl.me/sites/n15pye?erid=2Ranym67gwE"
    ? { ...c, promocode: { ...c.promocode, expires: SBER_PREGNANCY_TRACKING_END } }
    : renewKassirDec28Offer(c, now));
  return offerRows.filter((c, i) => isCouponActive(c.promocode.expires, now) &&
    (!placements[i].starts || now >= Date.parse(placements[i].starts!)) &&
    (c.promocode.code !== "PF-TEPLOI5-AKLTE" || now >= Date.parse("2026-12-21T08:30:00+03:00")) &&
    !isPausedPublisherStore(c.store.slug) && !isPausedPublisherProject(c.store.id) &&
    !carriesOverduePlacement(c) && !isExhaustedCode(c, now) &&
    perfluencePlacementChannel(c.affiliate.link) === "website" && isPublicPerfluenceWidgetCoupon(c));
}
export function sameDec22SiteCoupon(a: Coupon, b: Coupon): boolean {
  return a.store.slug === b.store.slug && a.promocode.code.trim().toUpperCase() === b.promocode.code.trim().toUpperCase() && (Boolean(a.promocode.code.trim()) || a.promocode.bonusName === b.promocode.bonusName);
}
