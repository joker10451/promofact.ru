import assert from "node:assert/strict";

const { buildCpaDeeplink } = await import("../src/lib/cpaDeeplink.ts");
const { isGdeSlonPartnerLink } = await import("../src/lib/perfluenceAffiliateSafety.ts");
const { couponAffiliateNetwork } = await import("../src/lib/affiliateNetwork.ts");
const { computeCtrBoost } = await import("../src/lib/offerTelemetry.ts");

// 1. GdeSlon deeplink builder + fail-closed ERID/HTTPS checks
const gsLink = buildCpaDeeplink({
  network: "gdeslon",
  affiliateHash: "75316468914a6ac0a929299bb839243332f9bbda",
  merchantId: 469323,
  erid: "2SDnje76qY1",
  targetUrl: "https://travel.yandex.ru/promo",
  subId: "store_page",
});
assert.ok(gsLink && gsLink.startsWith("https://xf.gdeslon.ru/ck/75316468914a6ac0a929299bb839243332f9bbda/469323?"));
assert.ok(gsLink.includes("erid=2SDnje76qY1"));
assert.ok(gsLink.includes("goto=https%3A%2F%2Ftravel.yandex.ru%2Fpromo"));
assert.equal(isGdeSlonPartnerLink(gsLink), true);
assert.equal(isGdeSlonPartnerLink("https://trckcp.com/dl/8302R0I7fEbw/1574/?erid=2SDnjcDRW3d"), true);
assert.equal(isGdeSlonPartnerLink("https://evil.example.com/ck/123"), false);

// Fail-closed on missing ERID or non-HTTPS target
assert.equal(
  buildCpaDeeplink({
    network: "gdeslon",
    affiliateHash: "75316468914a6ac0a929299bb839243332f9bbda",
    merchantId: 469323,
    erid: "",
    targetUrl: "https://travel.yandex.ru/",
  }),
  null,
);
assert.equal(
  buildCpaDeeplink({
    network: "advcake",
    offerHash: "73da0965a8719781",
    erid: "LdtCKHL1V",
    targetUrl: "javascript:alert(1)",
  }),
  null,
);

// 2. Affiliate network provenance for 10M GdeSlon and 7M GetBlogger bands
assert.equal(couponAffiliateNetwork({ store: { id: 10_000_123 }, promocode: { group: "" } }), "gdeslon");
assert.equal(couponAffiliateNetwork({ store: { id: 7_700_005 }, promocode: { group: "getblogger" } }), "getblogger");
assert.equal(couponAffiliateNetwork({ store: { id: 8_123_456 }, promocode: { group: "" } }), "advcake");

// 3. Bayesian CTR boost: proven 25/100 beats tiny-sample 1/1
assert.ok(computeCtrBoost(100, 25) > computeCtrBoost(1, 1));
assert.ok(computeCtrBoost(100, 25) > computeCtrBoost(100, 2));

console.log("Competitor upgrades tests PASS");
