import assert from "node:assert/strict";
import { isDec19ShortSiteCoupon, isDec19ShortSiteStore, readDec19FlashOffer } from "../src/lib/perfluenceDec19SitePlacements.ts";
import { readFileSync } from "node:fs";

const data = [
  { slug: "m-kosmetik", project: 2548, post: 17612237, short: "19DFHNWOV2", old: "MKDFPXX17", url: "https://mgntksm1.prfl.me/sites/hiobfs", marker: "2Ranym65ftp", inn: "2310031475", starts: "2026-12-19T00:00:00+03:00", ends: "2026-12-20T00:00:00+03:00", minimum: { value: 2500, currency: "RUB" }, copy: [/42%/, /2 500 ₽/, /2 000 ₽/, /Суммируется с акциями/, /доставк/i] },
  { slug: "yandeks-puteshestviya", project: 1135, post: 17612240, short: "PF-PIKNIKI5-TDQ5NT", old: "PF-CHUDO27-ASVQH", url: "https://travelyandex.prfl.me/sites/sjwnkx", marker: "2RanymAXdjr", inn: "7704340327", starts: "2026-12-19T08:30:00+03:00", ends: "2026-12-21T00:00:00+03:00", minimum: null, copy: [/15%/, /100 000 ₽/, /08:30/, /20 декабря/, /26 апреля по 23 мая 2027/, /100% предоплат/, /Одно применение на аккаунт/, /Не суммируется с баллами/i] },
];
for (const p of data) {
  const identifier = { id: p.project, slug: p.slug };
  const old = { store: identifier, promocode: { code: p.old, expires: "2027-01-10" } };
  const wrongChannel = { store: identifier, promocode: { code: ` ${p.short.toLowerCase()} `, expires: null }, affiliate: { link: "https://case.prfl.me/smart_zakupka/not-approved", ordMarker: "BADFAKE123" } };
  const wrongDate = { ...wrongChannel, promocode: { code: p.short, expires: "2027-12-31" } };
  const starts = Date.parse(p.starts);
  const ends = Date.parse(p.ends);
  assert.equal(isDec19ShortSiteStore(p.slug), true);
  assert.equal(isDec19ShortSiteCoupon(old), false);
  assert.equal(isDec19ShortSiteCoupon(wrongChannel), true);
  assert.equal(isDec19ShortSiteCoupon(wrongDate), true);
  assert.equal(isDec19ShortSiteCoupon({ ...wrongChannel, store: { ...identifier, id: p.project + 1 } }), false);
  assert.deepEqual(readDec19FlashOffer(p.slug, starts - 1), { offer: null, retryAt: starts });
  for (const when of [ends, ends + 1, NaN]) assert.deepEqual(readDec19FlashOffer(p.slug, when), { offer: null, retryAt: null });
  for (const when of [starts, starts + 1, ends - 1]) {
    const { offer, retryAt } = readDec19FlashOffer(p.slug, when);
    assert.ok(offer);
    assert.equal(offer.code, p.short);
    assert.equal(offer.href, `${p.url}?erid=${p.marker}`);
    assert.match(offer.disclosure, new RegExp(`^Реклама\\..*ИНН ${p.inn}\\. erid: ${p.marker}$`));
    for (const regex of p.copy) assert.match(`${offer.title} ${offer.terms}`, regex);
    assert.equal(offer.expiresAt, ends);
    assert.equal(retryAt, Math.min(when + 30_000, ends));
  }
}
assert.equal(isDec19ShortSiteStore("constructor"), false);
assert.deepEqual(readDec19FlashOffer("kassir-ru", Date.now()), { offer: null, retryAt: null });
const pipeline = readFileSync(new URL("../src/lib/perfluence.ts", import.meta.url), "utf8");
const diagnostic = pipeline.slice(pipeline.indexOf("export async function getPerfluenceAuditCoupons"), pipeline.indexOf("const APPROVED_SITE_PLACEMENT_OVERRIDES"));
assert.doesNotMatch(diagnostic, /isDec19ShortSiteCoupon/);
const snapshot = pipeline.slice(pipeline.indexOf("export async function getPerfluenceCoupons"), pipeline.indexOf("function parseBundledExternalCoupons"));
assert.match(snapshot, /filter\(\(coupon\) => !isDec19ShortSiteCoupon\(coupon\)\)/);
const combined = pipeline.slice(pipeline.indexOf("for (const source of sources)"), pipeline.indexOf("const { coupons, stats } = dedupeCoupons(sources)"));
assert.match(combined, /!isDec19ShortSiteCoupon\(coupon\)/);
console.log("Dec19 website placements: exact Moscow millisecond gates, exclusions from public feeds, exact ERIDs and terms, and old-code preservation PASS");

import { getReviewedDec22SitePlacements, sameDec22SiteCoupon } from "../src/lib/perfluenceDec22SitePlacements.ts";
const noon = Date.parse("2026-12-22T13:00:00+03:00");
const next = Date.parse("2026-12-23T00:00:00+03:00");
const reviewed = getReviewedDec22SitePlacements(noon);
const expected = new Map([
  ["PF-TEPLOI5-AKLTE", "2RanymejR8p"], ["PF-ALL2O27-CP3PS", "2RanymejR8p"],
  ["PF-CHUDO27-ASVQH", "2RanymejR8p"], ["SHARJAH26", "2RanymejR8p"],
  ["PF-PREMIUMPRO2O27-DIUH3", "2RanynDFjCG"], ["PERF79WJXX5E", "2RanykwDmFA"],
  ["ENCER8XKX", "2RanykwDmFA"], ["ENCEKY55M", "2RanykwDmFA"],
  ["SHP108", "2RanynVj3DN"], ["LPP101", "2RanynSi3KJ"],
  ["PERPREGA309361", "2Ranym67gwE"], ["SHD56E28", "2Ranym4dhet"], ["", "2RanyoF1UK6"],
]);
// The Dec 31 sync marks this exact historical Yandex Travel placement overdue.
// A historical clock must never bypass the currently authoritative overdue list.
const overdueNow = JSON.parse(readFileSync(new URL("../src/data/dynamic-overdue-erids.json", import.meta.url), "utf8")).erids;
if (overdueNow.includes("2RanynDFjCG")) {
  assert.ok(!reviewed.some(c => c.promocode.code === "PF-PREMIUMPRO2O27-DIUH3" && c.affiliate.ordMarker === "2RanynDFjCG"));
  expected.delete("PF-PREMIUMPRO2O27-DIUH3");
}
assert.equal(reviewed.length, expected.size);
for (const c of reviewed) {
  assert.equal(c.affiliate.ordMarker, expected.get(c.promocode.code));
  assert.equal(c.affiliate.link, c.affiliate.landingLink);
  assert.match(c.affiliate.link, /\/sites\//);
  assert.equal(new URL(c.affiliate.link).searchParams.get("erid"), c.affiliate.ordMarker);
  assert.ok(c.affiliate.ordText.includes("erid: " + c.affiliate.ordMarker));
  assert.ok(c.store.slug);
  assert.equal(sameDec22SiteCoupon(c, {...c, affiliate: {...c.affiliate, link: "https://x.prfl.me/smart_zakupka/old"}}), true);
  assert.equal(sameDec22SiteCoupon(c, {...c, store: {...c.store, slug: "unrelated"}}), false);
}
const flash = reviewed.find(c => c.promocode.code === "PF-TEPLOI5-AKLTE");
assert.match(flash.promocode.terms, /100% предоплата/);
assert.equal(getReviewedDec22SitePlacements(next).some(c => c.promocode.code === flash.promocode.code), false);
assert.equal(getReviewedDec22SitePlacements(next).some(c => c.promocode.code === "PF-CHUDO27-ASVQH"), true);
assert.equal(getReviewedDec22SitePlacements(Date.parse("2027-01-01T00:00:00+03:00")).some(c => c.promocode.code === "SHD56E28"), false);
assert.equal(reviewed.find(c => c.promocode.code === "PERF79WJXX5E").promocode.isFirstOrderOnly, true);
assert.equal(reviewed.find(c => c.promocode.code === "ENCER8XKX").promocode.customerTypeLabel, "На повторный заказ");
assert.equal(reviewed.find(c => c.promocode.code === "PERPREGA309361").store.slug, "sberzdorovie");
assert.match(reviewed.find(c => c.promocode.code === "PERPREGA309361").affiliate.ordText, /ПРОТИВОПОКАЗАНИЯ/);
assert.equal(reviewed.find(c => !c.promocode.code).store.slug, "netology");
console.log("Dec22 site placements: reviewed code/link/ERID pairs, audience and expiry PASS");

import { isExhaustedCode, isPastReviewedSberPregnancyTracking } from "../src/lib/overduePlacements.ts";
const pregnancyAt = now => getReviewedDec22SitePlacements(now).filter(c => c.promocode.code === "PERPREGA309361");
const renewedAt = Date.parse("2026-12-26T17:33:00+03:00");
const pregnancyEnd = Date.parse("2027-01-20T23:59:59.999+03:00");
const beforeReview = pregnancyAt(renewedAt - 1);
const renewed = pregnancyAt(renewedAt);
assert.equal(beforeReview.length, 1);
assert.equal(renewed.length, 1);
assert.equal(beforeReview[0].promocode.expires, "2026-12-31T23:59:59+03:00");
assert.deepEqual(renewed[0], { ...beforeReview[0], promocode: {
  ...beforeReview[0].promocode, expires: "2027-01-20T23:59:59.999+03:00"
}}, "only this verified existing placement's display deadline changes");
assert.deepEqual(pregnancyAt(pregnancyEnd), renewed);
assert.deepEqual(pregnancyAt(pregnancyEnd + 1), []);
assert.ok(!isExhaustedCode(renewed[0], pregnancyEnd));
assert.ok(isExhaustedCode(renewed[0], pregnancyEnd + 1), "raw feed cannot revive expired renewed post");
assert.ok(!isPastReviewedSberPregnancyTracking(renewed[0], pregnancyEnd));
assert.ok(isPastReviewedSberPregnancyTracking(renewed[0], pregnancyEnd + 1));
assert.ok(isExhaustedCode({ ...renewed[0], affiliate: { ...renewed[0].affiliate,
  link: "https://sberanalizy.prfl.me/smart_zakupka/n15pye?erid=2Ranym67gwE" } }, renewedAt));
assert.ok(!isPastReviewedSberPregnancyTracking({ ...renewed[0], promocode: { ...renewed[0].promocode, code: "SHD56E28" } }, pregnancyEnd + 1));
assert.ok(!getReviewedDec22SitePlacements(Date.parse("2027-01-01T00:00:00+03:00")).some(c => c.promocode.code === "SHD56E28"));
console.log("Dec26 pregnancy renewal: exact source, historical deadline, Moscow millisecond tracking cutoff and no Telegram revival PASS");

import { dedupeCoupons } from "../src/lib/dedupe.ts";
const poizonReviewed = reviewed.filter(c => c.store.slug === "poizon");
const poizonResult = dedupeCoupons([{ source: "custom", coupons: poizonReviewed }]).coupons;
assert.deepEqual(poizonResult.map(c => c.promocode.code).sort(), ["ENCEKY55M", "ENCER8XKX", "PERF79WJXX5E"]);

import { refineOffer } from "../src/lib/offerRefiner.ts";
assert.equal(getReviewedDec22SitePlacements(Date.parse("2026-12-21T08:29:59+03:00")).some(c => c.promocode.code === flash.promocode.code), false);
for (const c of reviewed.filter(c => /максимум/.test(c.promocode.bonusName))) {
  const view = refineOffer(c.promocode.bonusName, c.promocode.terms, c.promocode.code, c.store.name, c.promocode.isFirstOrderOnly);
  assert.match(view.condition, /максимум\s+\d[\d\s]*₽/u, `Visible cap required for ${c.promocode.code}`);
  assert.match(view.fullTerms, /максимальная скидка/i);
}

// Each ice show has its own site placement. A shared percentage does not make
// the two Moscow tickets (or the existing fee/SPb offers) interchangeable.
const ice = reviewed.filter(c => c.store.slug === "kassir-ru");
assert.deepEqual(dedupeCoupons([{ source: "custom", coupons: ice }]).coupons.map(c => c.promocode.code).sort(), ["LPP101", "SHP108"]);
for (const [code, post, title, page, end] of [
  ["SHP108", 17624817, "Щелкунчик", "https://kassir.prfl.me/sites/oyud5y", "2027-01-04T18:00:00+03:00"],
  ["LPP101", 17624430, "Лебединое озеро", "https://kassiroz.prfl.me/sites/ar2pjb", "2027-01-08T18:00:00+03:00"],
]) {
  const c = ice.find(x => x.promocode.code === code);
  assert.equal(c.id, post);
  assert.equal(c.store.id, 2533);
  assert.equal(c.affiliate.link, page + "?erid=" + expected.get(code));
  assert.match(c.affiliate.ordText, /ИНН 7841075409/);
  assert.equal(c.promocode.minimumOrder, null);
  const view = refineOffer(c.promocode.bonusName, c.promocode.terms, code, c.store.name, c.promocode.isFirstOrderOnly);
  assert.ok(view.condition.includes(title), view.condition);
  assert.match(view.fullTerms, /20% на билеты.*в Москве.*на каждый заказ.*17:59 МСК/);
  assert.ok(getReviewedDec22SitePlacements(Date.parse(end) - 1).some(x => x.promocode.code === code));
  assert.ok(!getReviewedDec22SitePlacements(Date.parse(end)).some(x => x.promocode.code === code));
  for (const other of ["NSP529", "NPP1580", "NGP101"]) {
    assert.equal(sameDec22SiteCoupon(c, {...c, promocode: {...c.promocode, code: other}}), false);
  }
}


// The current widget has exactly these two codes under a Telegram post; their
// independently verified website publication #17625713 is still published.
import { supersededByReviewedPoizonSelection, isPoizonSelection } from "../src/lib/poizonSelectionOffer.ts";
import { getCouponAudience } from "../src/lib/storeCouponAudience.ts";
import { getCoupons } from "../src/lib/perfluence.ts";
const websiteStart = Date.parse("2026-12-22T21:55:05+03:00");
const websiteEnd = Date.parse("2027-01-31T23:59:00+03:00");
const codes = ["STDECGEOW37", "STDEC2LGQ6D"];
const allReviewedPoizon = getReviewedDec22SitePlacements(websiteStart).filter(c => c.store.slug === "poizon");
assert.deepEqual(allReviewedPoizon.map(c => c.promocode.code).sort(), [...codes, "PERF79WJXX5E", "ENCER8XKX", "ENCEKY55M"].sort());
assert.deepEqual(dedupeCoupons([{source: "custom", coupons: allReviewedPoizon}]).coupons.map(c => c.promocode.code).sort(), allReviewedPoizon.map(c => c.promocode.code).sort());
for (const [code, id, first, pct] of [[codes[0],1762571317853,true,17],[codes[1],1762571317854,false,12]]) {
  const c = allReviewedPoizon.find(c => c.promocode.code === code);
  assert.equal(c.id, id);
  assert.equal(c.store.id, 4176);
  assert.ok(isPoizonSelection(c));
  assert.equal(c.affiliate.link, "https://poizon.prfl.me/sites/d5p6i7?erid=2Ranymxi1vk");
  assert.equal(c.affiliate.landingLink, c.affiliate.link);
  assert.equal(c.affiliate.ordMarker, "2Ranymxi1vk");
  assert.match(c.affiliate.ordText, /ИНН 9909735626.*erid: 2Ranymxi1vk$/);
  assert.equal(c.promocode.minimumOrder, null);
  assert.equal(getCouponAudience(c.promocode), first ? "first-order" : "repeat-order");
  const view = refineOffer(c.promocode.bonusName, c.promocode.terms, code, "Poizon", first);
  assert.equal(view.discount, `−${pct}%`);
  assert.match(view.condition, /из подборки.*2\s*000\s*₽/u);
  for (const term of [/на сайте и в приложении/i, /самому дорогому товару в корзине/, /без минимальной суммы/i, /суммируется со скидками/i, /31 января 2027, 23:59 МСК/]) assert.match(view.fullTerms, term);
  assert.ok(!getReviewedDec22SitePlacements(websiteStart - 1).some(x => x.id === id));
  assert.ok(getReviewedDec22SitePlacements(websiteEnd).some(x => x.id === id));
  assert.ok(!getReviewedDec22SitePlacements(websiteEnd + 1).some(x => x.id === id));
  const staleTelegram = {...c, affiliate: {...c.affiliate, link: "https://poizon.prfl.me/smart_zakupka/72ol7k?erid=2RanykgdKmN"}};
  assert.ok(!supersededByReviewedPoizonSelection(staleTelegram, websiteStart - 1));
  assert.ok(supersededByReviewedPoizonSelection(staleTelegram, websiteStart));
  assert.ok(supersededByReviewedPoizonSelection(staleTelegram, websiteEnd + 1));
  assert.ok(supersededByReviewedPoizonSelection(c, websiteEnd + 1));
  assert.ok(!supersededByReviewedPoizonSelection({...staleTelegram, store: {...c.store, id: 8}}, websiteEnd + 1));
  assert.ok(!supersededByReviewedPoizonSelection({...staleTelegram, promocode: {...c.promocode, code: "PERF79WJXX5E"}}, websiteEnd + 1));
  assert.ok(!supersededByReviewedPoizonSelection({...c, affiliate: {...c.affiliate, link: "https://poizon.prfl.me/sites/new-reviewed-site"}}, websiteEnd + 1));
}
const oldNow = Date.now;
try {
  Date.now = () => Date.parse("2026-12-24T20:00:00+03:00");
  const actual = (await getCoupons()).filter(c => c.store.slug === "poizon");
  for (const code of codes) {
    const found = actual.filter(c => c.promocode.code === code);
    assert.equal(found.length, 1, code);
    assert.ok(isPoizonSelection(found[0]));
  }
  assert.deepEqual(actual.filter(c => ["PERF79WJXX5E", "ENCER8XKX", "ENCEKY55M"].includes(c.promocode.code)).map(c => c.promocode.code).sort(), ["ENCEKY55M", "ENCER8XKX", "PERF79WJXX5E"]);
  Date.now = () => websiteEnd + 1;
  assert.ok(!(await getCoupons()).some(c => c.store.slug === "poizon" && codes.includes(c.promocode.code)));
} finally { Date.now = oldNow; }
console.log("Poizon #17625713 reviewed website: 5 independent codes, correct link and terms, actual catalog, no Telegram resurrection after expiry PASS");

const pregnancyClock = Date.now;
try {
  Date.now = () => pregnancyEnd;
  const live = (await getCoupons()).filter(c => c.store.slug === "sberzdorovie" && c.promocode.code === "PERPREGA309361");
  assert.equal(live.length, 1, "one exact published website coupon at tracking cutoff");
  assert.equal(live[0].affiliate.link, renewed[0].affiliate.link);
  assert.equal(live[0].affiliate.ordMarker, renewed[0].affiliate.ordMarker);
  assert.equal(live[0].promocode.expires, renewed[0].promocode.expires);
  Date.now = () => pregnancyEnd + 1;
  assert.ok(!(await getCoupons()).some(c => c.store.slug === "sberzdorovie" && c.promocode.code === "PERPREGA309361"), "catalog may not resurrect this code from its nominal widget date");
} finally { Date.now = pregnancyClock; }
console.log("Dec26 pregnancy renewal: actual catalog at tracking boundary PASS");
