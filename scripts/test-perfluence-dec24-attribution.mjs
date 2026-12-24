import assert from "node:assert/strict";
import { getReviewedDec24Attribution as reviewed, isReviewedDec24Attribution as exactReview, supersededByDec24Attribution as supersedes } from "../src/lib/perfluenceDec24Attribution.ts";
import { expiryTimestamp } from "../src/lib/couponExpiry.ts";
import { isPublicPerfluenceWidgetCoupon } from "../src/lib/perfluenceAffiliateSafety.ts";

const t = Date.parse("2026-12-24T18:00:00+03:00");
const list = reviewed(t);
assert.equal(list.length, 16);
const expected = [
  ["food-band", 17629172, "https://foodbandru.prfl.me/sites/77rpnv", "2Ranym4eiB6", "7743486432",
    ["DVJ352", "DVV6", "DVD351", "DVF351", "DVG350", "DVA351", "DVB351", "DVS350"]],
  ["sunlight-ru", 17626751, "https://sunlight.prfl.me/sites/0r45r7", "2Ranyo7WVqE", "7731316845",
    ["pfnd82854", "pfdc53396", "pfd18869", "pfdn87833"]],
  ["vkusvill-dostavka", 17606769, "https://vksvl.prfl.me/sites/v1ru4d", "2Ranyo4Q812", "1217700253671",
    ["VSTCLCZ", "VSYGG5G", "VSDJR76"]],
  ["vkusvill-dostavka", 17536324, "https://vksvl.prfl.me/sites/2q5xu9", "2RanyoADg4k", "1217700253671",
    ["30V8RX3X"]],
];
for (const [slug, post, link, erid, org, codes] of expected) {
  const group = list.filter(c => c.store.slug === slug && Math.floor(c.id / 1000) === post);
  assert.deepEqual(group.map(c => c.promocode.code).sort(), codes.slice().sort());
  for (const c of group) {
    assert.equal(c.affiliate.link, link + "?erid=" + erid);
    assert.equal(c.affiliate.landingLink, c.affiliate.link);
    assert.equal(c.affiliate.ordMarker, erid);
    assert.ok(c.affiliate.ordText.includes(org));
    assert.ok(c.affiliate.ordText.endsWith("erid: " + erid));
    assert.ok(isPublicPerfluenceWidgetCoupon(c));
    const deadline = expiryTimestamp(c.promocode.expires);
    assert.ok(reviewed(deadline).some(x => x.id === c.id));
    assert.ok(!reviewed(deadline + 1).some(x => x.id === c.id));
    const stale = {...c, affiliate: {...c.affiliate, link: link.replace("/sites/", "/smart_zakupka/") + "?erid=OLD123456", ordMarker:"OLD123456"}};
    assert.ok(supersedes(stale, t));
    assert.ok(exactReview(c, t));
    assert.equal(exactReview(stale, t), false);
    assert.equal(exactReview({...c, affiliate: {...c.affiliate, ordMarker: "OTHER123456"}}, t), false);
    assert.equal(exactReview(c, deadline + 1), false);
    assert.ok(supersedes(stale, deadline + 1));
    assert.ok(supersedes(c, deadline + 1));
    const newSiteLink = new URL(c.affiliate.link);
    newSiteLink.pathname = "/sites/next-reviewed-publication";
    newSiteLink.searchParams.set("erid","NEW1234567");
    const freshSite = {...c, id: c.id + 1000000000, affiliate:{link: newSiteLink.href,
      landingLink: newSiteLink.href, ordMarker:"NEW1234567", ordText:c.affiliate.ordText.replace(erid,"NEW1234567")}};
    assert.ok(isPublicPerfluenceWidgetCoupon(freshSite));
    assert.equal(supersedes(freshSite,t),false);
    assert.equal(supersedes(freshSite,deadline + 1),false);
    assert.equal(exactReview(freshSite,t),false);
    if (slug === "vkusvill-dostavka") for (const legacy of [
      "https://vksvl.prfl.me/sites/ni6chn?erid=2RanyncweGj",
      "https://vksvl.prfl.me/sites/etfzjw?erid=2RanynbTrL4",
      "https://vksvl.prfl.me/sites/wly5gq?erid=2Ranyo8ey8Q",
      "https://vksvl.prfl.me/sites/v1ru4d?erid=2Ranyo4Q812",
      "https://vksvl.prfl.me/sites/2q5xu9?erid=2RanyoADg4k",
    ]) {
      const old = {...c, affiliate:{...c.affiliate,link:legacy}};
      assert.ok(supersedes(old,t)); assert.ok(supersedes(old,deadline + 1));
    }
    assert.equal(supersedes({...stale, store:{...c.store,id: -1}}, t), false);
    assert.equal(supersedes({...stale, promocode:{...c.promocode,code: "UNRELATED"}}, t), false);
    assert.equal(supersedes({...stale, affiliate:{...c.affiliate,link:"https://other.invalid"}}, t), false);
  }
}
const byCode = Object.fromEntries(list.map(c => [c.promocode.code,c]));
for (const code of ["pfdc53396", "pfd18869"]) assert.equal(byCode[code].promocode.isUniversal, true);
for (const code of ["pfnd82854", "pfdn87833"]) assert.equal(byCode[code].promocode.isFirstOrderOnly, true);
assert.equal(byCode.DVJ352.promocode.minimumOrder.value, 745);
assert.match(byCode.DVJ352.promocode.bonusName, /до 35%/);
assert.match(byCode.DVV6.promocode.terms, /Не суммируется/);
assert.equal(byCode.DVF351.promocode.isFirstOrderOnly, true);
for (const [code, min] of [["VSTCLCZ",3000],["VSYGG5G",1250],["VSDJR76",1000],["30V8RX3X",1500]]) {
  assert.equal(byCode[code].promocode.isFirstOrderOnly, true);
  assert.equal(byCode[code].promocode.minimumOrder.value,min);
}
assert.equal(byCode.DVJ352.promocode.expires, "2027-01-21T23:59:59.999+03:00");
assert.equal(byCode.DVV6.promocode.expires, "2027-01-10T23:59:59.999+03:00");
assert.equal(byCode["30V8RX3X"].promocode.expires, "2027-01-02T23:59:59.999+03:00");
assert.equal(byCode.VSTCLCZ.promocode.expires, "2027-01-16T23:59:59.999+03:00");
assert.equal(byCode.pfdc53396.promocode.expires, "2026-12-25T23:59:59.999+03:00");
for (const [base, code] of [[byCode.DVJ352, "DVL351"],[byCode.VSTCLCZ,"50VBJY4H"],[byCode.VSTCLCZ,"35VEM5EY"]]) {
  const held = {...base,promocode:{...base.promocode,code}};
  assert.equal(supersedes(held,t),false);
  assert.equal(byCode[code],undefined);
}

// Exercise production catalog + public fallback snapshot on the bundled
// input, with a deterministic clock. Never fetch or click affiliate URLs.
const savedNow = Date.now;
const savedEnv = process.env.NODE_ENV;
try {
  process.env.NODE_ENV = "production";
  Date.now = () => t;
  const { getCoupons, getPerfluenceCoupons } = await import("../src/lib/perfluence.ts");
  const { toCatalogCoupon } = await import("../src/lib/catalogCoupon.ts");
  const { GET: catalogApi } = await import("../src/app/api/catalog/route.ts");
  const freshApi = async () => { const result = await catalogApi(); assert.equal(result.status, 200); return (await result.json()).coupons; };
  for (const all of [await getCoupons(), await getPerfluenceCoupons()]) {
    for (const c of list) {
      const match = all.filter(x => x.store.id === c.store.id && x.promocode.code.toUpperCase() === c.promocode.code.toUpperCase());
      assert.equal(match.length, 1, c.promocode.code);
      assert.equal(match[0].affiliate.link, c.affiliate.link, c.promocode.code);
      assert.equal(match[0].affiliate.ordMarker, c.affiliate.ordMarker);
      assert.equal(toCatalogCoupon(match[0]).affiliate.link, c.affiliate.link);
    }
  }
  const api = await freshApi();
  for (const c of list) {
    const matching = api.filter(x => x.store.id === c.store.id && x.promocode.code.toUpperCase() === c.promocode.code.toUpperCase());
    assert.equal(matching.length, 1, c.promocode.code);
    assert.equal(matching[0].affiliate.link, c.affiliate.link);
    assert.ok(matching[0].affiliate.ordText.includes(c.affiliate.ordMarker));
  }
  Date.now = () => Date.parse("2026-12-26T00:00:00+03:00");
  for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
    assert.ok(!all.some(c => c.store.id === 1100 && list.some(x => x.store.id === 1100 && x.promocode.code.toUpperCase() === c.promocode.code.toUpperCase())));
  }
  Date.now = () => Date.parse("2027-01-22T00:00:00+03:00");
  for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
    assert.ok(!all.some(c => list.some(x => x.store.id === c.store.id && x.promocode.code.toUpperCase() === c.promocode.code.toUpperCase())));
  }
} finally {
  Date.now = savedNow;
  if (savedEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = savedEnv;
}
console.log("PASS Dec24 attribution: exact 16 placements, independent ERID/terms, three unresolved untouched codes, Moscow tracking expiry and real public catalog/snapshot/API response.");
