import assert from "node:assert/strict";
import { getAllStores } from "../src/lib/perfluence.ts";
import { LEGACY_STORE_REDIRECTS } from "../src/lib/legacyRedirects.ts";
import { carriesOverduePlacement } from "../src/lib/overduePlacements.ts";
import { isCouponActive } from "../src/lib/couponExpiry.ts";

assert.equal(LEGACY_STORE_REDIRECTS.sberbank, "/store/debetovaya-sberkarta",
  "Duplicate /store/sberbank must 301-redirect to canonical /store/debetovaya-sberkarta");

// Historical approved placements ended on 29 November; verify their contract
// inside that interval rather than requiring expired offers to remain published.
const realNow = Date.now;
let stores;
try {
  Date.now = () => Date.parse("2026-11-28T12:00:00+03:00");
  stores = await getAllStores();
} finally {
  Date.now = realNow;
}
const sberkartaStore = stores.find((s) => s.slug === "debetovaya-sberkarta");
assert.ok(sberkartaStore, "Canonical debetovaya-sberkarta must exist in store registry");
for (const sbercard of sberkartaStore.coupons) {
  assert.equal(carriesOverduePlacement(sbercard), false, "SberCard offer must not carry overdue ERID");
  assert.ok(sbercard.affiliate.ordMarker && sbercard.affiliate.ordText.includes(`erid: ${sbercard.affiliate.ordMarker}`));
  assert.ok(sbercard.affiliate.link.includes("/sites/"), `SberCard site offer must use /sites/ link, got ${sbercard.affiliate.link}`);
}

const premierStore = stores.find((s) => s.slug === "premier");
assert.ok(premierStore && premierStore.coupons.length >= 1, "PREMIER must stay active from Perfluence feed");
for (const c of premierStore.coupons) {
  assert.equal(carriesOverduePlacement(c), false, "PREMIER feed offer must not use overdue ERID");
  assert.ok(c.affiliate.ordMarker && c.affiliate.ordText.includes(`erid: ${c.affiliate.ordMarker}`));
  assert.ok(c.affiliate.link.includes("/sites/"), `PREMIER site offer must use /sites/ link, got ${c.affiliate.link}`);
}
assert.ok(
  premierStore.coupons.some((c) => c.promocode.code === "yrgm69y3" && c.affiliate.ordMarker === "2RanymRJo7A"),
  "PREMIER must expose promofact.ru code yrgm69y3 with erid 2RanymRJo7A",
);
assert.ok(
  premierStore.coupons.some((c) => c.promocode.code === "" && c.affiliate.ordMarker === "2RanynPoPjz"),
  "PREMIER must expose promofact.ru 70-day link offer with erid 2RanynPoPjz",
);

const currentStores = await getAllStores();
for (const coupon of currentStores.find((store) => store.slug === "premier")?.coupons || []) {
  assert.equal(isCouponActive(coupon.promocode.expires), true, "Current PREMIER storefront must never expose expired offers");
  assert.equal(carriesOverduePlacement(coupon), false, "Current PREMIER storefront must never expose overdue placements");
}
console.log("SberCard canonical, historical approved PREMIER placements and current expiry gate PASS");
