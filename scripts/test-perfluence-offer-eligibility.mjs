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
