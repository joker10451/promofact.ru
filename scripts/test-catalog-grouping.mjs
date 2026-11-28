import assert from "node:assert/strict";
import { groupCatalogCoupons } from "../src/lib/catalogGrouping.ts";

const offer = (id, slug, storeId, { hit = false, code = "", discount = 0, expiry = 0 } = {}) => ({
  id,
  store: { id: storeId, slug, name: slug },
  promocode: { isHit: hit, code },
  discount,
  expiry,
});

// A ranked server offer stays ahead of an old manually preferred store or hit.
const ranked = offer(1, "new-performing-store", 100);
const manual = offer(2, "pyaterochka", 200, { hit: true, code: "HIT" });
const secondaryHit = offer(3, "new-performing-store", 101, { hit: true, code: "LATER" });
const third = offer(4, "another-store", 300);
const input = [ranked, manual, secondaryHit, third];
const before = JSON.stringify(input);
const groups = groupCatalogCoupons(input);
assert.deepEqual(groups.map((g) => g.store.slug), ["new-performing-store", "pyaterochka", "another-store"]);
assert.equal(groups[0].primaryCoupon, ranked);
assert.deepEqual(groups[0].otherCoupons, [secondaryHit]);
assert.equal(groups.length, 3, "The same public slug across two network IDs is one store");
assert.equal(JSON.stringify(input), before, "Grouping must not mutate the server's list or coupons");

// Explicit sorts select the first offer in that order, even if a later one is a hit.
const smallHit = offer(10, "same-store", 7, { hit: true, code: "SMALL", discount: 10, expiry: 900 });
const largeDeal = offer(11, "same-store", 8, { discount: 50, expiry: 800 });
const nearestDeal = offer(12, "same-store", 7, { discount: 5, expiry: 100 });
const rival = offer(13, "rival", 9, { discount: 40, expiry: 200 });
const offers = [smallHit, largeDeal, nearestDeal, rival];
const discounts = groupCatalogCoupons([...offers].sort((a, b) => b.discount - a.discount));
assert.equal(discounts[0].primaryCoupon, largeDeal);
assert.deepEqual(discounts[0].otherCoupons, [smallHit, nearestDeal]);
assert.equal(discounts[1].primaryCoupon, rival);
const expiring = groupCatalogCoupons([...offers].sort((a, b) => a.expiry - b.expiry));
assert.equal(expiring[0].primaryCoupon, nearestDeal);
assert.deepEqual(expiring[0].otherCoupons, [largeDeal, smallHit]);
assert.equal(expiring[1].primaryCoupon, rival);
assert.deepEqual(groupCatalogCoupons([]), []);
console.log("Catalog grouping: recommended order, primary-offer sort, cross-network slugs and immutability PASS");
