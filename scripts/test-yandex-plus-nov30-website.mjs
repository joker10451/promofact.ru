import assert from "node:assert/strict";
import fs from "node:fs";
import { YANDEX_PLUS_NOV30_WEBSITE_OFFER as offer, YANDEX_PLUS_NOV30_SITE_LINK as link, YANDEX_PLUS_NOV30_ERID as erid } from "../src/lib/perfluenceYandexPlusNov30.ts";
import { isApprovedOct28PublisherPlacement } from "../src/lib/perfluenceOct28Website.ts";
import { isApprovedPublicCouponPlacement, parsePayload, getCoupons } from "../src/lib/perfluence.ts";
import { getCustomCoupons } from "../src/lib/customCoupons.ts";
import { isCouponActive } from "../src/lib/couponExpiry.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";
import { dedupeCoupons } from "../src/lib/dedupe.ts";

assert.equal(offer.promocode.code, "2DPEP4GFQF");
assert.equal(offer.affiliate.link, "https://yaplus45.prfl.me/sites/yl3bv1?erid=2RanyneTsP2");
assert.equal(offer.affiliate.ordMarker, erid);
assert.match(offer.affiliate.ordText, /ООО «ЯНДЕКС» ИНН 7736207543/);
assert.equal(offer.promocode.isFirstOrderOnly, false);
assert.equal(offer.promocode.isUniversal, false);
assert.match(offer.promocode.terms, /более 30 дней.*ранее не использовал услугу реактивации за 1 ₽/);
assert.equal(isApprovedOct28PublisherPlacement(offer), true);
assert.equal(isApprovedPublicCouponPlacement(offer), true);
const refined = refineOffer(offer.promocode.bonusName, offer.promocode.terms, offer.promocode.code, offer.store.name, false);
assert.equal(refined.discount, "45 дней бесплатно / 30 дней за 1 ₽");
assert.doesNotMatch(refined.discount, /−1 ₽/);
const forged = structuredClone(offer);
forged.affiliate.link = "https://yaplus45.prfl.me/smart_zakupka/old?erid=" + erid;
assert.equal(isApprovedPublicCouponPlacement(forged), false);
assert.equal(isCouponActive(offer.promocode.expires, Date.parse("2026-12-31T23:59:59+03:00")), true);
assert.equal(isCouponActive(offer.promocode.expires, Date.parse("2027-01-01T00:00:00+03:00")), false);
const widget = parsePayload(fs.readFileSync("src/data/perfluence-feed.json", "utf8"));
const old = widget.filter((coupon) => coupon.store.slug === "yandex-plus" && coupon.promocode.code === offer.promocode.code);
assert(old.length > 0, "Exercise the same-code widget placement that must not win attribution");
const deduped = dedupeCoupons([{ source: "custom", coupons: [offer] }, { source: "perfluence", coupons: old }]).coupons;
assert.equal(deduped.length, 1);
assert.equal(deduped[0].affiliate.link, link);
const realNow = Date.now;
try {
  Date.now = () => Date.parse("2026-11-30T12:00:00+03:00");
  const catalog = await getCoupons();
  const current = catalog.filter((coupon) => coupon.store.slug === "yandex-plus" && coupon.promocode.code === offer.promocode.code);
  assert.equal(current.length, 1);
  const overdueNow = JSON.parse(fs.readFileSync("src/data/dynamic-overdue-erids.json", "utf8")).erids.includes(erid);
  if (overdueNow) {
    assert.equal(current[0].affiliate.link, "https://yaplus45.prfl.me/sites/iureo3?erid=2RanykQ7M7S", "Current overdue flag must not revive the historical placement");
    assert.equal(current[0].affiliate.ordMarker, "2RanykQ7M7S");
  } else {
    assert.equal(current[0].affiliate.link, link);
  }
  assert.equal(isCouponActive("2026-11-29T23:59:59+03:00", Date.now()), false,
    "An annual offer expired 29 November must remain hidden on 30 November");
  assert.equal(getCustomCoupons(Date.now()).some((coupon) => coupon.id === 2233202612041), false,
    "The December 4 relaunch of 8JPJQGM5JU in customCoupons must stay unpublished on 30 November");
  for (const annual of catalog.filter((coupon) => coupon.store.slug === "yandex-plus" && coupon.promocode.code === "8JPJQGM5JU")) {
    assert.equal(annual.affiliate.ordMarker, "2RanykF2Lc4",
      "Any active 8JPJQGM5JU in feed must be the renewed December creative");
    assert.equal(isCouponActive(annual.promocode.expires, Date.now()), true);
  }
  Date.now = () => Date.parse("2027-01-01T00:00:00+03:00");
  const afterExpiry = await getCoupons();
  // Perfluence published website post 17536346 (promofact.ru) on 4 Dec 2026.
  // Verified in the cabinet on 24 Dec 2026: same 2DPEP4GFQF code, distinct
  // placement/ERID, expires 31 Jan 2027 at 23:59 Moscow, not 31 Dec.
  // https://dash.perfluence.net/posts/update/17536346
  const renewedLink = "https://yaplus45.prfl.me/sites/iureo3?erid=2RanykQ7M7S";
  const renewedMarker = "2RanykQ7M7S";
  const sameCodeAfter = afterExpiry.filter(coupon => coupon.store.slug === "yandex-plus" && coupon.promocode.code === offer.promocode.code);
  assert.equal(sameCodeAfter.length, 1, "The expired November placement must not duplicate the separately approved January publication");
  assert.equal(sameCodeAfter[0].affiliate.link, renewedLink);
  assert.equal(sameCodeAfter[0].affiliate.ordMarker, renewedMarker);
  assert.notEqual(sameCodeAfter[0].affiliate.ordMarker, erid);
  assert.equal(afterExpiry.some(coupon => coupon.store.slug === "yandex-plus" && coupon.promocode.code === "8JPJQGM5JU"), false,
    "The annual 8JPJQGM5JU offer still expires on 31 December");
  Date.now = () => Date.parse("2027-01-31T23:59:59.999+03:00");
  const lastMoment = await getCoupons();
  assert.ok(lastMoment.some(coupon => coupon.store.slug === "yandex-plus" &&
    coupon.promocode.code === offer.promocode.code && coupon.affiliate.link === renewedLink &&
    coupon.affiliate.ordMarker === renewedMarker), "The verified January publication must remain active through its own Moscow deadline");
  Date.now = () => Date.parse("2027-02-01T00:00:00+03:00");
  const afterRenewal = await getCoupons();
  assert.equal(afterRenewal.some(coupon => coupon.store.slug === "yandex-plus" &&
    coupon.promocode.code === offer.promocode.code && (coupon.affiliate.ordMarker === erid || coupon.affiliate.ordMarker === renewedMarker)), false,
    "Both expired placements must be absent after the verified January deadline");
} finally { Date.now = realNow; }
console.log("Yandex Plus renewed website placement: exact pricing/eligibility, attribution, dedupe and expiry exclusion PASS");
