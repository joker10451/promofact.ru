import assert from "node:assert/strict";
import fs from "node:fs";
import { TANUKI_OCT16_OFFERS, TANUKI_OCT16_ERID, TANUKI_OCT16_LINK } from "../src/lib/perfluenceRotatedOffers.ts";
import { isCouponActive } from "../src/lib/couponExpiry.ts";
import { dedupeCoupons } from "../src/lib/dedupe.ts";
import { withoutForbiddenTanukiCoPromotion } from "../src/lib/publisherPlacementRules.ts";
import { isApprovedPublicCouponPlacement } from "../src/lib/perfluence.ts";

const expected = {
  "20SA1244": { expires:"2026-11-26T23:59:59+03:00", percent:"20%", min:"1 090", first:true },
  "15SA1244": { expires:"2026-11-26T23:59:59+03:00", percent:"15%", min:"1 490", first:false },
  "ZB1177": { expires:"2026-11-01T23:59:59+03:00", percent:"Запечённый краб", min:"1 490", first:false },
  "SA1244": { expires:"2026-11-15T23:59:59+03:00", percent:"Мега-ролл", min:"1 490", first:false },
};
assert.equal(TANUKI_OCT16_LINK, "https://tanukifamily.prfl.me/sites/jyhh6e?erid=2RanyoGYb6K");
assert.equal(TANUKI_OCT16_ERID, "2RanyoGYb6K");
assert.equal(TANUKI_OCT16_OFFERS.length,4);
assert.deepEqual(new Set(TANUKI_OCT16_OFFERS.map(c=>c.promocode.code)),new Set(Object.keys(expected)));
for (const coupon of TANUKI_OCT16_OFFERS) {
  const c=coupon.promocode; const ref=expected[c.code];
  assert(ref, "Unexpected coupon code");
  assert.equal(coupon.store.slug,"tanukifamily");
  assert.equal(c.expires,ref.expires);
  assert.equal(c.isFirstOrderOnly,ref.first);
  assert.equal(coupon.affiliate.link,TANUKI_OCT16_LINK);
  assert.equal(coupon.affiliate.landingLink,TANUKI_OCT16_LINK);
  assert.equal(coupon.affiliate.ordMarker,TANUKI_OCT16_ERID);
  assert(coupon.affiliate.ordText.includes("ООО") &&
    coupon.affiliate.ordText.includes("Корсика") &&
    coupon.affiliate.ordText.includes("7730290633") &&
    coupon.affiliate.ordText.includes("erid: "+TANUKI_OCT16_ERID));
  assert(c.bonusName?.includes(ref.percent??"ZB1177"));
  if(ref.min)assert(c.terms?.includes(ref.min));
  assert.equal(isCouponActive(c.expires,new Date(ref.expires).getTime()-1000),true);
  assert.equal(isCouponActive(c.expires,new Date(ref.expires).getTime()+1000),false);
  assert.equal(c.isBarcode,false);
}

const confirmedGift = TANUKI_OCT16_OFFERS.find(c=>c.promocode.code==="ZB1177");
assert(confirmedGift && confirmedGift.promocode.bonusName.includes("Ролл «Запечённый краб»"));
assert(confirmedGift.promocode.bonusName.includes("от 1 490 ₽"));
assert(confirmedGift.promocode.terms?.includes("ролл «Запечённый краб» в подарок"));
assert(!confirmedGift.promocode.terms?.includes("не предоставлены"));
const old = TANUKI_OCT16_OFFERS[0];
const stale={...old,id:992390, promocode:{...old.promocode,id:992390},
  affiliate:{...old.affiliate,link:"https://tanuki.prfl.me/sites/qbsv4v?erid=2RanymzKnrw",
  landingLink:"https://tanuki.prfl.me/sites/qbsv4v?erid=2RanymzKnrw",
  ordMarker:"2RanymzKnrw",ordText:"Реклама. erid: 2RanymzKnrw"}};
const deduped=dedupeCoupons([{source:"custom",coupons:TANUKI_OCT16_OFFERS},
  {source:"perfluence",coupons:[stale]}]);
assert.equal(deduped.coupons.filter(c=>c.promocode.code==="20SA1244").length,1);
assert.equal(deduped.coupons.find(c=>c.promocode.code==="20SA1244")?.affiliate.link,TANUKI_OCT16_LINK);

const farfor={...old, store:{...old.store,name:"FARFOR",slug:"farfor"}};
const yobido={...old, store:{...old.store,name:"Ёёёёёёё (ex. Ёбидоёби)",slug:"yobidoyobi"}};
const unrelated={...old, store:{...old.store,name:"Тануки-партнёр",slug:"another-restaurant"}};
assert.deepEqual(withoutForbiddenTanukiCoPromotion([old,farfor]).map(c=>c.store.slug),["farfor"]);
assert.deepEqual(withoutForbiddenTanukiCoPromotion([old,yobido]).map(c=>c.store.slug),["yobidoyobi"]);
assert.deepEqual(withoutForbiddenTanukiCoPromotion([old,unrelated]).map(c=>c.store.slug),
 ["tanukifamily","another-restaurant"]);
assert.equal(withoutForbiddenTanukiCoPromotion(TANUKI_OCT16_OFFERS).length,4,
 "Tanuki standalone storefront remains available");

const home=fs.readFileSync("src/app/page.tsx","utf8");
const collections=fs.readFileSync("src/app/collections/[slug]/page.tsx","utf8");
const nonSiteTanuki={...old, affiliate:{...old.affiliate, link:"https://tanukifamily.prfl.me/smart_zakupka/qbsv4v?erid="+TANUKI_OCT16_ERID}};
assert.equal(isApprovedPublicCouponPlacement(old), true, "Approved Tanuki /sites/ placement must pass");
assert.equal(isApprovedPublicCouponPlacement(stale), false, "Do not surface stale tanuki.prfl.me tracking URL/ERID");
assert.equal(isApprovedPublicCouponPlacement(nonSiteTanuki), false, "Do not surface non-site Telegram Tanuki tracking URL");
assert(home.includes("withoutForbiddenTanukiCoPromotion(withoutForbiddenTravelCoPromotion(coupons))"));
const collectionLib=fs.readFileSync("src/lib/collections.ts","utf8");
assert(collections.includes("getCollectionCoupons(col, all)") &&
 collectionLib.includes("withoutForbiddenTanukiCoPromotion(coupons.filter(collection.filter))"),
 "Editorial collections and their metadata must exclude incompatible co-promotions via shared helper");
console.log("TANUKI 16 OCT: four site-approved codes, expiry, real benefit claims, URL/ERID rotation, stale suppression and prohibited combinations PASS");
