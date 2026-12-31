import assert from "node:assert/strict";
import fs from "node:fs";
import { parsePayload, getAllStores, isApprovedPublicCouponPlacement } from "../src/lib/perfluence.ts";
import { STABLE_STORES } from "../src/lib/stableStores.ts";
import { isCouponActive } from "../src/lib/couponExpiry.ts";
import { getStoreHeadlineOfferCounts } from "../src/lib/storeOfferHeadline.ts";
import { getCouponAudience } from "../src/lib/storeCouponAudience.ts";
import { COLLECTIONS, getCollectionCoupons } from "../src/lib/collections.ts";

// Captured approved site placement, not a live fixture that must remain active
// after New Year. The false repeat_order flag contradicts the supplied terms.
const title = "Скидка 10% на каждый заказ Сбердевайсов на Wildberries";
const terms = "<ul><li>Скидка суммируется с акциями;</li><li>Действует на ТВ, боксы и умный дом;</li><li>Действует на любое количество заказов.</li></ul>";
const sourceLink = "https://sberdevaysy1.prfl.me/sites/tv7vmk?source=js-widget&source_id=8842";
const marker = "2Ranykdr56C";
const ordText = "Реклама. Рекламодатель - ООО “САЛЮТДЕВАЙСЫ”. ИНН: 7730253720";
const basePromo = {
  project_id: 3716, post_id: 17522207, bonus_id: 16320, group: "16320",
  code: "PFNWB1", name: title, comment: title, promo_terms: terms,
  date: "31.12.2026", is_universal: true, repeat_order: false,
  ord_marker: marker, ord_custom_text: ordText, discount: 10, region_promo: ["RU"],
};
function parseFixture(promo = {}, link = sourceLink, projectId = 3716) {
  return parsePayload(JSON.stringify({data: [{
    project: { id: projectId, name: "СберДевайсы", site: "https://sberdevices.ru/" },
    groups: [{ links_for_subscribers: [{ link }], promocodes: [{ ...basePromo, ...promo }] }],
  }]}))[0];
}
const confirmed = parseFixture();
const expectedLink = "https://sberdevaysy1.prfl.me/sites/tv7vmk?erid=2Ranykdr56C";
assert.equal(confirmed.promocode.customerTypeLabel, "Для всех пользователей");
assert.equal(confirmed.promocode.isUniversal, true);
assert.equal(confirmed.promocode.isFirstOrderOnly, false);
assert.equal(getCouponAudience(confirmed.promocode), "universal");
assert.equal(confirmed.promocode.code, "PFNWB1");
assert.equal(confirmed.promocode.bonusName, title);
assert.match(confirmed.promocode.terms, /Действует на любое количество заказов\./);
assert.equal(confirmed.promocode.expires, "2026-12-31");
assert.equal(confirmed.affiliate.sourceLink, sourceLink);
assert.equal(confirmed.affiliate.link, expectedLink);
assert.equal(confirmed.affiliate.landingLink, expectedLink);
assert.equal(confirmed.affiliate.ordMarker, marker);
assert.equal(confirmed.affiliate.ordText, ordText);
const cutoff = Date.parse("2026-12-31T23:59:59.999+03:00");
assert.equal(isCouponActive(confirmed.promocode.expires, cutoff), true);
assert.equal(isCouponActive(confirmed.promocode.expires, cutoff + 1), false);
const firstCollection = COLLECTIONS.find(c => c.slug === "first-order");
const repeatCollection = COLLECTIONS.find(c => c.slug === "povtornyy-zakaz");
assert.deepEqual(getCollectionCoupons(firstCollection, [confirmed]), []);
assert.deepEqual(getCollectionCoupons(repeatCollection, [confirmed]), [confirmed]);

// An unrelated code, placement, token or contradictory/changed source is not
// authorized to inherit the explicit every-order correction.
for (const other of [
  parseFixture({ code: "OTHER123" }),
  parseFixture({ post_id: 999999 }),
  parseFixture({ ord_marker: "OTHER123" }),
  parseFixture({}, "https://sberdevaysy1.prfl.me/smart_zakupka/tv7vmk"),
  parseFixture({}, sourceLink, 999999),
  parseFixture({ project_id: 999999 }),
  parseFixture({ is_universal: false }),
  parseFixture({ name: title + ". Только на первый заказ." }),
  parseFixture({ comment: title + ". Только для новых пользователей." }),
  parseFixture({ promo_terms: terms + "<p>Только для новых пользователей.</p>" }),
  parseFixture({ promo_terms: "Условия уточняются." }),
]) {
  assert.equal(other.promocode.isFirstOrderOnly, true);
  assert.equal(other.promocode.isUniversal, false);
  assert.equal(getCollectionCoupons(firstCollection, [other]).length, 1);
  assert.equal(getCollectionCoupons(repeatCollection, [other]).length, 0);
}


// Keep the live-feed smoke check before the campaign ends.
if (Date.now() <= cutoff) {
  const stores = await getAllStores();
  const sberStore = stores.find((s) => s.slug === "sberdevaysy");
  assert.ok(sberStore && sberStore.coupons.length >= 2, "SberDevices must carry live Perfluence feed codes");
  const codes = sberStore.coupons.map((c) => c.promocode.code).filter(Boolean);
  assert.equal(codes.length, sberStore.coupons.length, "All SberDevices feed entries must carry promo codes");
  // Dec 31 auto-refresh rotated the old Wildberries code. Its exact source
  // and every-order correction are still covered by the fixed fixture above.
  const livePfnwb1 = sberStore.coupons.find(c => c.promocode.code === "PFNWB1");
  if (livePfnwb1) {
    assert.equal(getCouponAudience(livePfnwb1.promocode), "universal");
    assert.equal(livePfnwb1.promocode.isUniversal, true);
    assert.equal(livePfnwb1.promocode.isFirstOrderOnly, false);
    assert.equal(livePfnwb1.affiliate.link, expectedLink);
    assert.equal(livePfnwb1.affiliate.ordMarker, marker);
    assert.ok(codes.includes("Sberdv71"));
  } else {
    assert.ok(codes.includes("Sberdv71") && codes.includes("Sberdv171"), "Exact current replacement feed codes must be present");
    for (const code of ["Sberdv71", "Sberdv171"]) {
      const current = sberStore.coupons.find(c => c.promocode.code === code);
      assert.equal(current.promocode.isFirstOrderOnly, false);
      assert.equal(current.affiliate.link, "https://sberdevaysy1.prfl.me/sites/yi57d8?erid=2Ranym23uZN");
      assert.equal(current.affiliate.ordMarker, "2Ranym23uZN");
    }
  }
  assert.deepEqual(getStoreHeadlineOfferCounts(sberStore.coupons), {
    offers: sberStore.coupons.length,
    codes: codes.length,
    codeFree: 0,
    barcodes: 0,
  });
  for (const coupon of sberStore.coupons) {
    assert.ok(isCouponActive(coupon.promocode.expires), `Active expiry required for ${coupon.promocode.code}`);
    assert.ok(coupon.affiliate.ordMarker && coupon.affiliate.link.includes(coupon.affiliate.ordMarker));
    assert.match(coupon.affiliate.ordText, /erid:\s*\w+/);
    assert.equal(coupon.store.categorySlug, "elektronika-i-tehnika");
  }
}
assert.equal(STABLE_STORES.sberdevaysy?.site, "https://sberdevices.ru/");
const registry = fs.readFileSync("src/lib/stableStores.ts", "utf8");
assert.ok(!registry.includes("PFNWB1") && !registry.includes("Sberdv71"));
assert.ok(!fs.readFileSync("src/lib/customCoupons.ts", "utf8").includes("sberdevaysy"),
  "Feed handles SberDevices without manual customCoupons override");
const source = fs.readFileSync("src/lib/perfluence.ts", "utf8");
assert.ok(source.includes("isApprovedOct16PublisherOffer"));
assert.ok(source.includes("const freshCustomCoupons = (await import"));
assert.equal(typeof isApprovedPublicCouponPlacement, "function");
console.log("SberDevices audience and exact-source eligibility, expiry, legal marking and collections PASS");
