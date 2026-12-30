import assert from "node:assert/strict";
import { reviewedDec23WebsiteCoupon as review } from "../src/lib/perfluenceDec23AvitoSunlight.ts";

const t = Date.parse("2026-12-23T12:00:00+03:00");
const make = (sun = false, code = "") => {
  const ordMarker = sun ? "2Ranyo7WVqE" : "2RanynQ1BRW";
  const link = "https://" + (sun ? "sunlight.prfl.me/sites/0r45r7" : "avito.prfl.me/sites/sh1ilg") + "?erid=" + ordMarker;
  return { id: sun ? 1762675115523 : 17626795, store: { id: sun ? 1100 : 3161 },
    affiliate: { ordMarker, link, landingLink: link },
    promocode: { code, isFirstOrderOnly: true, expires: null } };
};
const a = make(), [flash] = review(a, t);
assert.equal(flash.promocode.minimumOrder.value, 40000);
assert.match(flash.promocode.terms, /23 по 29 декабря/);
assert.match(flash.promocode.terms, /суммируется/);
assert.equal(flash.affiliate, a.affiliate);
assert.equal(review(a, Date.parse("2026-12-29T23:59:59.999+03:00")).length, 1);
assert.deepEqual(review(a, Date.parse("2026-12-30T00:00:00+03:00")), []);
assert.deepEqual(review(a, Date.parse("2026-12-22T23:59:59+03:00")), []);
// Production website card: the affiliate click URL and advertiser destination are distinct.
const avitoDestination = "https://avito.ru/c/Bb254PeKnbbrn8nddqs";
const live = { ...a, affiliate: { ...a.affiliate, landingLink: avitoDestination } };
const [liveFlash] = review(live, t);
assert.deepEqual(liveFlash.promocode, flash.promocode);
assert.equal(liveFlash.affiliate, live.affiliate); // do not rewrite links or attribution
assert.deepEqual(review(live, Date.parse("2026-12-30T00:00:00+03:00")), []);
for (const row of [
  { ...live, id: 17624989 },
  { ...live, store: { id: 9999 } },
  { ...live, promocode: { ...live.promocode, code: "OTHER" } },
  { ...live, affiliate: { ...live.affiliate, ordMarker: "another" } },
  { ...live, affiliate: { ...live.affiliate, link: live.affiliate.link.replace("/sites/", "/smart_zakupka/") } },
  { ...live, affiliate: { ...live.affiliate, landingLink: avitoDestination + "?src=tg" } },
  { ...live, affiliate: { ...live.affiliate, landingLink: "https://avito.ru/c/different" } },
  { ...make(true, "pfdc53396"), affiliate: { ...make(true).affiliate, landingLink: avitoDestination } },
]) assert.equal(review(row, t)[0], row);
for (const [codes, min, discount, first, end] of [
  [["pfnm26688"], 5000, 2000, true, 23], [["pfny28746"], 5000, 1000, false, 23],
  [["pfdn87833","pfdn53615"], 5000, 1500, true, 24], [["pfnd82854","pfnd92428"], 30000, 5000, true, 24],
  [["pfd18869","pfd46400"], 80000, 8000, false, 24], [["pfdc53396","pfdc64274"], 15000, 1500, false, 24],
]) for (const code of codes) {
  const c = make(true, code), [fixed] = review(c, t);
  assert.equal(fixed.promocode.isFirstOrderOnly, first);
  assert.equal(fixed.promocode.isUniversal, !first);
  assert.equal(fixed.promocode.minimumOrder.value, min);
  assert.ok(fixed.promocode.bonusName.replace(/\s/g, "").startsWith("Скидка" + discount + "₽"));
  assert.match(fixed.promocode.terms, /Хит-цена/);
  assert.match(fixed.promocode.terms, /подарочные карты/);
  assert.equal(fixed.affiliate, c.affiliate);
  assert.equal(fixed.promocode.code, code);
  const last = Date.parse(`2026-12-${end}T23:59:59.999+03:00`);
  assert.equal(review(c, last).length, 1); assert.equal(review(c, last + 1).length, 0);
}
for (const c of [ { ...a, id:17624989 }, { ...a, affiliate:{...a.affiliate, ordMarker:"another"} },
  { ...a, affiliate:{...a.affiliate, link:a.affiliate.link.replace("/sites/", "/smart_zakupka/")} },
  { ...a, affiliate:{...a.affiliate, landingLink:"https://avito.prfl.me/sites/other?erid=2RanynQ1BRW"} },
  make(true, "OTHER"), {...make(true,"pfdc53396"), id:17624989} ]) assert.equal(review(c,t)[0],c);
for (const c of [a, make(true, "pfdc53396")]) {
  const shortened = { ...c, promocode: { ...c.promocode, expires: "2026-12-23T12:15:00+03:00" } };
  assert.equal(review(shortened, t)[0].promocode.expires, shortened.promocode.expires);
  assert.deepEqual(review(shortened, t + 16 * 60 * 1000), []);
  assert.deepEqual(review({ ...c, promocode:{ ...c.promocode, expires:"invalid" } },t), []);
}
console.log("PASS: Avito + 10 Sunlight codes, six benefit groups, expiry, no-duplicate and wrong-placement controls.");

await import("./test-perfluence-dec24-attribution.mjs");

await import("./test-sunlight-guide-truth.mjs");
