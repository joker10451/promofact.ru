import assert from "node:assert/strict";
import { SAMOKAT_DEC28_START as start, SAMOKAT_DEC28_EXPIRES as expires, SAMOKAT_DEC28_LINK as link, reviewedSamokatDec28Offers, exactSamokatDec28Offer, supersededBySamokatDec28 } from "../src/lib/samokatDec28Renewal.ts";
import { isPublicPerfluenceWidgetCoupon } from "../src/lib/perfluenceAffiliateSafety.ts";
import { getArticle } from "../src/lib/articles.ts";

const end = Date.parse(expires);
const expected = new Map([
  ["DCK6SBHHB", [1765499717621, "Скидка 350 ₽ на первый заказ от 1 000 ₽", 1000]],
  ["DQDQESU", [1765499717772, "Скидка 35% на первый заказ от 1 000 ₽", 1000]],
  ["DCHWQ4JXW", [1765499717895, "Скидка 500 ₽ на первый заказ от 1 500 ₽", 1500]],
  ["DCJFGLRJ4", [1765499717894, "Скидка 800 ₽ на первый заказ от 2 500 ₽", 2500]],
]);
const oldLink = "https://samokat1.prfl.me/sites/ugyehj?erid=2Ranyn1Kq96";
const newRows = reviewedSamokatDec28Offers(start);
assert.equal(newRows.length, 4);
assert.equal(reviewedSamokatDec28Offers(start - 1).length, 0);
assert.equal(reviewedSamokatDec28Offers(end).length, 4);
assert.equal(reviewedSamokatDec28Offers(end + 1).length, 0);
for (const c of newRows) {
  const [id, title, min] = expected.get(c.promocode.code);
  assert.equal(c.id, id); assert.equal(c.promocode.id, id);
  assert.equal(c.promocode.bonusName, title);
  assert.equal(c.promocode.expires, expires);
  assert.deepEqual(c.promocode.minimumOrder, { value: min, currency: "RUB" });
  assert.equal(c.promocode.isFirstOrderOnly, true);
  assert.equal(c.promocode.isUniversal, false);
  assert.equal(c.affiliate.link, link); assert.equal(c.affiliate.landingLink, link);
  assert.equal(c.affiliate.ordMarker, "2RanyoMtBYY");
  assert.equal(c.affiliate.ordText, 'Реклама. ООО "Умный Ритейл", ИНН 7811657720. erid: 2RanyoMtBYY');
  assert.ok(isPublicPerfluenceWidgetCoupon(c));
  assert.ok(exactSamokatDec28Offer(c, start));
  assert.ok(exactSamokatDec28Offer(c, end));
  assert.ok(!exactSamokatDec28Offer(c, start - 1));
  assert.ok(!exactSamokatDec28Offer(c, end + 1));
  assert.ok(supersededBySamokatDec28(c, start - 1), "new placement cannot leak before flash start");
  assert.ok(supersededBySamokatDec28(c, end + 1), "no expiry resurrection");
  assert.ok(!exactSamokatDec28Offer({ ...c, store: { ...c.store, id: 304 } }, start));
  assert.ok(!exactSamokatDec28Offer({ ...c, affiliate: { ...c.affiliate, link: `${link}&unexpected=1` } }, start));
  assert.ok(!exactSamokatDec28Offer({ ...c, affiliate: { ...c.affiliate, ordMarker: "2Ranywrong1" } }, start));
  assert.ok(!exactSamokatDec28Offer({ ...c, promocode: { ...c.promocode, minimumOrder: { value: 2000, currency: "RUB" } } }, start));
  assert.ok(!exactSamokatDec28Offer({ ...c, promocode: { ...c.promocode, expires: "2027-01-31" } }, start));
}
const old = newRows.slice(0, 2).map(c => {
  const id = 17587450 * 100000 + (c.id % 100000);
  return { ...c, id, promocode: { ...c.promocode, id }, affiliate: { link: oldLink, landingLink: oldLink, ordMarker: "2Ranyn1Kq96", ordText: 'Реклама. ООО "Умный Ритейл", ИНН 7811657720. erid: 2Ranyn1Kq96' } };
});
for (const c of old) {
  assert.ok(!supersededBySamokatDec28(c, start - 1), "previous two legitimate rows survive prior to 28 Dec");
  assert.ok(supersededBySamokatDec28(c, start));
  assert.ok(supersededBySamokatDec28(c, end + 1));
}
for (const code of ["DCHBBBN52", "GQCWSD2", "UNKNOWN-ROTATED-CODE"]) {
  const c = { ...old[0], promocode: { ...old[0].promocode, code, bonusName: "Скидка 500 ₽ на первый заказ от 2 000 ₽", minimumOrder: null } };
  assert.ok(supersededBySamokatDec28(c, start), "withdrawn 500/2000 is not published");
  assert.ok(!exactSamokatDec28Offer(c, start));
  assert.ok(!supersededBySamokatDec28({ ...c, store: { ...c.store, slug: "other-store" } }, start), "guard scoped to Samokat");
}
const unrelated = { ...old[0], promocode: { ...old[0].promocode, code: "PERCENT-CAP", bonusName: "Скидка 35% на первый заказ от 2 000 ₽", terms: "Максимальная скидка 500 ₽", minimumOrder: { value: 2000, currency: "RUB" } } };
assert.equal(supersededBySamokatDec28(unrelated, start), false, "percent with cap is not the withdrawn fixed 500/2000 offer");
for (const slug of ["promokody-samokat-pervyj-zakaz", "promokody-dostavka-produktov-novyy-god-2027"]) {
  const a = getArticle(slug, start);
  assert.ok(a);
  assert.doesNotMatch(JSON.stringify(a), /DCHBBBN52|GQCWSD2|GZP8FU6|500 ₽ от 2 000 ₽/u);
}
console.log("Samokat Dec28: 4 exact IDs, approved website tracking, dates, terms, protected prior rows, withdrawn-code/benefit and guide checks PASS");

// Exercise actual public routes with the bundled fallback (old 17587450
// rows), not just the newly authored constants. No partner link is fetched.
process.env.E2E_FIXTURES = "true";
const { getCombinedCoupons, getPerfluenceCoupons, getStore, isApprovedPublicCouponPlacement } = await import("../src/lib/perfluence.ts");
const { GET: catalog } = await import("../src/app/api/catalog/route.ts");
const { GET: search } = await import("../src/app/api/search/route.ts");
const actualNow = Date.now;
try {
  Date.now = () => start;
  for (const c of newRows) assert.ok(isApprovedPublicCouponPlacement(c));
  for (const c of old) assert.equal(isApprovedPublicCouponPlacement(c), false);
  for (const [ts, count] of [[start - 1, 2], [start, 4], [end, 4], [end + 1, 0]]) {
    Date.now = () => ts;
    for (const [surface, load] of [
      ["merged", getCombinedCoupons], ["snapshot", getPerfluenceCoupons],
      ["store", async () => (await getStore("samokat"))?.coupons ?? []],
      ["catalog API", async () => (await (await catalog()).json()).coupons],
      ["search API", async () => (await (await search(new Request("https://promofact.ru/api/search?q=Самокат"))).json()).coupons.map(c => ({ id: c.id, promocode: { code: c.code }, store: { slug: c.storeSlug } }))],
    ]) {
      const rows = (await load()).filter(c => c.store.slug === "samokat");
      assert.equal(rows.length, count, `${surface}/${ts}: Samokat row count`);
      assert.equal(new Set(rows.map(c => c.promocode.code)).size, rows.length);
      for (const c of rows) {
        const expectedId = ts < start ? old.find(x => x.promocode.code === c.promocode.code)?.id : expected.get(c.promocode.code)?.[0];
        assert.equal(c.id, expectedId, `${surface}/${ts}: exact placement ID`);
        if (surface !== "search API") {
          assert.equal(c.affiliate.link, ts < start ? oldLink : link);
          assert.equal(c.affiliate.landingLink, c.affiliate.link);
        }
      }
    }
  }
} finally { Date.now = actualNow; }
console.log("Samokat Dec28: bundled old/fallback, actual store, search + catalog API and public snapshot at all boundaries PASS");
