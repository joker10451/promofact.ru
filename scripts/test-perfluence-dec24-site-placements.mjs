import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getReviewedDec24SitePlacements as reviewed, supersededByDec24SitePlacement as supersedes,
  isDec24WebsiteOnlyPlacement as siteOnly } from "../src/lib/perfluenceDec24SitePlacements.ts";
import { getReviewedDec22SitePlacements } from "../src/lib/perfluenceDec22SitePlacements.ts";
import { isPublicPerfluenceWidgetCoupon } from "../src/lib/perfluenceAffiliateSafety.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";
import { dedupeCoupons } from "../src/lib/dedupe.ts";
import { expiryTimestamp } from "../src/lib/couponExpiry.ts";

const t = Date.parse("2026-12-24T14:00:00+03:00");
const expected = new Map([
  ["citydrive", [17634783, "https://citydrive.prfl.me/sites/e55o8s", "2RanynKJSYL", "7704314221", ["SAVE1480", "1500DRIVE202", "POEHALI92", "BACK163"]]],
  ["yandeks-lavka", [17634805, "https://yalavka.prfl.me/sites/03dg9x", "2Ranyo8k3ZN", "9718101499", ["55LUG6", "300SOK463", "40AIST5", "56PFNY117"]]],
  ["yandeks-puteshestviya", [17634800, "https://travelyandex.prfl.me/sites/7dd9s9", "2RanynpxCBE", "7704340327", ["PF-ALL2O27-CP3PS", "PF-ESHELETO-IENGEX", "PF-CHUDO27-ASVQH", "SHARJAH26"]]],
]);
const list = reviewed(t);
assert.equal(list.length, 14);
assert.equal(new Set(list.map(c => c.id)).size, 14);
for (const [slug, [post, url, erid, inn, codes]] of expected) {
  const group = list.filter(c => c.store.slug === slug);
  assert.deepEqual(group.map(c => c.promocode.code).sort(), codes.slice().sort());
  for (const c of group) {
    assert.equal(Math.floor(c.id / 1000), post);
    assert.equal(c.affiliate.link, url + "?erid=" + erid);
    assert.equal(c.affiliate.landingLink, c.affiliate.link);
    assert.equal(c.affiliate.ordMarker, erid);
    assert.match(c.affiliate.ordText, new RegExp("ИНН " + inn));
    assert.match(c.affiliate.ordText, new RegExp("erid: " + erid + "$"));
    assert.ok(isPublicPerfluenceWidgetCoupon(c));
    assert.ok(siteOnly(c));
    const tg = {...c, affiliate: {...c.affiliate, link: "https://example.prfl.me/smart_zakupka/other?erid=OTHER12345", ordMarker: "OTHER12345"}};
    assert.equal(siteOnly(tg), false, "Independently marked Telegram placements are unaffected");
    assert.equal(siteOnly({...c, affiliate: {...c.affiliate, link: c.affiliate.link.replace("/sites/", "/smart_zakupka/")}}), false);
    assert.ok(supersedes({...c, promocode: {...c.promocode, code: c.promocode.code.toLowerCase()}}, t));
    assert.equal(supersedes({...c, store: {...c.store, id: -1}}, t), false);
    assert.equal(supersedes({...c, promocode: {...c.promocode, code: "UNRELATED"}}, t), false);
    assert.ok(reviewed(expiryTimestamp(c.promocode.expires)).some(x => x.id === c.id));
    assert.ok(!reviewed(expiryTimestamp(c.promocode.expires) + 1).some(x => x.id === c.id));
  }
}
const byCode = new Map(list.map(c => [c.promocode.code, c]));
const old = getReviewedDec22SitePlacements(t);
const premium = old.find(c => c.promocode.code === "PF-PREMIUMPRO2O27-DIUH3");
const overduePremium = JSON.parse(readFileSync(new URL("../src/data/dynamic-overdue-erids.json", import.meta.url), "utf8")).erids.includes("2RanynDFjCG");
if (overduePremium) {
  assert.equal(premium, undefined, "Current overdue gate hides the exact historical premium placement");
  const existingTravel = list.find(c => c.store.slug === "yandeks-puteshestviya");
  assert.equal(supersedes({ ...existingTravel, promocode: { ...existingTravel.promocode, code: "PF-PREMIUMPRO2O27-DIUH3" } }, t), false,
    "Independent historical code still is not superseded by Dec24");
} else {
  assert.equal(supersedes(premium, t), false);
  assert.equal(premium.affiliate.ordMarker, "2RanynDFjCG");
}
assert.equal(old.filter(c => supersedes(c, t)).length, 3);
const deduped = dedupeCoupons([{ source: "custom", coupons: [...list, ...old.filter(c => !supersedes(c, t))] }]).coupons;
for (const code of byCode.keys()) assert.equal(deduped.filter(c => c.promocode.code === code).length, 1, code);
assert.equal(deduped.some(c => c.promocode.code === "PF-PREMIUMPRO2O27-DIUH3" && c.affiliate.ordMarker === "2RanynDFjCG"), !overduePremium);
const flash = byCode.get("PF-ESHELETO-IENGEX");
const flashFrom = Date.parse("2026-12-24T00:01:00+03:00");
const flashEnd = Date.parse("2026-12-25T00:00:00+03:00");
assert.ok(!reviewed(flashFrom - 1).some(c => c.id === flash.id));
assert.ok(reviewed(flashFrom).some(c => c.id === flash.id));
assert.ok(reviewed(flashEnd - 1).some(c => c.id === flash.id));
assert.ok(!reviewed(flashEnd).some(c => c.id === flash.id));
for (const terms of [/100 000 ₽/, /00:01/, /23:59 МСК/, /25\.10\.2027 по 14\.11\.2027/, /одно применение на аккаунт/i, /100% предоплата/, /Не суммируется с баллами Яндекс Плюс/])
  assert.match(flash.promocode.terms, terms);
assert.equal(flash.promocode.isUniversal, true);
const lavka = byCode.get("56PFNY117");
assert.equal(lavka.promocode.minimumOrder.value, 900);
assert.equal(lavka.promocode.isFirstOrderOnly, true);
for (const [code, discount, restrictions] of [
  ["SAVE1480", "−50%", /2 поездки.*500 ₽/],
  ["1500DRIVE202", "−1 500 ₽", /5 поездок.*300 ₽/],
  ["POEHALI92", "до 200 ₽", /не более 50%.*30 дней/],
  ["BACK163", "−200 ₽", /60 дней/],
  ["55LUG6", "−55%", /900 ₽.*850 ₽/],
  ["300SOK463", "−300 ₽", /600 ₽/],
  ["40AIST5", "−40%", /900 ₽.*более года.*700 ₽/],
  ["56PFNY117", "−56%", /900 ₽.*1 000 ₽/],
  ["PF-ESHELETO-IENGEX", "−20%", /100 000 ₽.*25\.10–14\.11\.2027/],
  ["PF-CHUDO27-ASVQH", "−15%", /2 000 ₽/],
  ["SHARJAH26", "−25%", /Шардже.*3 000 ₽/],
]) {
  const c = byCode.get(code);
  const v = refineOffer(c.promocode.bonusName, c.promocode.terms, code, c.store.name, c.promocode.isFirstOrderOnly);
  assert.equal(v.discount, discount, code);
  assert.match(v.condition, restrictions, code);
}
const pipeline = readFileSync(new URL("../src/lib/perfluence.ts", import.meta.url), "utf8");
assert.match(pipeline, /getReviewedDec22SitePlacements\(\)\.filter\(c => !supersededByDec24SitePlacement\(c\)\)/);
assert.match(pipeline, /\[\.\.\.reviewedDec24Placements, \.\.\.reviewedDec22Placements/);
assert.match(pipeline, /reviewedDec24Placements\.includes\(coupon\) \|\| reviewedDec22Placements/);
assert.match(pipeline, /reviewedDec24Placements\.includes\(c\) \|\| reviewedDec22Placements/);
const platiExpected = [
  ["PRFLS-27NEA", 17527860001, "wm8rh9", "2RanykT6Ky6", "2026-12-31T00:59:59+03:00", /800 ₽.*5 \$.*1 000 ₽/],
  ["PFPLPCGN", 17527862001, "g3crku", "2RanykW4JXn", "2026-12-31T23:59:59.999+03:00", /3 000 ₽.*5 \$/],
];
for (const [code, id, path, erid, expiry, terms] of platiExpected) {
  const c = byCode.get(code);
  assert.equal(c.id, id);
  assert.equal(c.store.slug, "plati-po-miru");
  assert.equal(c.affiliate.link, "https://platipomiru.prfl.me/sites/" + path + "?erid=" + erid);
  assert.equal(c.affiliate.landingLink, c.affiliate.link);
  assert.equal(c.affiliate.ordMarker, erid);
  assert.match(c.affiliate.ordText, new RegExp("ИНН 9703231520.*erid: " + erid + "$"));
  assert.equal(c.promocode.expires, expiry);
  assert.match(c.promocode.terms, terms);
  assert.ok(siteOnly(c));
  assert.ok(isPublicPerfluenceWidgetCoupon(c));
  const cachedTelegram = {...c, affiliate: {...c.affiliate, link: "https://platipomiru.prfl.me/smart_zakupka/old?erid=OLD789123"}};
  assert.ok(supersedes(cachedTelegram, t));
  assert.ok(supersedes(cachedTelegram, expiryTimestamp(expiry) + 1), "Old Telegram placement must not reappear after coupon expiration");
  assert.ok(!reviewed(expiryTimestamp(expiry) + 1).some(x => x.id === id));
  for (const unrelated of ["PRFA5HT", "PERPRRVF"]) {
    assert.equal(supersedes({...cachedTelegram, promocode: {...c.promocode, code: unrelated}}, t), false);
  }
}

// Test actual merge entry point against the versioned widget containing the stale Telegram groups.
const savedNow = Date.now;
try {
  Date.now = () => t;
  const { getCoupons } = await import("../src/lib/perfluence.ts");
  const actual = (await getCoupons()).filter(c => c.store.slug === "plati-po-miru");
  for (const [code, id, path, erid] of platiExpected) {
    const found = actual.filter(c => c.promocode.code === code);
    assert.equal(found.length, 1, code);
    assert.equal(found[0].id, id, code);
    assert.equal(found[0].affiliate.link, "https://platipomiru.prfl.me/sites/" + path + "?erid=" + erid);
  }
  Date.now = () => Date.parse("2026-12-31T01:00:00+03:00");
  const expired = (await getCoupons()).filter(c => c.store.slug === "plati-po-miru");
  assert.ok(!expired.some(c => c.promocode.code === "PRFLS-27NEA"), "Expired code must not reappear from bundled widget");
  assert.ok(expired.some(c => c.promocode.code === "PFPLPCGN"));
} finally { Date.now = savedNow; }

console.log("PASS Dec24: exact 14 verified website placements, caps, Moscow start/expiry, stale/dedupe, site-only ERID identity, and public merged Plati catalog.");

await import("./test-perfluence-dec25-site-placements.mjs");

await import("./test-perfluence-dec25-published-recovery.mjs");
