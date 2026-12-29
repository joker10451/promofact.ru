import assert from "node:assert/strict";
import { getReviewedDec24Attribution as reviewed, isReviewedDec24Attribution as exactReview, supersededByDec24Attribution as supersedes } from "../src/lib/perfluenceDec24Attribution.ts";
import { expiryTimestamp } from "../src/lib/couponExpiry.ts";
import { isPublicPerfluenceWidgetCoupon } from "../src/lib/perfluenceAffiliateSafety.ts";

const t = Date.parse("2026-12-24T18:00:00+03:00");
const list = reviewed(t);
const foodRotation = Date.parse("2026-12-24T21:31:23+03:00");
const latestList = reviewed(foodRotation);
assert.equal(latestList.length, 16);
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
    const lastVisible = slug === "food-band" ? foodRotation - 1 : deadline;
    assert.ok(reviewed(lastVisible).some(x => x.id === c.id));
    assert.ok(!reviewed(lastVisible + 1).some(x => x.id === c.id));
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
for (const [code,min,first] of [["pfnd82854",30000,true],["pfdc53396",15000,false],["pfd18869",80000,false],["pfdn87833",5000,true]]) {
  const promo = byCode[code].promocode;
  assert.equal(promo.expires, "2026-12-28T23:59:59.999+03:00");
  assert.equal(promo.minimumOrder.value,min);
  assert.equal(promo.isFirstOrderOnly,first);
  assert.equal(promo.isUniversal,!first);
  assert.match(promo.terms,/Хит-цена/);
  assert.match(promo.terms,/подарочные карты/);
}
for (const [base, code] of [[byCode.VSTCLCZ,"50VBJY4H"],[byCode.VSTCLCZ,"35VEM5EY"]]) {
  const held = {...base,promocode:{...base.promocode,code}};
  assert.equal(supersedes(held,t),false);
  assert.equal(byCode[code],undefined);
}

// The authenticated later Food Band post is the exact replacement from its
// publication time. It has a distinct marker, but the same eight reviewed
// code semantics; the ninth conflicting code stays quarantined at both links.
const latestFood = latestList.filter(c => c.store.id === 2417);
assert.equal(latestFood.length, 8);
assert.deepEqual(latestFood.map(c => c.promocode.code).sort(), expected[0][5].slice().sort());
const latestLink = "https://foodbandru.prfl.me/sites/tp4cml?erid=2RanyoJ292t";
const latestMarker = "2RanyoJ292t";
const oldLink = byCode.DVJ352.affiliate.link;
assert.equal(reviewed(foodRotation - 1).filter(c => c.store.id === 2417 && c.affiliate.link === oldLink).length, 8);
assert.equal(latestList.filter(c => c.store.id !== 2417).length, 8);
assert.deepEqual(latestList.filter(c => c.store.id !== 2417), list.filter(c => c.store.id !== 2417));
for (const current of latestFood) {
  const code = current.promocode.code;
  const historical = byCode[code];
  assert.equal(Math.floor(current.id / 1000), 17637023);
  assert.notEqual(current.id, historical.id);
  assert.equal(current.affiliate.link, latestLink);
  assert.equal(current.affiliate.landingLink, latestLink);
  assert.equal(current.affiliate.ordMarker, latestMarker);
  assert.equal(current.affiliate.ordText, "Реклама: ООО «Онлайн Технологии», ИНН 7743486432 erid: 2RanyoJ292t");
  assert.deepEqual({...current.promocode,id: historical.promocode.id,expires: historical.promocode.expires}, historical.promocode);
  const effective = code === "DVV6" ? "2027-01-10" : "2027-01-22";
  assert.equal(current.promocode.expires, effective + "T23:59:59.999+03:00");
  const deadline = expiryTimestamp(current.promocode.expires);
  assert.ok(exactReview(current, foodRotation));
  assert.equal(exactReview(current, foodRotation - 1), false);
  assert.equal(exactReview(historical, foodRotation), false);
  assert.ok(exactReview(current, deadline));
  assert.equal(exactReview(current, deadline + 1), false);
  assert.ok(supersedes(current,t)); // later raw snapshot must not leak into historical clock
  assert.ok(supersedes(current,deadline + 1));
  assert.ok(supersedes(historical,deadline + 1));
  assert.ok(isPublicPerfluenceWidgetCoupon(current));
  const unrelated = {...current, promocode: {...current.promocode, code: "UNRELATED"}};
  const futureLink = latestLink.replace("tp4cml", "future-reviewed-publication");
  assert.equal(supersedes(unrelated, foodRotation), false);
  assert.equal(supersedes({...current, affiliate: {...current.affiliate, link: futureLink}}, deadline + 1), false);
  assert.equal(exactReview({...current, affiliate: {...current.affiliate, ordMarker: "OTHER123456"}},foodRotation), false);
}
for (const base of [byCode.DVJ352, latestFood[0]]) {
  const conflicted = {...base, promocode: {...base.promocode, code: "DVL351"}};
  assert.ok(supersedes(conflicted,t));
  assert.ok(supersedes(conflicted, foodRotation));
  assert.ok(supersedes(conflicted, Date.parse("2027-01-23T00:00:00+03:00")));
  assert.equal(exactReview(conflicted, foodRotation), false);
  const futureLink = base.affiliate.link.replace(/\/sites\/[^?]+/, "/sites/future-reviewed-publication");
  assert.equal(supersedes({...conflicted,affiliate:{...conflicted.affiliate,link:futureLink}},foodRotation), false);
  assert.equal(supersedes({...conflicted,store:{...conflicted.store,id:-1}},foodRotation), false);
}
const isConflictedFood = c => c.store.id === 2417 && c.promocode.code.toUpperCase() === "DVL351" &&
  [oldLink,latestLink].includes(c.affiliate.link);

// Exercise production catalog + public fallback snapshot on the bundled
// input, with a deterministic clock. Never fetch or click affiliate URLs.
const savedNow = Date.now;
const savedEnv = process.env.NODE_ENV;
try {
  process.env.NODE_ENV = "production";
  Date.now = () => t;
  const { getCoupons, getPerfluenceCoupons, getPerfluenceAuditCoupons } = await import("../src/lib/perfluence.ts");
  const { toCatalogCoupon } = await import("../src/lib/catalogCoupon.ts");
  const { GET: catalogApi } = await import("../src/app/api/catalog/route.ts");
  const freshApi = async () => { const result = await catalogApi(); assert.equal(result.status, 200); return (await result.json()).coupons; };
  const sourceRotated = (await getPerfluenceAuditCoupons()).filter(c => c.store.id === 2417 && c.affiliate.link === latestLink);
  // Original widget IDs, link/marker and terms remain available to diagnostics.
  // A later feed may remove the raw post; the reviewed rows remain deterministic.
  for (const source of sourceRotated) if (latestFood.some(c => c.promocode.code === source.promocode.code) || isConflictedFood(source)) {
    assert.ok(supersedes(source,t));
    assert.ok(supersedes(source,foodRotation));
  }
  const assertCurrent = (all, expected, excludedLink) => {
    assert.ok(!all.some(c => c.store.id === 2417 && c.affiliate.link === excludedLink));
    assert.ok(!all.some(isConflictedFood));
    for (const c of expected) {
      const match = all.filter(x => x.store.id === c.store.id && x.promocode.code.toUpperCase() === c.promocode.code.toUpperCase());
      assert.equal(match.length, 1, c.promocode.code);
      assert.equal(match[0].id, c.id, c.promocode.code);
      assert.equal(match[0].affiliate.link, c.affiliate.link, c.promocode.code);
      assert.ok(match[0].affiliate.ordText.includes(c.affiliate.ordMarker));
      assert.equal(match[0].promocode.expires, c.promocode.expires);
    }
  };
  for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
    assertCurrent(all, list, latestLink);
  }
  Date.now = () => foodRotation;
  for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
    assertCurrent(all, latestList, oldLink);
  }
  for (const c of await getCoupons()) if (latestFood.some(x => x.id === c.id)) {
    assert.equal(toCatalogCoupon(c).affiliate.link, latestLink);
  }
  // Renewal is visible immediately after the previous (25 Dec) cutoff and
  // through the last millisecond on 28 Dec; four additional exact codes are
  // approved from the separate 26 Dec review, not before.
  const sunRows = list.filter(c => c.store.id === 1100);
  const sunCodes = sunRows.map(c => c.promocode.code).sort();
  for (const timestamp of ["2026-12-26T00:00:00+03:00", "2026-12-28T23:59:59.999+03:00"]) {
    Date.now = () => Date.parse(timestamp);
    const expected = Date.now() >= Date.parse("2026-12-26T17:33:00+03:00")
      ? [...sunCodes, "pfnd92428", "pfdc64274", "pfd46400", "pfdn53615"].sort() : sunCodes;
    for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
      assertCurrent(all, sunRows, oldLink);
      assert.deepEqual(all.filter(c => c.store.id === 1100 && c.affiliate.link === "https://sunlight.prfl.me/sites/0r45r7?erid=2Ranyo7WVqE").map(c => c.promocode.code).sort(),expected);
    }
  }
  Date.now = () => Date.parse("2026-12-29T00:00:00+03:00");
  for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
    assert.ok(!all.some(c => c.store.id === 1100 && (c.affiliate.link === "https://sunlight.prfl.me/sites/0r45r7?erid=2Ranyo7WVqE" || sunCodes.some(x => x.toUpperCase() === c.promocode.code.toUpperCase()))));
  }
  // Renewal is a new, exact authenticated source review, not a rewrite of
  // past publication state. All eight reappear with their same IDs and marker.
  const renewal = Date.parse("2026-12-29T15:38:00+03:00");
  const renewalEnd = Date.parse("2026-12-29T23:59:59.999+03:00");
  const allSunCodes = [...sunCodes, "pfnd92428", "pfdc64274", "pfd46400", "pfdn53615"].sort();
  const { isUnapprovedSunlightDec29Draft } = await import("../src/lib/sunlightDec29Renewal.ts");
  const draftRows = (await getPerfluenceAuditCoupons()).filter(c =>
    c.store.id === 1100 && c.affiliate.link === "https://sunlight.prfl.me/sites/pb18wl?erid=2RanymoyAhJ");
  // Rolling widget can remove the draft; if present, only exact recorded rows
  // are quarantined. Never hide a later unrelated approved source.
  for (const draft of draftRows.filter(c => allSunCodes.includes(c.promocode.code))) {
    assert.ok(isUnapprovedSunlightDec29Draft(draft));
    assert.ok(!isUnapprovedSunlightDec29Draft({...draft,id:draft.id+1}));
    assert.ok(!isUnapprovedSunlightDec29Draft({...draft,affiliate:{...draft.affiliate,ordMarker:"different"}}));
  }
  assert.ok(!isUnapprovedSunlightDec29Draft(sunRows[0]));
  Date.now = () => renewal - 1;
  for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
    assert.ok(!all.some(c => c.store.id === 1100 && allSunCodes.includes(c.promocode.code.toLowerCase())));
  }
  for (const now of [renewal, renewalEnd]) {
    Date.now = () => now;
    for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
      const exact = all.filter(c => c.store.id === 1100 && allSunCodes.includes(c.promocode.code.toLowerCase()));
      assert.deepEqual(exact.map(c => c.promocode.code).sort(), allSunCodes);
      assert.equal(new Set(exact.map(c => c.id)).size, 8);
      assert.ok(exact.every(c => c.affiliate.link === "https://sunlight.prfl.me/sites/0r45r7?erid=2Ranyo7WVqE" &&
        c.affiliate.ordText.includes("2Ranyo7WVqE") && c.promocode.expires === "2026-12-29T23:59:59.999+03:00"));
      assert.ok(!all.some(c => c.store.id === 1100 && ["pfnm26688", "pfny28746"].includes(c.promocode.code.toLowerCase())));
    }
  }
  Date.now = () => renewalEnd + 1;
  for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
    assert.ok(!all.some(c => c.store.id === 1100 && (c.affiliate.link === "https://sunlight.prfl.me/sites/0r45r7?erid=2Ranyo7WVqE" || allSunCodes.includes(c.promocode.code.toLowerCase()))));
  }
  Date.now = () => Date.parse("2027-01-22T00:00:00+03:00");
  for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
    assertCurrent(all, latestFood.filter(c => c.promocode.code !== "DVV6"), oldLink);
    assert.ok(!all.some(c => c.store.id === 2417 && c.promocode.code.toUpperCase() === "DVV6"));
  }
  Date.now = () => Date.parse("2027-01-23T00:00:00+03:00");
  for (const all of [await getCoupons(), await getPerfluenceCoupons(), await freshApi()]) {
    // These audited placements expire; a separately issued future website
    // placement can legitimately reuse the code with its own tracking.
    assert.ok(!all.some(c => [...list, ...latestFood].some(x => x.store.id === c.store.id &&
      x.promocode.code.toUpperCase() === c.promocode.code.toUpperCase() && x.affiliate.link === c.affiliate.link)));
    assert.ok(!all.some(isConflictedFood));
  }
} finally {
  Date.now = savedNow;
  if (savedEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = savedEnv;
}
console.log("PASS Dec24 attribution: exact temporal Food Band rotation, 16 placements, independent ERID/terms, conflicting DVL351 hold, Moscow tracking expiry and real public catalog/snapshot/API response.");
