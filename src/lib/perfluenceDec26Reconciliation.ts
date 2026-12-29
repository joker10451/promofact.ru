import { expiryTimestamp, isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import { STABLE_STORES } from "@/lib/stableStores";
import { PERFLUENCE_OCT26_WEBSITE_OFFERS } from "@/lib/perfluenceOct26Website";
import { getReviewedDec22SitePlacements } from "@/lib/perfluenceDec22SitePlacements";
import { isKassirDec28Code, KASSIR_DEC28_REVIEW_FROM, renewKassirDec28Offer } from "@/lib/kassirDec28Renewal";
import type { Coupon } from "@/lib/types";
import { renewSunlightDec29Offer } from "@/lib/sunlightDec29Renewal";

// Verified on Published promofact.ru placements in publisher account 3074542.
// Keep nominal bonus expiry separate from the earlier tracking/removal deadline.
// The dashboard gives date-only tracking/removal cutoffs: stop at Moscow midnight.
export const DEC26_REVIEW_START = Date.parse("2026-12-26T17:33:00+03:00");
const removal = "2027-01-31";
const placements = {
  "kassir-ru": { project: 2533, post: 17595106, href: "https://kssr.prfl.me/sites/jc8ldt", marker: "2Ranynrhd5W",
    legal: "Реклама. ООО «Кассир.Ру-Национальный Билетный Оператор», ИНН 7841075409.", tracking: "2027-01-15" },
  "yandex-plus": { project: 2233, post: 17536346, href: "https://yaplus45.prfl.me/sites/iureo3", marker: "2RanykQ7M7S",
    legal: "Реклама. ООО «ЯНДЕКС», ИНН 7736207543.", tracking: "2027-01-03" },
  "yandex-knigi": { project: 2232, post: 17536349, href: "https://yabooks45.prfl.me/sites/f6lrik", marker: "2RanykT5Kg8",
    legal: "Реклама. ООО «ЯНДЕКС», ИНН 7736207543.", tracking: "2027-01-03" },
  "sunlight-ru": { project: 1100, post: 17626751, href: "https://sunlight.prfl.me/sites/0r45r7", marker: "2Ranyo7WVqE",
    legal: "Реклама. ООО «Солнечный Свет», ИНН 7731316845.", tracking: "2027-01-22" },
  "megamarket": { project: 3611, post: 17575270, href: "https://megamarket1.prfl.me/sites/iheob7", marker: "2RanykRe2n8",
    legal: "Реклама. ООО «МАРКЕТПЛЕЙС», г. Москва, ОГРН 1167746803180.", tracking: "2027-01-11" },
  "poizon": { project: 4176, post: 17625713, href: "https://poizon.prfl.me/sites/d5p6i7", marker: "2Ranymxi1vk",
    legal: "Реклама. Филиал ПРО НЬЮ ВОРД (Гонг Конг) Лимитед, НЗА 10250004545, ИНН 9909735626, КПП 774791001.", tracking: "2027-02-05" },
  "geltek": { project: 4338, post: 17530369, href: "https://geltek.prfl.me/sites/mykw8n", marker: "2RanynaSRvC",
    legal: "Реклама. ООО «Гельтек-Медика», ИНН 7729523682.", tracking: "2027-01-02" },
  "elementaree": { project: 1102, post: 17594968, href: "https://elementaree.prfl.me/sites/lby4i0", marker: "2RanynSxp8C",
    legal: "Реклама. ООО «ОЛИМП», ИНН 7724417578.", tracking: "2027-01-15" },
  "sberzdorovie": { project: 2451, post: 17597329, href: "https://docdoc.prfl.me/sites/9nubve", marker: "2RanynhJ95v",
    legal: "Реклама. ООО «Докдок», ИНН 9710011437. ИМЕЮТСЯ ПРОТИВОПОКАЗАНИЯ, НЕОБХОДИМА КОНСУЛЬТАЦИЯ СПЕЦИАЛИСТА.", tracking: "2027-01-15" },
  "carte-blanche": { project: 4447, post: 17643077, href: "https://carteblanche.prfl.me/sites/irgurs", marker: "2Ranym7ZL9i",
    legal: "Реклама. ООО «ТК КОУЗИ ХОУМ», ИНН 7743238687.", tracking: "2027-01-25" },
} as const;
type Slug = keyof typeof placements;
const labels = { first: "1-й заказ", all: "Первый и повторные заказы", inactive: "Новый пользователь или без активной подписки", once: "Для всех пользователей, одно применение" } as const;
type Bonus = readonly [Slug, number, string, string, keyof typeof labels, string, string, number?, string?];
const bonuses: readonly Bonus[] = [
  ["kassir-ru",9724,"NSP529","2027-01-31","all","Скидка 50% на сервисный сбор на каждый заказ","Скидка только на сервисный сбор, а не на стоимость билета. Действует на первый и повторные заказы. Исключения: Егор Крид, МОТ, The Hatters, XOLIDAYBOY, Дима Билан, Филипп Киркоров, Медиа Баскет, события РФС, мюзикл «Любовь без памяти», Ленинград, Zivert, Sqwoz Bab, Олег Газманов. Возможны исключения в отдельных городах."],
  ["kassir-ru",17790,"NPP1580","2027-01-31","first","Скидка 60% на сервисный сбор на первый заказ","Скидка только на сервисный сбор, а не на стоимость билета. По адресу электронной почты не должно быть предыдущих заказов."],
  ["yandex-plus",17109,"7WLYFFLU9K","2027-01-31","inactive","45 дней Яндекс Плюса бесплатно для новых пользователей","Для новых пользователей: 45 дней доступа бесплатно. Для пользователей без активной мультиподписки: 30 дней за 1 ₽."],
  ["yandex-knigi",17110,"76P8XXT9AP","2027-01-31","inactive","45 дней Яндекс Книг бесплатно для новых пользователей","Для новых пользователей: 45 дней доступа к Яндекс Книгам бесплатно. Для пользователей без активной мультиподписки Яндекс Плюс: 30 дней за 1 ₽."],
  ["sunlight-ru",17413,"pfnd92428","2026-12-28","first","Скидка 5 000 ₽ от 30 000 ₽","Для новых пользователей. Суммируется с акциями и бонусными баллами. Можно сочетать с промокодом первого уровня, если его правила не запрещают. Минимальную сумму считают после применения первого промокода сайта. Не действует на товары с пометкой «Хит-цена» и подарочные карты.",30000],
  ["sunlight-ru",15523,"pfdc64274","2026-12-28","all","Скидка 1 500 ₽ от 15 000 ₽","Для всех пользователей. Суммируется с акциями и бонусными баллами. Можно сочетать с промокодом первого уровня, если его правила не запрещают. Минимальную сумму считают после применения первого промокода сайта. Не действует на товары с пометкой «Хит-цена» и подарочные карты.",15000],
  ["sunlight-ru",17415,"pfd46400","2026-12-28","all","Скидка 8 000 ₽ от 80 000 ₽","Для всех пользователей. Суммируется с акциями и бонусными баллами. Можно сочетать с промокодом первого уровня, если его правила не запрещают. Минимальную сумму считают после применения первого промокода сайта. Не действует на товары с пометкой «Хит-цена» и подарочные карты.",80000],
  ["sunlight-ru",17412,"pfdn53615","2026-12-28","first","Скидка 1 500 ₽ от 5 000 ₽","Для новых пользователей. Суммируется с акциями и бонусными баллами. Можно сочетать с промокодом первого уровня, если его правила не запрещают. Минимальную сумму считают после применения первого промокода сайта. Не действует на товары с пометкой «Хит-цена» и подарочные карты.",5000],
  ["megamarket",17744,"LAPKI20","2026-12-31","once","Скидка 20% на один заказ зоотоваров «ЗооОптТорг.РФ»","На Мегамаркете: кешбэк до 22% на зоотовары из магазина «ЗооОптТорг.РФ» или скидка 20% по промокоду на один заказ. Выгоды не складываются."],
  ["poizon",15107,"PERFD8O7X","2027-11-30T00:59:00+03:00","first","Скидка 12% на первый заказ, максимум 4 000 ₽","На первый заказ на сайте или в приложении POIZON (ДЭВУ). Максимальная скидка 4 000 ₽."],
  ["geltek",17067,"WOW-L6DH","2026-12-31","all","Скидка 20% на первый и повторные заказы на сайте Geltek","Промокод на скидку 20% действует на первый и все повторные онлайн-заказы на сайте Geltek."],
  ["elementaree",10029,"leam99","2027-01-31","all","Скидка 40% на первый или 12% на повторный заказ от 3 000 ₽","На первый заказ от 3 000 ₽ скидка 40%, на каждый повторный от 3 000 ₽ скидка 12%. Не суммируется с другими акциями.",3000],
  ["elementaree",15067,"NY27_CB3","2026-12-30","first","Кешбэк 10% за первый заказ новогоднего меню от 3 000 ₽","Кешбэк, не скидка в корзине. Начислят в первую рабочую неделю 2027 года; потратить можно в 2027 году. Только для первого заказа новогоднего меню от 3 000 ₽.",3000,"Москва, Санкт-Петербург, Нижний Новгород, Казань, Тула, Ярославль, Владимир, Рязань, Калуга, Тверь, Воронеж"],
  ["sberzdorovie",14533,"SH500perf-sale434","2027-01-31","first","Скидка 500 ₽ на первый приём специалиста в Москве и Санкт-Петербурге","На первый приём у любого специалиста при записи по ссылке и промокоду в Москве или Санкт-Петербурге. Имеются противопоказания, необходима консультация специалиста.",0,"Москва, Санкт-Петербург"],
  ["carte-blanche",16114,"YC3CDA841698","2026-12-26","all","Скидка 20% на товары Carte Blanche, GALA, Etress и Киндерсон на Ozon","На каждый заказ товаров указанных брендов из подборки на Ozon."],
];
function effectiveEnd(nominal: string, tracking: string): string {
  const cutoff = tracking < removal ? tracking : removal;
  const last = Date.parse(cutoff + "T00:00:00+03:00") - 1;
  if (expiryTimestamp(nominal) <= last) return nominal.length === 10 ? nominal + "T23:59:59.999+03:00" : nominal;
  // Format the previous Moscow calendar day, not the UTC day of this instant.
  return new Date(last + 3 * 3600000).toISOString().slice(0, 10) + "T23:59:59.999+03:00";
}
function storeFor(slug: Slug): Coupon["store"] {
  if (slug === "elementaree" || slug === "carte-blanche") {
    return PERFLUENCE_OCT26_WEBSITE_OFFERS.find(c => c.store.slug === slug)!.store;
  }
  if (slug === "yandex-knigi") return { id: 223201, name: "Яндекс Книги", slug,
    logo: "https://favicon.yandex.net/favicon/v2/books.yandex.ru?size=120", category: "Онлайн-образование",
    categorySlug: "onlayn-obrazovanie", about: null, conditions: null, site: "https://books.yandex.ru", activeBloggers: 0 };
  const store = STABLE_STORES[slug];
  // The merged SberHealth brand also has a DIFFERENT project (3468). This
  // consultation is project 2451; never permit other SberHealth campaigns by slug.
  return { ...store, id: placements[slug].project, activeBloggers: store.activeBloggers ?? 0 };
}
const records = bonuses.map(([slug, bonus, code, nominal, audience, title, terms, min, region]) => {
  const p = placements[slug], id = p.post * 100000 + bonus;
  const link = p.href + "?erid=" + p.marker;
  const row: Coupon = { id, store: storeFor(slug), extraLinks: [],
    affiliate: { link, landingLink: link, ordMarker: p.marker, ordText: p.legal + " erid: " + p.marker },
    promocode: { id, code, bonusName: title, terms, expires: effectiveEnd(nominal, p.tracking),
      isHit: false, isUniversal: (audience === "all" || audience === "once") && code !== "NSP529", isFirstOrderOnly: audience === "first",
      customerTypeLabel: slug === "sunlight-ru" && audience === "all" ? "Для всех пользователей" : labels[audience], minimumOrder: min ? { value: min, currency: "RUB" } : null,
      region: region ?? "RU", isBarcode: false, barcodeImage: null, group: "perfluence" } };
  return row;
});
const key = (c: Coupon) => c.store.slug + ":" + c.store.id + ":" + c.promocode.code.trim().toUpperCase();
const byCode = new Map(records.map(c => [key(c), c]));
function valid(c: Coupon, now: number): boolean {
  const slug = c.store.slug as Slug;
  return Number.isFinite(now) && now >= DEC26_REVIEW_START && isCouponActive(c.promocode.expires, now) &&
    !isPausedPublisherStore(slug) && !isPausedPublisherProject(placements[slug].project) &&
    !carriesOverduePlacement(c) && !isExhaustedCode(c) && isPublicPerfluenceWidgetCoupon(c);
}
function reviewedRecords(now: number): Coupon[] {
  return [
    ...records.map(c => renewSunlightDec29Offer(renewKassirDec28Offer(c, now), now)),
    ...(now >= KASSIR_DEC28_REVIEW_FROM ? getReviewedDec22SitePlacements(now).filter(isKassirDec28Code) : []),
  ];
}
export function dec26SiteOffers(now = Date.now()): Coupon[] { return reviewedRecords(now).filter(c => valid(c, now)); }
export function exactDec26Offer(c: Coupon, now = Date.now()): boolean {
  const r = reviewedRecords(now).find(x => key(x) === key(c));
  if (!r || !valid(r, now)) return false;
  const p = c.promocode, q = r.promocode;
  return c.id === r.id && p.id === q.id && p.code === q.code && p.expires === q.expires && p.bonusName === q.bonusName &&
    p.terms === q.terms && p.isUniversal === q.isUniversal && p.isFirstOrderOnly === q.isFirstOrderOnly &&
    p.customerTypeLabel === q.customerTypeLabel && p.region === q.region && p.group === q.group &&
    p.isBarcode === q.isBarcode && p.barcodeImage === q.barcodeImage && p.isHit === q.isHit &&
    JSON.stringify(p.minimumOrder) === JSON.stringify(q.minimumOrder) && !c.extraLinks.length &&
    r.affiliate.link === c.affiliate.link && r.affiliate.landingLink === c.affiliate.landingLink &&
    r.affiliate.ordMarker === c.affiliate.ordMarker && r.affiliate.ordText === c.affiliate.ordText;
}
// A later, unrecognized website placement remains governed by ordinary review.
// Block known stale sources even after the canonical public cutoff (no resurrection).
export function supersededByDec26Offer(c: Coupon, now = Date.now()): boolean {
  if (!Number.isFinite(now) || now < DEC26_REVIEW_START) return false;
  // After renewal, only the four independently reviewed website rows may
  // appear. Suppress stale cached paths (jc8ldt/svofmw/oyud5y/ar2pjb),
  // Telegram copies, and unreviewed rotated ERIDs, even after expiry.
  if (now >= KASSIR_DEC28_REVIEW_FROM && isKassirDec28Code(c)) {
    const channel = perfluencePlacementChannel(c.affiliate.link);
    return channel === "website" || channel === "telegram";
  }
  const r = byCode.get(key(c));
  if (!r) return false;
  const channel = perfluencePlacementChannel(c.affiliate.link);
  if (channel !== "website" && channel !== "telegram") return false;
  const actual = new URL(c.affiliate.link), known = new URL(r.affiliate.link);
  if (r.promocode.code === "leam99" && actual.origin === "https://elementareenw.prfl.me" && actual.pathname === "/sites/s2jeki") return true;
  return actual.origin === known.origin && (channel === "telegram" || actual.pathname === known.pathname ||
    (r.promocode.code === "NSP529" && actual.pathname === "/sites/svofmw"));
}
