import { isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPerfluencePartnerLink, isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import { STABLE_STORES } from "@/lib/stableStores";
import type { Coupon } from "@/lib/types";

// Authenticated publisher website account 3074542, reviewed 24 Dec 2026.
// Only the exact confirmed codes below are restored from website posts;
// the widget's Telegram grouping is not a site-placement authorization.
const reviewStart = Date.parse("2026-12-24T00:00:00+03:00");
const vkusJan01ReviewStart = Date.parse("2027-01-01T18:33:00+03:00");
const end = (date: string) => date + "T23:59:59.999+03:00";
const food: Coupon["store"] = {
  id: 2417, slug: "food-band", name: "Food Band", site: "https://foodband.ru",
  logo: "https://favicon.yandex.net/favicon/v2/foodband.ru?size=120",
  category: "Доставка из ресторанов", categorySlug: "dostavka-iz-restoranov",
  about: "FoodBand — рестораны круглосуточной доставки пиццы, роллов, поке и вок в Москве.",
  conditions: null, activeBloggers: 2398,
};
const sun = { ...STABLE_STORES["sunlight-ru"], activeBloggers: STABLE_STORES["sunlight-ru"].activeBloggers ?? 0 };
const vkus = { ...STABLE_STORES["vkusvill-dostavka"], activeBloggers: STABLE_STORES["vkusvill-dostavka"].activeBloggers ?? 0 };
const placement = (store: Coupon["store"], post: number, url: string, marker: string, legal: string, tracking: string) => ({
  store, post, affiliate: { link: url + "?erid=" + marker, landingLink: url + "?erid=" + marker,
    ordMarker: marker, ordText: legal + " erid: " + marker }, tracking: end(tracking),
});
// The three tracking deadlines were DATE-only in the dashboard. Fail closed
// at 00:00 MSK on that date (last allowed instant is the preceding day).
// SUNLIGHT has a separately confirmed nominal coupon cutoff. Do not retain
// the site placement beyond that cutoff even though tracking continues.
// Perfluence notice 118919 and published site post #17626751 (reviewed 26 Dec)
// confirm the same four selected codes through 28 Dec 2026 23:59 Moscow.
const sunCouponEnd = "2026-12-28";
const foodSite = placement(food, 17629172, "https://foodbandru.prfl.me/sites/77rpnv", "2Ranym4eiB6",
  "Реклама: ООО «Онлайн Технологии», ИНН 7743486432", "2027-01-21");
// Authenticated #17637023 published 24 Dec 21:31:23 MSK; results tracking
// ends DATE-only 23 Jan, ORD removal 31 Jan. Keep the older reviewed post
// for pre-publication historical checks only. The new post is a rotation
// of the same eight confirmed codes, not eight additional offers.
const foodRotationStart = Date.parse("2026-12-24T21:31:23+03:00");
const foodLatestSite = placement(food, 17637023, "https://foodbandru.prfl.me/sites/tp4cml", "2RanyoJ292t",
  "Реклама: ООО «Онлайн Технологии», ИНН 7743486432", "2027-01-22");
const sunSite = placement(sun, 17626751, "https://sunlight.prfl.me/sites/0r45r7", "2Ranyo7WVqE",
  'Реклама. ООО "Солнечный Свет", ИНН 7731316845.', sunCouponEnd);
const vkusLegal = "Реклама. АО ВкусВилл, ОГРН 1217700253671. Подробности на сайте vkusvill.ru.";
const vkusSite = placement(vkus, 17606769, "https://vksvl.prfl.me/sites/v1ru4d", "2Ranyo4Q812", vkusLegal, "2027-01-16");
const vkusOldSite = placement(vkus, 17536324, "https://vksvl.prfl.me/sites/2q5xu9", "2RanyoADg4k", vkusLegal, "2027-01-02");

const allFood = "При первом и всех повторных заказах на сайте и в приложении.";
const firstFood = "При первом заказе на сайте и в приложении.";
const sunTerms = "Суммируется с акциями и бонусными баллами. Можно сочетать с промокодом первого уровня, если его правила не запрещают. Минимальную сумму считают после применения первого промокода сайта. Не действует на товары с пометкой «Хит-цена» и подарочные карты.";
const rows: Coupon[] = [];
function add(p: ReturnType<typeof placement>, index: number, code: string, title: string, terms: string, expires: string, first: boolean, min?: number, region = "RU") {
  const id = p.post * 1000 + index;
  // Do not advertise beyond the verified tracking period even when the code
  // has a later nominal expiry. New placements need another source review.
  const limit = Date.parse(end(expires)) < Date.parse(p.tracking) ? end(expires) : p.tracking;
  rows.push({ id, store: p.store, affiliate: p.affiliate, extraLinks: [], promocode: {
    id, code, bonusName: title, terms, expires: limit, isHit: false,
    isUniversal: !first, isFirstOrderOnly: first,
    customerTypeLabel: first ? "1-й заказ" : "Для всех пользователей",
    minimumOrder: min ? { value: min, currency: "RUB" } : null,
    region, isBarcode: false, barcodeImage: null, group: "perfluence",
  } });
}
const jan31 = "2027-01-31";
for (const p of [foodSite, foodLatestSite]) {
  add(p, 1, "DVJ352", "Скидка до 35% на всё меню от 745 ₽", allFood, jan31, false, 745, "Москва");
  add(p, 2, "DVV6", "Скидка 25% на всё меню от 2 200 ₽", allFood + " Не суммируется с другими акциями.", "2027-01-10", false, 2200, "Москва");
  add(p, 3, "DVD351", "Пицца Барбекю в подарок при заказе от 1 290 ₽", allFood, jan31, false, 1290, "Москва");
  add(p, 4, "DVF351", "Сет 4 пиццы за 999 ₽", firstFood, jan31, true, undefined, "Москва");
  add(p, 5, "DVG350", "Сет 4 ролла за 1 490 ₽", allFood, jan31, false, undefined, "Москва");
  add(p, 6, "DVA351", "1 кг роллов за 1 290 ₽", allFood, jan31, false, undefined, "Москва");
  add(p, 7, "DVB351", "Сет 4 пиццы за 1 299 ₽", allFood, jan31, false, undefined, "Москва");
  add(p, 8, "DVS350", "Сет горячих роллов за 990 ₽", allFood, jan31, false, undefined, "Москва");
}

for (const [i, code, title, first, min] of [
  [1, "pfnd82854", "Скидка 5 000 ₽ от 30 000 ₽", true, 30000],
  [2, "pfdc53396", "Скидка 1 500 ₽ от 15 000 ₽", false, 15000],
  [3, "pfd18869", "Скидка 8 000 ₽ от 80 000 ₽", false, 80000],
  [4, "pfdn87833", "Скидка 1 500 ₽ от 5 000 ₽", true, 5000],
] as const) add(sunSite, i, code, title, (first ? "Для новых пользователей. " : "Для всех пользователей. ") + sunTerms, sunCouponEnd, first, min);

add(vkusSite, 1, "VSTCLCZ", "Скидка 600 ₽ на первую покупку от 3 000 ₽", "На первую покупку.", jan31, true, 3000);
add(vkusSite, 2, "VSYGG5G", "Скидка 250 ₽ на первую покупку от 1 250 ₽", "На первую покупку.", jan31, true, 1250);
add(vkusSite, 3, "VSDJR76", "Скидка 200 ₽ на первую покупку от 1 000 ₽", "На первую покупку.", jan31, true, 1000);
add(vkusOldSite, 1, "30V8RX3X", "Скидка 300 ₽ на первую покупку от 1 500 ₽", "На первую покупку.", jan31, true, 1500);
// Rechecked 1 Jan: this distinct code is absent from the newer 30 Dec SITE
// placement, but exact #17536324 remains approved/published and tracks
// through DATE-only 3 Jan. Do not copy it to the newer placement.
add(vkusOldSite, 2, "35VEM5EY", "Скидка 350 ₽ на первую покупку от 2 500 ₽", "На первую покупку. Суммируется с акциями магазина.", jan31, true, 2500);
const vkusJan01CodeId = vkusOldSite.post * 1000 + 2;

// DVL351 is deliberately not restored: both checked website posts have a
// contradictory minimum (table 1790, detail 1590). The two exact placements
// are held below, pending clarification. 50VBJY4H stays untouched.
// 35VEM5EY is independently re-reviewed above, effective 1 Jan only.
const key = (c: Coupon) => c.store.id + ":" + c.promocode.code.trim().toUpperCase();
const byCode = new Map(rows.map(c => [key(c), c]));
// Verified historical placements for this exact VkusVill project. October
// code list covers all four, Nov06/Nov24 are existing website allowlist
// placements, Dec04 and Dec18 are the reviewed rotation above.
const oldVkusSiteLinks = [
  "https://vksvl.prfl.me/sites/ni6chn?erid=2RanyncweGj",
  "https://vksvl.prfl.me/sites/etfzjw?erid=2RanynbTrL4",
  "https://vksvl.prfl.me/sites/wly5gq?erid=2Ranyo8ey8Q",
  vkusSite.affiliate.link, vkusOldSite.affiliate.link,
];
const samePlacement = (actual: URL, known: string) => {
  const prior = new URL(known);
  return actual.origin === prior.origin && actual.pathname === prior.pathname &&
    actual.searchParams.get("erid") === prior.searchParams.get("erid");
};

/** Site catalog only. Keep raw source intact, and do not let an old cached
 * Telegram record reappear once the exact reviewed website placement expires. */
export function supersededByDec24Attribution(c: Coupon, now = Date.now()): boolean {
  if (!Number.isFinite(now) || now < reviewStart || !isPerfluencePartnerLink(c.affiliate.link)) return false;
  // DVL351's contradictory minimum is specific to these two reviewed
  // website posts. Do not copy the other eight offers' permission to it.
  const knownFoodLinks = [foodSite.affiliate.link, foodLatestSite.affiliate.link];
  if (c.store.id === food.id && c.store.slug === food.slug && c.promocode.code.trim().toUpperCase() === "DVL351") {
    const url = new URL(c.affiliate.link);
    return knownFoodLinks.some(link => samePlacement(url, link));
  }
  const k = key(c);
  const reviewed = byCode.get(k);
  if (!reviewed || c.store.slug !== reviewed.store.slug ||
      (reviewed.id === vkusJan01CodeId && now < vkusJan01ReviewStart)) return false;
  const channel = perfluencePlacementChannel(c.affiliate.link);
  if (channel === "telegram") return true;
  if (channel !== "website") return false;
  const url = new URL(c.affiliate.link);
  const known = reviewed.store.id === food.id ? knownFoodLinks : reviewed.store.id === 1341 ? oldVkusSiteLinks : [reviewed.affiliate.link];
  // Do not permanently tombstone a separately issued future website placement.
  // Normal publisher/ERID approval rules continue to govern unmatched sources.
  return known.some(link => samePlacement(url, link));
}

export function getReviewedDec24Attribution(now = Date.now()): Coupon[] {
  return rows.filter(c => now >= reviewStart && (c.id !== vkusJan01CodeId || now >= vkusJan01ReviewStart) &&
    (c.store.id !== food.id || c.affiliate.link === (now < foodRotationStart ? foodSite : foodLatestSite).affiliate.link) &&
    isCouponActive(c.promocode.expires, now) &&
    !isPausedPublisherStore(c.store.slug) && !isPausedPublisherProject(c.store.id) &&
    !carriesOverduePlacement(c) && !isExhaustedCode(c) &&
    perfluencePlacementChannel(c.affiliate.link) === "website" && isPublicPerfluenceWidgetCoupon(c));
}

/** Only the exact reviewed website identity can pass historical publisher
 * allowlists. No arbitrary code or Telegram marker receives this exception. */
export function isReviewedDec24Attribution(c: Coupon, now = Date.now()): boolean {
  const match = getReviewedDec24Attribution(now).find(r => key(r) === key(c));
  return Boolean(match && c.store.slug === match.store.slug && c.id === match.id &&
    c.affiliate.link === match.affiliate.link && c.affiliate.landingLink === match.affiliate.landingLink &&
    c.affiliate.ordMarker === match.affiliate.ordMarker && c.affiliate.ordText === match.affiliate.ordText &&
    c.promocode.expires === match.promocode.expires &&
    (c.id !== vkusJan01CodeId || JSON.stringify(c.promocode) === JSON.stringify(match.promocode)));
}
