import assert from "node:assert/strict";
import { parsePayload } from "../src/lib/perfluence.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";
import { getCouponAudience } from "../src/lib/storeCouponAudience.ts";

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
  assert.equal(withDec16SitePlacement(attached, launchDec16).coupons.length, 1);
  assert.match(attached.coupons[0].affiliate.link, /\/sites\/.+\?erid=[a-z0-9]+$/i);
  assert.match(attached.coupons[0].promocode.terms, first ? /не на стоимость билета/ : /1 100 ₽/);
  assert.equal(withDec16SitePlacement(store, afterDec31), store);
}
assert.equal(withDec16SitePlacement({ slug: "dodo-pizza", coupons: [] }, launchDec16).coupons.length, 0);
assert.equal(isDentalPlacementLive(launchDec16), true);
assert.equal(isDentalPlacementLive(afterDec31), false);
assert.match(DENTAL_SITE_AFFILIATE.link, /\/sites\/.+\?erid=[a-z0-9]+$/i);
