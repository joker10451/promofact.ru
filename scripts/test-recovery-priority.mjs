import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { byScore } from "../src/lib/perfluence.ts";
import { withoutForbiddenCoPromotions } from "../src/lib/publisherPlacementRules.ts";
import { withoutLegacyTwins } from "../src/lib/storeDisplayName.ts";
import { selectHomeEditorialOffers, isHomeWebsitePlacementAllowed } from "../src/lib/homePriorityOffers.ts";
import { getReviewedDec24SitePlacements, isDec24WebsiteOnlyPlacement } from "../src/lib/perfluenceDec24SitePlacements.ts";

const rank = JSON.parse(fs.readFileSync("src/data/earnings-rank.json", "utf8"));
assert.deepEqual(Object.keys(rank).sort(), ["codes", "projects", "windowDays"], "Public ranking contains order only");
assert.equal(rank.windowDays, 30);
assert.deepEqual(rank.projects.slice(0, 6), [3077, 305, 602, 4338, 4579, 1384]);
assert.equal(new Set(rank.projects).size, rank.projects.length);
assert(rank.projects.every(Number.isSafeInteger));
assert.deepEqual(rank.codes, [], "A partial feed cannot provide a complete current code-level rank");

const coupon = (projectId, slug, name = slug) => ({ id: projectId,
  store: { id: projectId, slug, name }, promocode: { code: "TEST", isHit: false } });
const active = [coupon(4264, "pyaterochka"), coupon(4338, "geltek"), coupon(4579, "fmart"), coupon(1384, "yandex-eda")].sort(byScore);
assert.deepEqual(active.map((c) => c.store.slug), ["geltek", "fmart", "yandex-eda", "pyaterochka"]);

const compiled = ts.transpileModule(fs.readFileSync("src/components/PopularStores.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
const paused = coupon(3077, "netprint");
const empty = { ...coupon(99999, "empty").store, coupons: [] };
const availableStores = [...active, paused].reverse().map((c) => ({ ...c.store, coupons: [c] }));
availableStores.push(empty);
async function render(coupons) {
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: (name) => {
    if (name === "@/lib/perfluence") return { getCoupons: async () => coupons, getStores: async () => availableStores };
    if (name === "@/lib/publisherPlacementRules") return { withoutForbiddenCoPromotions };
    if (name === "@/lib/storeDisplayName") return { withoutLegacyTwins };
    if (name === "@/lib/homePriorityOffers") return { isHomeWebsitePlacementAllowed };
    if (name === "@/lib/format") return { plural: () => "акции" };
    if (name === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
    return name === "next/link" ? "a" : "logo";
  } });
  const links = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(visit);
    if (node.type === "a" && node.props?.href?.startsWith("/store/")) links.push(node.props.href.slice(7));
    visit(node.props?.children);
  };
  const tree = await exports.default();
  visit(tree);
  return { links, tree };
}
const actual = await render(active);
assert.deepEqual(actual.links, active.map((c) => c.store.slug), "Homepage follows ranked active offers, not store-list or fixed brand order");
assert(!actual.links.includes("netprint"), "A paused store absent from active offers is never restored by its high rank");
assert(!actual.links.includes("empty"));
const restricted = await render([coupon(305, "samokat"), coupon(602, "tanukifamily"), ...active, coupon(2333, "farfor")]);
assert(!restricted.links.includes("samokat"), "Homepage grocery co-promotion rule stays active");
assert(!restricted.links.includes("tanukifamily"), "Homepage Tanuki/FARFOR restriction stays active");
assert.equal((await render([])).tree, null, "No fallback revives unavailable offers");
console.log("Recovery priority: order-only ranking, active source order, paused exclusion and publisher restrictions PASS");

// December promotion shelf: selection is from actual inventory, not a fabricated
// popularity or revenue figure. Test the same production selector and both
// before/after the independently reviewed Plati site-placement release.
const NOW = Date.parse("2026-12-24T18:00:00+03:00");
function offer(id, slug, code, params = {}) {
  const marker = params.marker || "2RanyTest1234";
  const link = params.link || `https://fixture.prfl.me/sites/${id}?erid=${marker}`;
  return { id, store: { id: params.storeId || id, slug, name: slug },
    promocode: { code, bonusName: params.title || "Скидка 10% на заказ", expires: params.expires || "2026-12-31",
      isBarcode: false, isFirstOrderOnly: true, isUniversal: false, customerTypeLabel: "Новый клиент", group: "perfluence" },
    affiliate: { link, landingLink: params.landingLink || link, ordMarker: marker, ordText: params.ordText || "Реклама. erid: " + marker } };
}
const event = offer(1, "kassir-ru", "SHP108");
const first = offer(2, "kassir-ru", "NPP1580");
const repeat = offer(3, "kassir-ru", "NSP529");
const poizon = offer(4, "poizon", "PERF79WJXX5E");
const start = offer(5, "start-ru", "PF38BXPF773R", { title: "30 дней доступа на START за 0 ₽ для новых пользователей" });
const flow = offer(6, "flowwow", "FLFLOW123");
const telegram = offer(7, "plati-po-miru", "PRFLS-27NEA", { storeId: 4362, link: "https://platipomiru.prfl.me/smart_zakupka/1bd4pe?erid=2RanyTest1234" });
const plausibleButUnreviewed = offer(8, "plati-po-miru", "PRFA5HT", { storeId: 4362 });
const wrongMarker = offer(9, "plati-po-miru", "PFPLPCGN", { storeId: 4362, link: "https://platipomiru.prfl.me/sites/g3crku?erid=2RanyWrong123" });
const wrongLanding = offer(10, "poizon", "OTHER123", { landingLink: "https://fixture.prfl.me/smart_zakupka/123?erid=2RanyTest1234" });
const expired = offer(11, "kassir-ru", "OLD123", { expires: "2026-12-23" });
const urgent = offer(12, "otello", "HOT123", { expires: "2026-12-24T23:59:59+03:00" });
const brokenDisclosure = offer(13, "start-ru", "OTHER456", { ordText: "Реклама. erid: 2RanyMismatch" });
const currentlyReviewedPlati = getReviewedDec24SitePlacements(NOW).filter(c => c.store.slug === "plati-po-miru");
const raw = [event, first, expired, wrongLanding, wrongMarker, brokenDisclosure, telegram, plausibleButUnreviewed, urgent, flow, repeat, start, poizon];
const saveNow = Date.now;
try {
  Date.now = () => NOW;
  for (const bad of [telegram, plausibleButUnreviewed, wrongMarker, wrongLanding, brokenDisclosure]) {
    assert.equal(isHomeWebsitePlacementAllowed(bad), false, "Do not advertise unverified homepage placement " + bad.promocode.code);
  }
  const before = selectHomeEditorialOffers(raw);
  assert.deepEqual(before.featuredCoupons.map(c => c.store.slug), ["kassir-ru", "poizon", "start-ru", "flowwow"]);
  assert.equal(before.featuredCoupons[0].id, repeat.id, "A broad current service-fee code wins, not an expired code or event-only fallback");
  assert.deepEqual(before.hotDeals.map(c => c.id), [urgent.id]);
  assert.equal(new Set([...before.featuredCoupons, ...before.hotDeals].map(c => c.store.slug)).size, before.featuredCoupons.length + before.hotDeals.length);
  assert.deepEqual(selectHomeEditorialOffers([]), { featuredCoupons: [], hotDeals: [] });
  assert.deepEqual(selectHomeEditorialOffers([expired, telegram, wrongMarker, plausibleButUnreviewed]).featuredCoupons, []);
  if (currentlyReviewedPlati.length) {
    assert(currentlyReviewedPlati.every(isDec24WebsiteOnlyPlacement));
    assert(currentlyReviewedPlati.every(isHomeWebsitePlacementAllowed));
    const after = selectHomeEditorialOffers([...raw, ...currentlyReviewedPlati]);
    assert.deepEqual(after.featuredCoupons.map(c => c.store.slug), ["kassir-ru", "plati-po-miru", "poizon", "start-ru"]);
    assert(currentlyReviewedPlati.some(c => c.id === after.featuredCoupons[1].id));
    assert.equal(new Set([...after.featuredCoupons,...after.hotDeals].map(c=>c.store.slug)).size, after.featuredCoupons.length + after.hotDeals.length);
    for (const reviewed of currentlyReviewedPlati) {
      assert.equal(isHomeWebsitePlacementAllowed({...reviewed, affiliate: {...reviewed.affiliate, link: telegram.affiliate.link}}), false);
    }
    console.log("PASS: exact independently reviewed Plati site rows enter the priority shelf");
  } else console.log("PASS: Plati shelf remains absent before reviewed site placement exists");
} finally { Date.now = saveNow; }
console.log("PASS: home priority availability, distinct merchants, audience/ERID preservation, no cross-channel claims and earlier urgent fallback");
