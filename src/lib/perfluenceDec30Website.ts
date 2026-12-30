import { expiryTimestamp, isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPerfluencePartnerLink, isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import { STABLE_STORES } from "@/lib/stableStores";
import type { Coupon } from "@/lib/types";

// Signed promofact.ru account 3074542 audit, 30 December 2026. This is a
// bounded reconciliation of the exact approved site placements, not a new
// store-wide allowlist. Historical raw data is left available in diagnostics.
export const DEC30_REVIEW_START = Date.parse("2026-12-30T13:50:04+03:00");
const end = (date: string) => `${date}T23:59:59.999+03:00`;
const normalized = (c: Coupon) => c.promocode.code.trim().toUpperCase();
const exactStore = (c: Coupon, project: number, slug: string) => c.store.id === project && c.store.slug === slug;
function sitePath(link: string): string {
  if (!isPerfluencePartnerLink(link)) return "";
  const url = new URL(link);
  return url.origin + url.pathname;
}
function source(c: Coupon, project: number, slug: string, id: number, code: string, href: string, marker: string, advertiserId: string): boolean {
  return exactStore(c, project, slug) && c.id === id && normalized(c) === code.toUpperCase() &&
    c.affiliate.link === `${href}?erid=${marker}` && c.affiliate.ordMarker === marker && c.affiliate.ordText.includes(advertiserId) && isPublicPerfluenceWidgetCoupon(c);
}
function earlierExpiry(current: string | null, confirmed: string): string | null {
  const original = expiryTimestamp(current);
  return Number.isNaN(original) || original < expiryTimestamp(confirmed) ? current : confirmed;
}

type Audience = "first" | "repeat" | "all" | "unknown";
type ReviewedOffer = {
  id: number; slug: string; projectId?: number; code: string; title: string; terms: string | null; expires: string;
  audience: Audience; audienceLabel?: string; href: string; marker: string; legal: string; region: string | null;
  minimum?: number; previousPaths?: string[]; barcode?: string;
};
function make(r: ReviewedOffer): Coupon {
  const store = STABLE_STORES[r.slug];
  const link = `${r.href}?erid=${r.marker}`;
  return { id: r.id, store: { ...store, id: r.projectId ?? store.id, activeBloggers: store.activeBloggers ?? 0 },
    promocode: { id: r.id, code: r.code, bonusName: r.title, terms: r.terms, expires: r.expires,
      isHit: false, isUniversal: r.audience === "all", isFirstOrderOnly: r.audience === "first",
      customerTypeLabel: r.audienceLabel ?? (r.audience === "first" ? "1-й заказ" : r.audience === "repeat" ? "На повторный заказ" : r.audience === "all" ? "Первый и повторные заказы" : null),
      minimumOrder: r.minimum === undefined ? null : { value: r.minimum, currency: "RUB" }, region: r.region,
      isBarcode: Boolean(r.barcode), barcodeImage: r.barcode ?? null, group: "perfluence" },
    affiliate: { link, landingLink: link, ordMarker: r.marker, ordText: `${r.legal.replace(/[.\s]+$/, "")}. erid: ${r.marker}` }, extraLinks: [] };
}
const tanuki = { slug: "tanukifamily", href: "https://tanukifamily.prfl.me/sites/kq8ctc", marker: "2RanymuWxGU",
  legal: 'Реклама. ООО "Корсика", ИНН 7730290633.', region: "Воронеж, Уфа, Самара, Нижний Новгород, Москва, Краснодар, Казань, Екатеринбург" };
const tanukiRestrictions = "Акции не суммируются друг с другом и с акциями на сайте; нельзя тратить бонусы. Минимальная сумма заказа без учёта доставки.";
const citydrive = { slug: "citydrive", href: "https://citydrive.prfl.me/sites/mp6yqf", marker: "2RanynPe2ma", legal: "Реклама. Рекламодатель: ООО «НТС», Москва, вн. тер. г. м. о. Филевский парк, пр-д Береговой, д. 5А, к. 1, помещ. 1/13 ИНН 7704314221, ОГРН 1157746368999, citydrive.ru — «Ситидрайв» сервис аренды автомобилей. 0+", region: "Москва, Санкт-Петербург, Сочи, Екатеринбург, Нижний Новгород, Краснодар", expires: end("2027-01-31") };
const geltek = { slug: "geltek", href: "https://geltek.prfl.me/sites/g0pa97", marker: "2RanymehkQt", legal: "Реклама. ООО «Гельтек-Медика» ИНН: 7729523682", region: "RU", previousPaths: ["https://geltek.prfl.me/sites/mykw8n"] };
const ostrovok = { slug: "ostrovok", href: "https://ostrovok.prfl.me/sites/yeexhe", marker: "2RanynEo8Qt", legal: 'Реклама. ООО "Бронирование Гостиниц", ИНН 7703389880.', region: null, audience: "unknown" as const, audienceLabel: "Одно первое или повторное бронирование" };
const vkus = { slug: "vkusvill-dostavka", href: "https://vksvl.prfl.me/sites/t1yw24", marker: "2RanymyyFbS", legal: "Реклама. АО ВкусВилл, ОГРН 1217700253671. Подробности на сайте vkusvill.ru", region: "RU", expires: end("2027-01-31"), audience: "first" as const, previousPaths: ["https://vksvl.prfl.me/sites/ni6chn", "https://vksvl.prfl.me/sites/etfzjw", "https://vksvl.prfl.me/sites/wly5gq", "https://vksvl.prfl.me/sites/v1ru4d", "https://vksvl.prfl.me/sites/2q5xu9", "https://vksvl.prfl.me/sites/eknq2o"] };
const geltekTitle = "Скидка 20% на первый и все повторные заказы на сайте Geltek";
const geltekTerms = "Промокод на скидку 20% действует на первый и все повторные онлайн-заказы на сайте Geltek.";
const offers: ReviewedOffer[] = [
  // For fresh reports, IDs are stable local identities inside the reviewed post when
  // no distinct source bonus ID is supplied (post * 1000 + index); the actual post is not invented. The already-live Citydrive IDs remain unchanged.
  { ...tanuki, id: 17666153001, code: "20HR1179", title: "Скидка 20% от 1 090 ₽ на первый заказ в Тануки", terms: `На первый заказ от 1 090 ₽. ${tanukiRestrictions}`, expires: end("2027-01-11"), audience: "first", minimum: 1090 },
  { ...tanuki, id: 17666153002, code: "15HR1179", title: "Скидка 15% от 1 490 ₽ на все повторные заказы в Тануки", terms: `На каждый повторный заказ от 1 490 ₽, без ограничения количества. ${tanukiRestrictions}`, expires: end("2027-01-31"), audience: "repeat", minimum: 1490 },
  { ...tanuki, id: 17666153003, code: "HR1179", title: "Ролл «Хрустящий тунец» в подарок при каждом заказе от 1 490 ₽", terms: `Подарок при каждом заказе от 1 490 ₽, без ограничения количества. ${tanukiRestrictions}`, expires: end("2027-01-17"), audience: "all", minimum: 1490 },
  { ...tanuki, id: 17666153004, code: "KH1371", title: "Ролл «Калифорния Хот» в подарок при каждом заказе от 1 490 ₽", terms: `Подарок при каждом заказе от 1 490 ₽. ${tanukiRestrictions}`, expires: end("2026-12-31"), audience: "all", minimum: 1490, previousPaths: ["https://tanukifamily.prfl.me/sites/qhrix2"] },
  { id: 17666158001, slug: "flowwow", code: "FLldlhm", title: "Скидка 20% на первый заказ на все категории от 3 000 ₽", terms: "На первый заказ от 3 000 ₽ во всех категориях.", expires: end("2026-12-31"), audience: "first", minimum: 3000, region: "RU", href: "https://fwow.prfl.me/sites/tvfl9z", marker: "2Ranyn1SuPr", legal: 'Реклама. ООО «ФЛАУВАУ", ОГРН 1207700263198, г. Москва', previousPaths: ["https://fwow.prfl.me/sites/imm0k1"] },
  { id: 17666160001, slug: "carely", code: "A08BD5E96F49", title: "Скидка 20% на первый и все повторные заказы Carely на Ozon", terms: null, expires: end("2026-12-31"), audience: "all", region: null, href: "https://carely.prfl.me/sites/s8gye9", marker: "2Ranyn4QsxY", legal: 'Реклама. ООО "КЕАРЛИ ГРУПП", ИНН 9715397054.', previousPaths: ["https://carely.prfl.me/sites/bv0l2e"] },
  // #17665774: the four source rows explicitly labelled «Сайты_».
  // The generic variants have distinct codes/commissions and must not
  // appear on the website under this exact signed site placement.
  { ...citydrive, id: 1766577417919, code: "BOOST13", title: "Скидка 1 500 ₽ на первые 5 поездок (максимум 50% на каждую)", terms: null, audience: "first" },
  { ...citydrive, id: 1766577417920, code: "TURBO13", title: "Скидка 50% на первые 2 поездки, но не более 500 ₽ на каждую", terms: null, audience: "first" },
  { ...citydrive, id: 1766577417921, code: "ROAD13", title: "Скидка 100% на первую поездку, но не более 1 000 ₽", terms: null, audience: "first" },
  { ...citydrive, id: 1766577417947, code: "MISS18", title: "Скидка 500 ₽ на одну повторную поездку, но не более 50% стоимости", terms: "Для пользователей, которые не совершали поездок более 180 дней. Скидка на одну поездку, не более 50% её стоимости.", audience: "repeat", audienceLabel: "Не ездили более 180 дней", region: null },
  // #17666236 contains only these four existing first-order codes; no
  // 500 ₽ flash code was issued. Existing unrelated VkusVill offers stay.
  { ...vkus, id: 17666236001, code: "VSTCLCZ", title: "Скидка 600 ₽ на первый заказ от 3 000 ₽", terms: "На первый заказ.", minimum: 3000 },
  { ...vkus, id: 17666236002, code: "30V8RX3X", title: "Скидка 300 ₽ на первый заказ от 1 500 ₽", terms: "На первый заказ.", minimum: 1500 },
  { ...vkus, id: 17666236003, code: "VSYGG5G", title: "Скидка 250 ₽ на первый заказ от 1 250 ₽", terms: "На первый заказ.", minimum: 1250 },
  { ...vkus, id: 17666236004, code: "VSDJR76", title: "Скидка 200 ₽ на первый заказ от 1 000 ₽", terms: "На первый заказ.", minimum: 1000 },
  // Newly signed website post #17666255, same two valid codes, no separate
  // diagnostic offer in this placement. Stable local IDs distinguish the
  // two codes that previously shared the source post/bonus pair.
  { ...geltek, id: 17666255001, code: "WOW-L6DH", title: geltekTitle, terms: geltekTerms, expires: end("2027-01-31"), audience: "all" },
  { ...geltek, id: 17666255002, code: "WOW-YVVL", title: geltekTitle, terms: geltekTerms, expires: end("2027-01-31"), audience: "all" },
  { ...ostrovok, id: 17666241001, code: "PFSNOW99", title: "Скидка 6% на первое или одно повторное бронирование отелей по всему миру", terms: "На сайте и в приложении Островок! Для проживания с 1 января 2027 года. Один раз на первое или повторное бронирование отеля.", expires: end("2027-02-28") },
  { ...ostrovok, id: 17666241002, code: "PFL7ALL1", title: "Скидка 7% на первое или одно повторное бронирование по всему миру", terms: "На сайте и в приложении Островок! Срок действия до 31 декабря 2026 года, 00:59 МСК.", expires: "2026-12-31T00:59:00+03:00", previousPaths: ["https://ostrovok.prfl.me/sites/y0wiwq", "https://ostrovok.prfl.me/sites/qdvk27"] },
  { slug: "podruzhka", projectId: 2657, id: 17666208001, code: "2921156763794", barcode: "https://barcode.tec-it.com/barcode.ashx?data=2921156763794&code=EAN13", title: "Скидка 30% на первый и все повторные заказы онлайн и в розничных магазинах", terms: "На сайте и в магазине «Подружка».", expires: end("2027-01-12"), audience: "all", region: "RU", href: "https://podrygka.prfl.me/sites/vg4vw4", marker: "2RanykM63ZN", legal: "Реклама. ООО «Табер Трейд», ИНН 7709505477, ОГРН 1037739861851. Адрес места нахождения (Юридический адрес): 115280, г.Москва, ул.Ленинская Слобода, д.19, комн. 21В" },
  { slug: "librederm", id: 17666261001, code: "A1743DE22433", title: "Скидка 20% на первый и все повторные заказы линеек Librederm на Ozon из подборки по ссылке", terms: "Только на товары Librederm из подборки по ссылке на Ozon.", expires: end("2027-01-31"), audience: "all", region: "RU", href: "https://librederm2.prfl.me/sites/7dyonu", marker: "2RanymuXdEL", legal: 'Реклама. ООО "БИОФАРМРУС" ИНН 5036098060', previousPaths: ["https://librederm2.prfl.me/sites/bb8e2b"] },
];
const rows = offers.map(make);
const reviewedProjects = new Set([1483, 2657, 1623, ...rows.map(c => c.store.id)]);

export function reviewedDec30WebsiteOffers(now = Date.now()): Coupon[] {
  if (!Number.isFinite(now) || now < DEC30_REVIEW_START) return [];
  return rows.filter(c => isCouponActive(c.promocode.expires, now) && !isPausedPublisherStore(c.store.slug) && !isPausedPublisherProject(c.store.id) &&
    !carriesOverduePlacement(c) && !isExhaustedCode(c) && perfluencePlacementChannel(c.affiliate.link) === "website" && isPublicPerfluenceWidgetCoupon(c));
}
export function exactDec30WebsiteOffer(c: Coupon, now = Date.now()): boolean {
  const r = reviewedDec30WebsiteOffers(now).find(x => x.id === c.id && exactStore(c, x.store.id, x.store.slug));
  return !!r && JSON.stringify(c.promocode) === JSON.stringify(r.promocode) && c.affiliate.link === r.affiliate.link &&
    c.affiliate.landingLink === r.affiliate.landingLink && c.affiliate.ordMarker === r.affiliate.ordMarker && c.affiliate.ordText === r.affiliate.ordText && !c.extraLinks.length;
}

/** Retire only explicit old placements, disabled codes and the corresponding
 * raw copies of reviewed rows. A separate verified later website link may
 * still use the normal public policy; unrelated network rows are unchanged. */
export function supersededByDec30WebsiteOffer(c: Coupon, now = Date.now()): boolean {
  if (!Number.isFinite(now) || now < DEC30_REVIEW_START || !reviewedProjects.has(c.store.id) || !isPerfluencePartnerLink(c.affiliate.link)) return false;
  const code = normalized(c), path = sitePath(c.affiliate.link);
  if (exactStore(c, 1483, "citydrive") && ["POEHALI92", "BACK163"].includes(code)) return true; // notice #119285
  // Signed #17665774 contains four separate generic variants with different
  // attribution from the website-labelled offers. Retire only that exact
  // report's source identities, path and ERID; never retire another campaign.
  if (exactStore(c, 1483, "citydrive") && Math.floor(c.id / 100_000) === 17665774 &&
      c.affiliate.link === "https://citydrive.prfl.me/sites/mp6yqf?erid=2RanynPe2ma" && c.affiliate.ordMarker === "2RanynPe2ma" &&
      ["AGAIN18", "EXTRA87", "TRIP87", "RIDE87"].includes(code)) return true;
  if (exactStore(c, 2657, "podruzhka") && code === "2921060875255" && path === "https://podrygka.prfl.me/sites/jsodcb") return true;
  if (exactStore(c, 1623, "start-ru") && c.id === 17625624 && !code && path === "https://start.prfl.me/sites/ihw0ul") return true;
  return offers.some((o, i) => exactStore(c, rows[i].store.id, o.slug) && code === o.code.toUpperCase() &&
    ([o.href, ...(o.previousPaths ?? [])].includes(path) || perfluencePlacementChannel(c.affiliate.link) === "telegram"));
}

/** Exact existing placements: constrain or enrich only current source rows,
 * without synthesizing absent widget coupons or extending shortened dates. */
export function applyDec30WebsiteMetadata(c: Coupon, now = Date.now()): Coupon {
  if (!Number.isFinite(now) || now < DEC30_REVIEW_START) return c;
  const p = c.promocode;
  const appendTerms = (reviewed: string) => p.terms?.includes(reviewed) ? p.terms : [p.terms, reviewed].filter(Boolean).join(" ");
  if (source(c, 3622, "detskaya-sberkarta-sertifikat-na-vybor", 17600900, "", "https://sberbank1.prfl.me/sites/dul2yh", "2RanynSv8MA", "7707083893") &&
      p.bonusName === "Оформить детскую СберКарту с сертификатом на 1 000 ₽ и розыгрышем 100 млн бонусов Спасибо") {
    return { ...c, promocode: { ...p, expires: earlierExpiry(p.expires, end("2026-12-31")) } };
  }
  const avitoTitle = "Скидка 10% на первое или одно повторное оплаченное бронирование жилья, максимум 3 000 ₽";
  if (source(c, 3161, "avito-puteshestviya", 17624989, "", "https://avito.prfl.me/sites/3hsuor", "2RanykW7ge8", "7710668349") &&
      ["Забронировать жильё на сайте или в приложении со скидкой 10%", avitoTitle].includes(p.bonusName || "")) {
    return { ...c, promocode: { ...p, bonusName: avitoTitle, terms: appendTerms("С 30 декабря 2026 до 10 января 2027 включительно. Скидка на первое или одно повторное оплаченное бронирование жилья на сайте или в приложении применяется автоматически, промокод не нужен. Если скидка не отобразилась, обратитесь в чат поддержки Авито."), expires: earlierExpiry(p.expires, end("2027-01-10")), isFirstOrderOnly: false, isUniversal: false, customerTypeLabel: "Одно первое или повторное бронирование" } };
  }
  const poizonTitle = "Скидка 12,5% на два заказа товаров из подборки парфюмерии, максимум 2 000 ₽";
  if (source(c, 4176, "poizon", 1765650817904, "AROMAK2ZRO6", "https://poizon.prfl.me/sites/qpnd9j", "2Ranymz5dWt", "9909735626") &&
      ["Скидка 12,5% (максимум 2 000 ₽) на любой заказ товаров из подборки парфюмерии на сайте и в приложении по промокоду", poizonTitle].includes(p.bonusName || "")) {
    return { ...c, promocode: { ...p, bonusName: poizonTitle, terms: appendTerms("На сайте и в приложении. Промокод применяется к самому дорогому товару в корзине. Без минимальной суммы заказа. Суммируется со скидками. Не более двух заказов."), expires: earlierExpiry(p.expires, end("2027-12-15")), isFirstOrderOnly: false, isUniversal: false, customerTypeLabel: "Первый и повторные заказы" } };
  }
  return c;
}
