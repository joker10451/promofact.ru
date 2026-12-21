import assert from "node:assert/strict";
import { getAllStores, getCoupons } from "../src/lib/perfluence.ts";
import { getReviewedDec21OzonPlacements, sameDec21OzonPlacementCoupon } from "../src/lib/perfluenceDec21OzonPlacements.ts";

const cases = [
  ["chistaya-liniya", "20PUREL", "pureline", "vjbjhh", "2RanymYtAg4"],
  ["repeat", "A071C6641F6B", "repeat", "kbfde1", "2RanykdVc5r"],
];
const clock = Date.now;
Date.now = () => Date.parse("2026-12-21T16:00:00+03:00");
try {
  const [clean, repeat] = getReviewedDec21OzonPlacements();
  const groupedRepeat = { ...repeat, store: clean.store };
  assert.equal(sameDec21OzonPlacementCoupon(repeat, groupedRepeat), true);
  assert.equal(sameDec21OzonPlacementCoupon(repeat, { ...groupedRepeat, affiliate: clean.affiliate }), false);
  assert.equal(sameDec21OzonPlacementCoupon(repeat, clean), false);
  const stores = await getAllStores();
  const catalog = await getCoupons();
  for (const [slug, code, host, path, erid] of cases) {
    for (const all of [stores.find((store) => store.slug === slug)?.coupons ?? [], catalog]) {
      const offers = all.filter((c) => c.promocode.code === code);
      assert.equal(offers[0]?.store.slug, slug);
      assert.equal(offers.length, 1, `Single active offer for ${slug}`);
      const [coupon] = offers;
      assert.match(coupon.promocode.bonusName, /20%.*Ozon/);
      assert.equal(coupon.promocode.expires, "2026-12-31T23:59:59+03:00");
      assert.equal(coupon.affiliate.link, `https://${host}.prfl.me/sites/${path}?erid=${erid}`);
      assert.equal(coupon.affiliate.landingLink, coupon.affiliate.link);
      assert.equal(coupon.affiliate.ordMarker, erid);
      assert.equal(coupon.affiliate.ordText, `Реклама. ООО "АРНЕСТ ЮНИРУСЬ", ИНН 7705183476 erid: ${erid}`);
    }
  }
  assert.equal(getReviewedDec21OzonPlacements(Date.parse("2026-12-31T23:59:59+03:00")).length, 2);
  assert.equal(getReviewedDec21OzonPlacements(Date.parse("2027-01-01T00:00:00+03:00")).length, 0);
} finally {
  Date.now = clock;
}
console.log("Dec 21 Ozon website placements PASS");
