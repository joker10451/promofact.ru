import { isCouponActive } from "../src/lib/couponExpiry.ts";
import assert from "node:assert/strict";
import { withPoizonSelectionTerms } from "../src/lib/poizonSelectionOffer.ts";
import { parsePayload } from "../src/lib/perfluence.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";
import { getCouponAudience } from "../src/lib/storeCouponAudience.ts";

const selectionHref = "https://poizon.prfl.me/sites/d5p6i7?erid=2Ranymxi1vk";
const selectionExpiry = Date.parse("2027-01-31T23:59:00+03:00");
for (const [code, pct, first] of [["STDECGEOW37", 17, true], ["STDEC2LGQ6D", 12, false]]) {
  const raw = { id: 8, store: { id: 4176, slug: "poizon" },
    promocode: { id: 8, code, terms: null, expires: "2027-01-31" },
    affiliate: { link: selectionHref, landingLink: selectionHref, ordMarker: "2Ranymxi1vk" } };
  const reviewed = withPoizonSelectionTerms(raw), p = reviewed.promocode;
  assert.equal(reviewed.id, raw.id);
  assert.strictEqual(reviewed.affiliate, raw.affiliate);
  assert.equal(getCouponAudience(p), first ? "first-order" : "repeat-order");
  assert.equal(p.minimumOrder, null);
  const view = refineOffer(p.bonusName, p.terms, code, "Poizon", first);
  assert.equal(view.discount, `−${pct}%`);
  assert.match(view.condition, /из подборки.*2\s*000\s*₽/u);
  for (const term of [/на сайте и в приложении/i, /самому дорогому товару в корзине/, /без минимальной суммы/i, /суммируется со скидками/i, /31 января 2027, 23:59 МСК/]) assert.match(view.fullTerms, term);
  assert.equal(isCouponActive(p.expires, selectionExpiry - 1), true);
  assert.equal(isCouponActive(p.expires, selectionExpiry), true);
  assert.equal(isCouponActive(p.expires, selectionExpiry + 1), false);
  const bundled = {...raw, promocode: {...raw.promocode, expires: "2027-01-31T23:59:00+03:00"}};
  assert.deepEqual(withPoizonSelectionTerms(bundled).promocode, p);
  assert.equal(raw.promocode.terms, null); // raw diagnostics must remain untouched
  for (const other of [
    {...raw, store: {...raw.store, slug: "another"}},
    {...raw, affiliate: {...raw.affiliate, link: "https://poizon.prfl.me/sites/m58lru"}},
    {...raw, affiliate: {...raw.affiliate, landingLink: "https://poizon.prfl.me/smart_zakupka/other"}},
    {...raw, affiliate: {...raw.affiliate, ordMarker: "changed"}},
    {...raw, promocode: {...raw.promocode, expires: "2027-01-20"}},
    ...["PERFD8O7X", "PERF79WJXX5E", "ENCER8XKX", "ENCEKY55M"].map(code => ({...raw, promocode: {...raw.promocode, code}})),
  ]) assert.strictEqual(withPoizonSelectionTerms(other), other);
}
console.log("Poizon selection: published rows only, exact placement, basket rules, expiry and unchanged unrelated codes PASS");

function parsePromo(comment, repeat_order = true) {
  return parsePayload(JSON.stringify({ data: [{ project: { id: 987654, name: "Test Store" },
    promocodes: [{ id: 7, code: "TEST", comment, repeat_order }] }] }))[0].promocode;
}

for (const text of [
  "Ролл с креветкой темпура и соусом манго в подарок при первом заказе от 2 999 ₽",
  "Скидка на первый заказ от 1000 рублей",
  "Подарок на 1-й заказ",
  "Подарок при 1-м заказе",
  "Скидка при 1 заказе",
  "Скидка на первую покупку",
  "Скидка при первом бронировании",
]) {
  const promo = parsePromo(text);
  assert.equal(promo.isFirstOrderOnly, true, text);
  assert.equal(getCouponAudience(promo), "first-order", text);
}
for (const text of ["При каждом заказе", "На повторный заказ", "На первый и повторный заказ", "На первый заказ и последующие", "Не только на первый заказ", "Первоклассный заказ с подарком"]) {
  assert.equal(parsePromo(text).isFirstOrderOnly, false, text);
}
for (const text of [
  "Не действует на первый заказ. Для повторных клиентов",
  "Скидка на повторный заказ после первого заказа",
  "Скидка на первый заказ или повторный заказ",
  "Скидка на первый или повторный заказ",
  "Не распространяется на первую покупку",
  "Скидка на все покупки, кроме первой покупки",
]) {
  assert.equal(parsePromo(text).isFirstOrderOnly, false, text);
  assert.equal(getCouponAudience(parsePromo(text)), "repeat-order", text);
}
assert.equal(parsePromo("Скидка на первый заказ. Не действует на повторный заказ").isFirstOrderOnly, true);
assert.equal(parsePromo("Условия акции", null).isFirstOrderOnly, false);
assert.equal(getCouponAudience(parsePromo("Условия акции", null)), "unknown");
assert.equal(parsePromo("Условия акции", false).isFirstOrderOnly, true, "Keep explicit first-order flag semantics");
assert.equal(parsePromo("Не заказывали больше года: скидка на первый заказ").customerTypeLabel, "Не заказывали >1 года");

// The site placement for this PREMIER code has an explicit subscription-gap rule.
const premierTerms = "45 дней доступа к сервисам RUTUBE + PREMIER за 1 ₽ для пользователей без активной подписки более 30 дней";
function parsePremier(code, comment = premierTerms, projectId = 812) {
  return parsePayload(JSON.stringify({ data: [{ project: { id: projectId, name: "PREMIER" },
    promocodes: [{ id: 8, code, comment, repeat_order: false, is_universal: true }] }] }))[0].promocode;
}
const currentPremier = parsePremier("55FNNCD8");
assert.equal(currentPremier.customerTypeLabel, "Без активной подписки более 30 дней");
assert.equal(currentPremier.isFirstOrderOnly, false);
assert.equal(currentPremier.isUniversal, false);
assert.equal(parsePremier("ANOTHERCODE").isFirstOrderOnly, true);
assert.equal(parsePremier("55fnncd8", premierTerms, 999).isFirstOrderOnly, true);
assert.equal(parsePremier("55fnncd8", "Скидка только на первый заказ").isFirstOrderOnly, true);
assert.equal(parsePremier("55fnncd8", premierTerms + ". Только на первый заказ.").isFirstOrderOnly, true);

const poizonRepeat = "Скидка 8% (не более 4 000 ₽) на каждый повторный заказ на сайте и в приложении по промокоду";
function parsePoizon(code, comment, projectId = 4176, promo_terms = "") {
  return parsePayload(JSON.stringify({ data: [{ project: { id: projectId, name: "Poizon (ДЭВУ)" },
    promocodes: [{ id: 9, code, comment, promo_terms, repeat_order: false, is_universal: true }] }] }))[0].promocode;
}
for (const code of ["ENCEKY55M", "ENCER8XKX"]) {
  const promo = parsePoizon(code, poizonRepeat, 4176, "Ограничение по промокоду — 3 повторных заказа.");
  assert.equal(promo.customerTypeLabel, "На повторный заказ");
  assert.equal(promo.isFirstOrderOnly, false);
  assert.equal(promo.isUniversal, false);
  assert.match(promo.terms, /3 повторных заказа/);
}
assert.equal(parsePoizon("PERF79WJXX5E", "Скидка 12% на первый заказ").isFirstOrderOnly, true);
assert.equal(parsePoizon("OTHER123", poizonRepeat).isFirstOrderOnly, true);
assert.equal(parsePoizon("ENCEKY55M", poizonRepeat, 999).isFirstOrderOnly, true);
assert.equal(parsePoizon("ENCEKY55M", poizonRepeat, 4176, "Только на первый заказ.").isFirstOrderOnly, true);

// Captured contradiction from the public November feed; independent of future code renewals.
const [tempura] = parsePayload(JSON.stringify({ data: [{ project: { id: 1977, name: "Важная Рыба" },
  promocodes: [{ id: 7, code: "ТЕМПУРА291", repeat_order: true, is_universal: true,
    comment: "Ролл с креветкой темпура и соусом манго в подарок при первом заказе от 2 999 ₽" }] }] }));
assert.equal(tempura.promocode.isFirstOrderOnly, true);
assert.equal(tempura.promocode.isUniversal, false);
const gift = refineOffer(tempura.promocode.bonusName, tempura.promocode.terms || "", tempura.promocode.code, tempura.store.name, tempura.promocode.isFirstOrderOnly);
assert.match(gift.discount, /темпура.*манго/iu);
assert.doesNotMatch(gift.discount, /авокадо/iu);
assert.match(gift.condition, /первый заказ.*2\s*999/iu);
const lime = refineOffer("Фреш ролл с креветкой и лаймом в подарок при каждом заказе от 4 299 ₽", "", "LIME", "Важная Рыба", false);
assert.match(lime.discount, /лаймом/iu);
assert.doesNotMatch(lime.discount, /авокадо/iu);
assert.equal(refineOffer("Ролл в подарок", "При заказе от 1200 рублей", "TEST", "Магазин", false).discount, "Ролл в подарок");

const letualTitle = "Скидка 20% от 4 000 ₽, 30% от 7 000 ₽ и 40% от 12 000 ₽ на первый и все повторные заказы по промокоду ПЯТНИЦА";
const letual = refineOffer(letualTitle, "", "ПЯТНИЦА", "ЛЭТУАЛЬ", false);
assert.equal(letual.discount, "20% от 4 000 ₽, 30% от 7 000 ₽ и 40% от 12 000 ₽");
assert.equal(letual.condition, "На первый и повторные заказы");
assert.equal(letual.fullTerms, letualTitle);
for (const flag of [true, false, null]) {
  const promo = parsePromo(letualTitle, flag);
  assert.equal(promo.isFirstOrderOnly, false);
  assert.equal(promo.customerTypeLabel, "Первый и повторный заказ");
}

console.log("Perfluence eligibility: explicit first order overrides broad flag; exact gift and minimum preserved PASS");


// Brand-independent tier handling: never drop later thresholds or infer a price
// as a discount. Cards, comparison table and SEO headline share this parser.
const { parseDiscountLadder } = await import("../src/lib/discountLadder.ts");
const { getMaxVerifiedDiscount } = await import("../src/lib/storeDiscount.ts");
const percentTitle = "Скидка 10% от 2 000 ₽, 20% от 4 000 ₽ и 30% от 6 000 ₽";
const rubTitle = "Скидка 500 ₽ от 2 000 ₽ и 1 000 ₽ от 5 000 ₽";
for (const [title, type, maximum] of [[percentTitle, "percent", "до 30%"], [rubTitle, "rub", "до 1 000 ₽"]]) {
  const ladder = parseDiscountLadder(title);
  assert.ok(ladder);
  assert.equal(ladder.type, type);
  for (const brand of ["ЛЭТУАЛЬ", "Новый магазин", "Важная Рыба"]) {
    const offer = refineOffer(title, "На первый и все повторные заказы. Только в приложении.", "NEW123", brand, false);
    assert.equal(offer.discount, title.replace(/^Скидка\s+/u, ""));
    assert.equal(offer.condition, "На первый и повторные заказы");
    assert.match(offer.fullTerms, /Только в приложении/);
    assert.ok(offer.fullTerms.includes(title));
  }
  assert.equal(getMaxVerifiedDiscount([{ promocode: { bonusName: title } }]).replace(/\s/g, " "),
    maximum.replace(/\s/g, " "));
}
assert.equal(parseDiscountLadder("Кэшбэк 10% от 2 000 ₽ и 20% от 4 000 ₽"), null);
assert.equal(parseDiscountLadder("Цена 500 ₽ от 2 000 ₽ и 1 000 ₽ от 5 000 ₽"), null);
assert.equal(parseDiscountLadder("Скидка 10% от 2 000 ₽ и 500 ₽ от 5 000 ₽"), null);
assert.equal(parseDiscountLadder("Скидка 10% от 2 000 ₽ и 120% от 5 000 ₽"), null);
assert.equal(parseDiscountLadder("Скидка 10% от 5 000 ₽ и 20% от 2 000 ₽"), null);
assert.equal(parseDiscountLadder("Скидка 500 ₽ от 2 000 ₽"), null);
assert.equal(parseDiscountLadder("Скидка 10% от 2 000 ₽ и 20% от 4 000 ₽ и 30%"), null);
const restricted = refineOffer(percentTitle + " только в приложении", "", "NEW", "Другой магазин", true);
assert.match(restricted.condition, /первый заказ.*только в приложении/);
assert.match(restricted.fullTerms, /только в приложении/);
const noCode = refineOffer(percentTitle + " по промокоду", "", "", "Другой магазин", false);
assert.equal(noCode.missingCodeClaim, true);
console.log("Shared discount ladders: multiple thresholds, source restrictions, SEO maxima and unsafe formats PASS");

const { withDec16SitePlacement, isDentalPlacementLive, DENTAL_SITE_AFFILIATE } =
  await import("../src/lib/perfluenceDec16SitePlacements.ts");
const launchDec16 = Date.parse("2026-12-16T13:00:00+03:00");
const afterDec31 = Date.parse("2027-01-01T00:00:00+03:00");
for (const [slug, code, first] of [["m-kosmetik", "MKDFPXX17", false], ["kassir-ru", "NPP1580", true]]) {
  const store = { slug, coupons: [] };
  const attached = withDec16SitePlacement(store, launchDec16);
  assert.equal(attached.coupons[0].promocode.code, code);
  assert.equal(attached.coupons[0].promocode.isFirstOrderOnly, first);
  assert.equal(withDec16SitePlacement(attached, launchDec16).coupons.length, slug === "kassir-ru" ? 2 : 1);
  assert.match(attached.coupons[0].affiliate.link, /\/sites\/.+\?erid=[a-z0-9]+$/i);
  assert.match(attached.coupons[0].promocode.terms, first ? /не на стоимость билета/ : /1 100 ₽/);
  assert.equal(withDec16SitePlacement(store, afterDec31), store);
}
assert.equal(withDec16SitePlacement({ slug: "dodo-pizza", coupons: [] }, launchDec16).coupons.length, 0);
assert.equal(isDentalPlacementLive(launchDec16), true);
assert.equal(isDentalPlacementLive(afterDec31), false);
assert.match(DENTAL_SITE_AFFILIATE.link, /\/sites\/.+\?erid=[a-z0-9]+$/i);

// Regression: the repeat code is supplied by the widget only for Telegram,
// which dedupe drops as soon as the store has a separate website code.
const kassir = { id: 2533, slug: "kassir-ru", name: "KASSIR.RU", coupons: [] };
const siteOnly = withDec16SitePlacement(kassir, launchDec16);
const repeat = siteOnly.coupons.find((c) => c.promocode.code === "NSP529");
assert.ok(repeat);
assert.equal(repeat.id, 1756778909724);
assert.equal(repeat.affiliate.link, "https://kssr.prfl.me/sites/svofmw?erid=2Ranykj8R3S");
assert.equal(repeat.affiliate.landingLink, repeat.affiliate.link);
assert.equal(repeat.affiliate.ordMarker, "2Ranykj8R3S");
assert.match(repeat.affiliate.ordText, /ИНН 7841075409.*erid: 2Ranykj8R3S/);
assert.match(repeat.promocode.terms, /не на стоимость билета.*исключения в отдельных городах/);
for (const exception of ["Егор Крид", "МОТ", "The Hatters", "XOLIDAYBOY", "Дима Билан", "Филипп Киркоров", "Медиа Баскет", "РФС", "Любовь без памяти", "Ленинград", "Zivert", "Sqwoz Bab", "Олег Газманов"]) {
  assert.ok(repeat.promocode.terms.includes(exception), `Missing KASSIR exclusion: ${exception}`);
}
assert.equal(repeat.promocode.minimumOrder, null);
assert.equal(getCouponAudience(repeat.promocode), "repeat-order");
const telegram = {
  ...repeat,
  promocode: { ...repeat.promocode, code: " nsp529 " },
  affiliate: {
    link: "https://kssr.prfl.me/smart_zakupka/oza0xk?erid=2RanynG6MJ4",
    landingLink: "https://kssr.prfl.me/smart_zakupka/oza0xk?erid=2RanynG6MJ4",
    ordMarker: "2RanynG6MJ4", ordText: "Реклама. erid: 2RanynG6MJ4",
  },
};
const unrelated = { ...repeat, promocode: { ...repeat.promocode, code: "NGP101" } };
const onlyWrongChannel = { ...kassir, coupons: [unrelated, telegram, telegram] };
const repaired = withDec16SitePlacement(onlyWrongChannel, launchDec16);
assert.deepEqual(repaired.coupons.map((c) => c.promocode.code), ["NPP1580", "NSP529", "NGP101"]);
assert.equal(repaired.coupons[2], unrelated);
assert.equal(onlyWrongChannel.coupons[1], telegram);
assert.deepEqual(withDec16SitePlacement(repaired, launchDec16).coupons.map((c) => c.id), repaired.coupons.map((c) => c.id));
assert.deepEqual(withDec16SitePlacement(onlyWrongChannel, Date.parse("2026-12-26T17:32:59.999+03:00")).coupons.map((c) => c.promocode.code), ["NPP1580", "NSP529", "NGP101"]);
assert.deepEqual(withDec16SitePlacement(onlyWrongChannel, Date.parse("2026-12-31T23:59:59+03:00")).coupons, [unrelated]);
assert.deepEqual(withDec16SitePlacement(onlyWrongChannel, afterDec31).coupons, [unrelated]);
assert.deepEqual(withDec16SitePlacement(onlyWrongChannel, Date.parse("2026-12-15T23:59:59+03:00")).coupons, [unrelated]);
const freshHref = "https://kssr.prfl.me/sites/test-renewal?erid=TESTKASSIR123";
const freshSite = {
  ...repeat, id: 1777777709724,
  promocode: { ...repeat.promocode, id: 1777777709724, expires: "2027-01-02T23:59:59+03:00" },
  affiliate: { link: freshHref, landingLink: freshHref, ordMarker: "TESTKASSIR123", ordText: "Реклама. erid: TESTKASSIR123" },
};
for (const time of [launchDec16, Date.parse("2026-12-26T17:32:59.999+03:00")]) {
  const output = withDec16SitePlacement({ ...kassir, coupons: [telegram, freshSite, freshSite, unrelated] }, time);
  assert.deepEqual(output.coupons.filter((c) => c.promocode.code === "NSP529"), [freshSite]);
  assert.ok(output.coupons.includes(unrelated));
}
const oldWithLongerFeedExpiry = { ...repeat, promocode: { ...repeat.promocode, expires: "2027-01-03T23:59:59+03:00" } };
const mismatchedLanding = { ...freshSite, affiliate: { ...freshSite.affiliate, landingLink: "https://kssr.prfl.me/sites/test-renewal?erid=OTHERKASSIR123" } };
const parsedAsOldByPath = {
  ...freshSite,
  affiliate: { ...freshSite.affiliate, link: "https://kssr.prfl.me/sites/svofmw?erid=TESTKASSIR123" },
};
const parsedAsOldByPostId = { ...freshSite, id: 17567789 };
for (const unsafe of [oldWithLongerFeedExpiry, mismatchedLanding, parsedAsOldByPath, parsedAsOldByPostId]) {
  const incoming = { ...kassir, coupons: [unsafe, unrelated] };
  assert.deepEqual(withDec16SitePlacement(incoming, afterDec31).coupons, [unrelated]);
  const chosen = withDec16SitePlacement(incoming, launchDec16).coupons.find((c) => c.promocode.code === "NSP529");
  assert.equal(chosen.affiliate.link, repeat.affiliate.link);
  assert.equal(chosen.promocode.expires, "2026-12-31T23:59:59+03:00");
}
console.log("KASSIR https/website fallback, repeat eligibility, consistent ERID, feed rotation, dedupe and Moscow expiry PASS");

// The article previously used only getCoupons() and missed store-only reviewed placements.
const { getKassirFeeGuideOffers, isKassirFeeGuideCode } = await import("../src/lib/kassirArticleOffers.ts");
const guide = getKassirFeeGuideOffers(onlyWrongChannel, launchDec16);
assert.deepEqual(guide.map(c => c.promocode.code), ["NPP1580", "NSP529"], "first then repeat");
assert.deepEqual(guide.map(c => c.affiliate.ordMarker), ["2Ranynrhd5W", "2Ranykj8R3S"]);
assert.deepEqual(guide.map(c => getCouponAudience(c.promocode)), ["first-order", "repeat-order"]);
for (const c of guide) {
  assert.ok(isKassirFeeGuideCode(c));
  assert.match(c.promocode.terms, /не на стоимость билета/);
  assert.equal(c.affiliate.link, c.affiliate.landingLink);
  assert.ok(c.affiliate.ordText.includes(c.affiliate.ordMarker));
}
assert.ok(!isKassirFeeGuideCode(unrelated));
assert.ok(!isKassirFeeGuideCode({...repeat, store: {...repeat.store, id: 1}}));
assert.deepEqual(getKassirFeeGuideOffers(undefined, launchDec16), []);
assert.deepEqual(getKassirFeeGuideOffers(onlyWrongChannel, Date.parse("2026-12-15T23:59:59+03:00")), []);
assert.deepEqual(getKassirFeeGuideOffers(onlyWrongChannel, afterDec31), []);
assert.deepEqual(getKassirFeeGuideOffers({...kassir, coupons: [freshSite, unrelated]}, launchDec16).map(c => c.promocode.code), ["NPP1580"], "guide does not advertise an unreviewed rotated ERID");
console.log("KASSIR exact early guide: ordering, source, terms, no unrelated offer, future/expired cutoff PASS");

{
  const verifiedAt = Date.parse("2026-12-26T17:33:00+03:00");
  const expiry = "2027-01-14T23:59:59.999+03:00";
  const affiliate = {
    link: "https://kssr.prfl.me/sites/jc8ldt?erid=2Ranynrhd5W",
    landingLink: "https://kssr.prfl.me/sites/jc8ldt?erid=2Ranynrhd5W",
    ordMarker: "2Ranynrhd5W",
    ordText: "Реклама. ООО «Кассир.Ру-Национальный Билетный Оператор», ИНН 7841075409. erid: 2Ranynrhd5W",
  };
  const make = (c, bonusId) => {
    const id = 17595106 * 100000 + bonusId;
    return { ...c, id, affiliate, promocode: { ...c.promocode, id, expires: expiry } };
  };
  const newFirst = make(siteOnly.coupons.find(c => c.promocode.code === "NPP1580"), 17790);
  const newRepeat = make(repeat, 9724);
  const incoming = {
    ...kassir,
    coupons: [unrelated, ...siteOnly.coupons, telegram, freshSite, newRepeat, newFirst, newRepeat, newFirst],
  };
  for (const now of [verifiedAt, Date.parse("2026-12-28T15:10:00+03:00") - 1]) {
    const visible = withDec16SitePlacement(incoming, now);
    assert.deepEqual(visible.coupons, [unrelated, newRepeat, newFirst]);
    assert.deepEqual(getKassirFeeGuideOffers(incoming, now), [newFirst, newRepeat]);
  }
  for (const wrong of [
    { ...newFirst, id: 17595106 },
    { ...newFirst, promocode: { ...newFirst.promocode, id: 17595106 } },
    { ...newFirst, promocode: { ...newFirst.promocode, expires: "2027-01-31" } },
    { ...newFirst, promocode: { ...newFirst.promocode, isFirstOrderOnly: false, customerTypeLabel: "Для всех пользователей" } },
    { ...newFirst, affiliate: { ...affiliate, landingLink: telegram.affiliate.link } },
    { ...newFirst, affiliate: { ...affiliate, ordMarker: "2RanynG6MJ4" } },
    { ...newFirst, affiliate: { ...affiliate, ordText: "Реклама. erid: 2Ranynrhd5W" } },
  ]) {
    const unverified = { ...onlyWrongChannel, coupons: [...onlyWrongChannel.coupons, ...siteOnly.coupons, wrong] };
    assert.deepEqual(withDec16SitePlacement(unverified, verifiedAt).coupons, [unrelated]);
    assert.deepEqual(getKassirFeeGuideOffers(unverified, verifiedAt), []);
  }
  const afterExpiry = Date.parse(expiry) + 1;
  assert.deepEqual(withDec16SitePlacement(incoming, afterExpiry).coupons, [unrelated]);
  assert.deepEqual(getKassirFeeGuideOffers(incoming, afterExpiry), []);
  console.log("KASSIR Dec26 exact reviewed catalog: two codes, source identity, duplicate rejection, fail-closed after review, cutoff and article parity PASS");
}


{
  // December 23 website republication: exercise the widget parser → ticket/summary
  // refiner, including deliberately misleading upstream region and repeat flags.
  const groups = [
    [2417, "Food Band", "https://foodbandru.prfl.me/sites/77rpnv", "2Ranym4eiB6", [
      ["DVJ352", "Скидка до 35% на все меню, при первом и всех повторных заказах от 745 ₽", true],
      ["DVL351", "Филадельфия в подарок при первом и всех повторных заказах от 1590 ₽", true],
      ["DVD351", "Пицца Барбекю в подарок при первом и всех повторных заказах от 1290 ₽", true],
      ["DVF351", "Сет 4 пиццы за 999 ₽ при первом заказе", false],
    ]],
    [1123, "ГЛОБУС", "https://globusonline.prfl.me/sites/hdi99c", "2RanymGWcRr", [
      ["p29f8zk", 'Скидка 20% на первый или один повторный заказ от 6990 ₽ на товары из раздела "Хиты продаж" в приложении (суммируется с акциями)', true],
    ]],
    [1123, "ГЛОБУС", "https://globus1.prfl.me/sites/ppqw75", "2RanymDYdsA", [
      ["p30f8kc", "Скидка 12% от 4900 ₽ на первые 2 заказа, кроме исключений", false],
      ["p31fr6l", "​Скидка 10% на первый или один повторный заказ от 5500 ₽, кроме исключений", true],
      ["p32fc6s", "Скидка 10% на один любой заказ от 3 870 ₽ в Ярославле", true],
    ]],
  ];
  const byCode = new Map();
  for (const [id, name, link, erid, offers] of groups) {
    for (const [code, title, repeat_order] of offers) {
      const fixture = { data: [{ project: { id, name }, groups: [{
        links_for_subscribers: [{ link }], promocodes: [{ id: 21, code, name: title, repeat_order,
          region_promo: id === 1123 ? ["Москва", "Тверь"] : ["Москва"], ord_marker: erid,
          promo_terms: ["p30f8kc", "p32fc6s"].includes(code) ? "Максимальная сумма скидки 1000 ₽." : "",
          date: id === 1123 ? "24.12.2026" : "31.12.2026",
        }],
      }] }] };
      const [c] = parsePayload(JSON.stringify(fixture));
      assert.equal(c.affiliate.ordMarker, erid);
      assert.equal(c.affiliate.link, link + "?erid=" + erid);
      const p = c.promocode;
      const offer = refineOffer(p.bonusName, p.terms, p.code, c.store.name, p.isFirstOrderOnly);
      byCode.set(code, { p, offer });
      assert.equal(p.expires, id === 1123 ? "2026-12-24" : "2026-12-31");
    }
  }
  assert.equal(byCode.get("DVJ352").offer.discount, "до 35%");
  assert.match(byCode.get("DVJ352").offer.condition, /все меню.*745/);
  assert.match(byCode.get("DVL351").offer.discount, /Филадельфия в подарок/);
  assert.match(byCode.get("DVD351").offer.discount, /Пицца Барбекю в подарок/);
  assert.equal(byCode.get("DVF351").p.isFirstOrderOnly, true);
  assert.match(byCode.get("p29f8zk").offer.condition, /6990.*Хиты продаж.*в приложении.*суммируется/);
  assert.match(byCode.get("p31fr6l").offer.condition, /один повторный.*5500/);
  const two = byCode.get("p30f8kc");
  assert.equal(two.p.isFirstOrderOnly, false);
  assert.match(two.p.customerTypeLabel, /Первые 2 заказа/);
  assert.equal(getCouponAudience(two.p), "repeat-order");
  assert.match(two.offer.condition, /4900.*первые 2 заказа/);
  assert.match(two.offer.fullTerms, /первые 2 заказа.*Максимальная сумма/);
  const yar = byCode.get("p32fc6s");
  assert.equal(yar.p.region, "Ярославль");
  assert.match(yar.offer.condition, /3 870.*Ярославле/);
  assert.match(yar.offer.fullTerms, /Ярославле.*1000/);
  assert.equal(byCode.get("p31fr6l").p.region, "Москва, Тверь");
  console.log("Food Band / Глобус: актуальные ссылки/ERID, даты, предел скидки, регионы и условия PASS");
}
