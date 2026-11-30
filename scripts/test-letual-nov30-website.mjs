import assert from "node:assert/strict";
import fs from "node:fs";
import { LETUAL_NOV30_WEBSITE_OFFERS, LETUAL_NOV30_SITE_LINK, LETUAL_NOV30_ERID, isApprovedLetualNov30WebsitePlacement } from "../src/lib/perfluenceLetualNov30.ts";
import { isApprovedOct16PublisherOffer } from "../src/lib/perfluenceOct16Offers.ts";
import { isCouponActive } from "../src/lib/couponExpiry.ts";
import { dedupeCoupons } from "../src/lib/dedupe.ts";
import { parsePayload, getCoupons } from "../src/lib/perfluence.ts";
import { getCustomCoupons } from "../src/lib/customCoupons.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";

const now = Date.parse("2026-11-30T12:00:00+03:00");
const afterCommonExpiry = Date.parse("2026-12-01T00:00:00+03:00");
const byCode = new Map(LETUAL_NOV30_WEBSITE_OFFERS.map((offer) => [offer.promocode.code, offer]));
assert.deepEqual([...byCode.keys()], ["ZF121A16WYM", "НАБЕРИ", "БОЛЬШЕ"]);
for (const offer of byCode.values()) {
  assert.equal(offer.affiliate.link, LETUAL_NOV30_SITE_LINK);
  assert.equal(new URL(offer.affiliate.link).searchParams.get("erid"), LETUAL_NOV30_ERID);
  assert.equal(offer.promocode.isFirstOrderOnly, false);
  assert.equal(offer.promocode.customerTypeLabel, "Первый и повторный заказ");
  assert.equal(isApprovedLetualNov30WebsitePlacement(offer), true);
  assert.equal(isApprovedOct16PublisherOffer(offer), true);
  assert.equal(isCouponActive(offer.promocode.expires, now), true);
  const refined = refineOffer(offer.promocode.bonusName, offer.promocode.terms, offer.promocode.code, offer.store.name, offer.promocode.isFirstOrderOnly);
  assert.equal(refined.discount, offer.promocode.bonusName.replace(/^Скидка\s+/u, ""), "Every approved tier stays in the unclipped benefit heading");
  assert.equal(refined.condition, "На первый и повторные заказы", "Mixed eligibility must not be rendered as first-only");
  assert.equal(refined.fullTerms, offer.promocode.terms);
}
assert.match(byCode.get("ZF121A16WYM").promocode.terms, /20%.*4 000.*30%.*7 000.*40%.*12 000/);
assert.match(byCode.get("НАБЕРИ").promocode.terms, /6 000.*10 000.*10 000.*15 000.*20 000.*30 000.*35 000.*50 000/);
assert.match(byCode.get("БОЛЬШЕ").promocode.terms, /60%.*7 000/);
assert.equal(isCouponActive(byCode.get("НАБЕРИ").promocode.expires, afterCommonExpiry), false);
assert.equal(isCouponActive(byCode.get("БОЛЬШЕ").promocode.expires, afterCommonExpiry), false);
assert.equal(isCouponActive(byCode.get("ZF121A16WYM").promocode.expires, afterCommonExpiry), true);
assert.equal(isCouponActive(byCode.get("ZF121A16WYM").promocode.expires, Date.parse("2027-01-01T00:00:00+03:00")), false);
const forged = structuredClone(byCode.get("ZF121A16WYM"));
forged.affiliate.link = "https://letu.prfl.me/smart_zakupka/uvv6eb?erid=" + LETUAL_NOV30_ERID;
assert.equal(isApprovedOct16PublisherOffer(forged), false);
const wrongExpiry = structuredClone(byCode.get("НАБЕРИ"));
wrongExpiry.promocode.expires = "2026-12-31T23:59:59+03:00";
assert.equal(isApprovedOct16PublisherOffer(wrongExpiry), false, "Never renew common codes beyond the approved date");
const widget = parsePayload(fs.readFileSync("src/data/perfluence-feed.json", "utf8"));
const merged = dedupeCoupons([{ source: "custom", coupons: LETUAL_NOV30_WEBSITE_OFFERS }, { source: "perfluence", coupons: widget }]).coupons;
for (const code of ["НАБЕРИ", "БОЛЬШЕ"]) {
  const offers = merged.filter((offer) => offer.store.slug === "letual" && offer.promocode.code === code);
  assert.equal(offers.length, 1);
  assert.equal(offers[0].affiliate.link, LETUAL_NOV30_SITE_LINK, "The old Telegram placement cannot override the approved website link");
}
assert.deepEqual(getCustomCoupons(afterCommonExpiry).filter((offer) => offer.store.slug === "letual").map((offer) => offer.promocode.code), ["ZF121A16WYM"]);
const realNow = Date.now;
try {
  Date.now = () => now;
  const catalog = await getCoupons();
  for (const code of byCode.keys()) assert(catalog.some((offer) => offer.store.slug === "letual" && offer.promocode.code === code && offer.affiliate.link === LETUAL_NOV30_SITE_LINK));
} finally { Date.now = realNow; }
console.log("Letual website placement: exact tiers, attribution, approval, dedupe and separate November/December expiry PASS");
