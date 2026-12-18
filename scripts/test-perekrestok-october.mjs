import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readLiveWidgetSnapshot, saveLiveWidgetSnapshot } from "../src/lib/perfluenceLiveSnapshot.ts";
import {
  PEREKRESTOK_OCT16_OFFERS, PEREKRESTOK_OCT16_LINK, PEREKRESTOK_OCT16_ERID,
} from "../src/lib/perfluenceRotatedOffers.ts";
import { isCouponActive } from "../src/lib/couponExpiry.ts";
import { dedupeCoupons } from "../src/lib/dedupe.ts";
import { getAllStores, getCoupons, getPerfluenceAuditCoupons, getPerfluenceCoupons,
  isApprovedPublicCouponPlacement, isPublishableWidgetOffer } from "../src/lib/perfluence.ts";
import { getArticle } from "../src/lib/articles.ts";
import { isPausedPublisherProject, isPausedPublisherStore,
  isPausedWebsitePerfluenceOffer } from "../src/lib/publisherPauses.ts";

const approved = {
  "171LREDEY": { amount:"30%", expires:"2026-10-31T23:59:59+03:00" },
  "172E2Y5TJ": { amount:"300 ₽", expires:"2026-10-31T23:59:59+03:00" },
  "174NYBBJV": { amount:"1 ₽", expires:"2026-10-31T23:59:59+03:00" },
  "178PQJL7A": { amount:"750 ₽", expires:"2026-10-31T23:59:59+03:00" },
};
assert.equal(PEREKRESTOK_OCT16_ERID, "2RanykFbMxo");
assert.equal(PEREKRESTOK_OCT16_LINK, "https://perekrestok.prfl.me/sites/me2ds4?erid=2RanykFbMxo");
assert.equal(PEREKRESTOK_OCT16_OFFERS.length, 4);
assert.deepEqual(new Set(PEREKRESTOK_OCT16_OFFERS.map(c=>c.promocode.code)),new Set(Object.keys(approved)));
for (const item of PEREKRESTOK_OCT16_OFFERS) {
  const c=item.promocode, details=approved[c.code];
  assert(details);
  assert.equal(item.store.slug,"perekrestok-dostavka");
  assert.equal(c.expires,details.expires);
  assert(c.bonusName.includes(details.amount));
  assert(c.terms?.includes("Промокод "+c.code));
  assert.equal(item.affiliate.link,PEREKRESTOK_OCT16_LINK);
  assert.equal(item.affiliate.landingLink,PEREKRESTOK_OCT16_LINK);
  assert.equal(item.affiliate.ordMarker,PEREKRESTOK_OCT16_ERID);
  assert(item.affiliate.ordText.includes("ИКС 5 ДИДЖИТАЛ"));
  assert(item.affiliate.ordText.includes("9722010808"));
  assert(item.affiliate.ordText.includes("erid: "+PEREKRESTOK_OCT16_ERID));
  assert.equal(c.isBarcode,false);
  assert.equal(isCouponActive(c.expires,Date.parse(c.expires)-1),true);
  assert.equal(isCouponActive(c.expires,Date.parse(c.expires)+1),false);
}

// Even a duplicate from the old widget must not override the project-specific
// approved link, expiry or ERID.
const stale=PEREKRESTOK_OCT16_OFFERS[0];
const old={...stale,id:199876, promocode:{...stale.promocode,id:199876,expires:"2026-10-31T23:59:59+03:00"},
  affiliate:{...stale.affiliate,link:"https://perekrestok.prfl.me/sites/rlj0bi?source=js-widget&source_id=8842",
  landingLink:"https://perekrestok.prfl.me/sites/rlj0bi?source=js-widget&source_id=8842",
  ordMarker:"2Ranyo8ekC3",ordText:"Реклама. erid: 2Ranyo8ekC3"}};
const merged=dedupeCoupons([{source:"perfluence",coupons:[old]},
  {source:"custom",coupons:PEREKRESTOK_OCT16_OFFERS}]).coupons;
assert.equal(merged.length,4);
assert.equal(merged.find(c=>c.promocode.code==="171LREDEY")?.promocode.expires,approved["171LREDEY"].expires);
assert.equal(merged.find(c=>c.promocode.code==="171LREDEY")?.affiliate.link,PEREKRESTOK_OCT16_LINK);

const nonSitePerekrestok = {
  ...stale,
  affiliate: {
    ...stale.affiliate,
    link: `https://perekrestok.prfl.me/smart_zakupka/me2ds4?erid=${PEREKRESTOK_OCT16_ERID}`,
  },
};
assert.equal(isApprovedPublicCouponPlacement(stale), true, "Approved Perekrestok /sites/ placement must pass");
assert.equal(isApprovedPublicCouponPlacement(old), false, "Stale js-widget Perekrestok offer without matching erid must be blocked");
assert.equal(isApprovedPublicCouponPlacement(nonSitePerekrestok), false, "Non-site Perekrestok link must be blocked");
console.log("PEREKRESTOK 19 OCT: approved site URL/ERID, 3 codes, expiry, conservative claims, dedupe and old-link suppression PASS");

// The Dec 17 website campaign stop overrides dates, not the catalogue URL
// or other channels. Keep the approved historical URL test above independent.
assert.equal(isPausedWebsitePerfluenceOffer(stale), true);
assert.equal(isPublishableWidgetOffer(stale), false);
assert.equal(isPausedPublisherStore("perekrestok-dostavka"), false, "Keep the neutral store page");
assert.equal(isPausedPublisherProject(4328), false, "Do not change the Telegram/autopilot project gate");
const otherProject = { ...stale, store: { ...stale.store, id: 4329, slug: "fresh-test-store" } };
assert.equal(isPausedWebsitePerfluenceOffer(otherProject), false);
assert.equal(isPublishableWidgetOffer(otherProject), true);
assert.equal(isPausedWebsitePerfluenceOffer({
  ...stale, affiliate: { ...stale.affiliate, link: "https://example.test/other-network" },
}), false, "Do not halt a different network");
const pausedCodes = /220y3kk2d|2163JK6UN|222x4rz30|224J5JWMP/i;
for (const slug of ["promokody-perekrestok-dostavka", "promokody-dostavka-edy-osen-2026"]) {
  const article = getArticle(slug);
  assert(article);
  assert.doesNotMatch(JSON.stringify(article), pausedCodes,
    "No paused codes in metadata, article body, CTA, or visible/schema FAQ");
  assert(article.related.some(link => link.href === "/store/perekrestok-dostavka"));
}
const guide = getArticle("promokody-perekrestok-dostavka");
assert.equal(guide.ctaButton.href, "/store/perekrestok-dostavka");
assert.match(guide.description, /на паузе/);

// A dated campaign can disappear from the bundled feed. Exercise both
// diagnostic and public readers against the same controlled production snapshot.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "promofact-perekrestok-test-"));
const keys = ["NODE_ENV", "VERCEL", "E2E_FIXTURES", "PERFLUENCE_LIVE_SNAPSHOT_PATH"];
const oldEnv = Object.fromEntries(keys.map(key => [key, process.env[key]]));
const realNow = Date.now;
const realFetch = globalThis.fetch;
const fixtureRow = (id, name, code, link, marker) => ({
  project: { id, name, category: "Другое" },
  groups: [{
    promocodes: [{ id: id * 100 + 1, code, name: "Fixture discount",
      date: "2026-12-31T23:59:59+03:00", ord_marker: marker,
      ord_custom_text: "Реклама. erid: " + marker }],
    landing: [{ link }],
  }],
});
try {
  process.env.NODE_ENV = "production";
  delete process.env.VERCEL;
  delete process.env.E2E_FIXTURES;
  process.env.PERFLUENCE_LIVE_SNAPSHOT_PATH = path.join(dir, "snapshot.json");
  globalThis.fetch = async () => { throw new Error("The regression must not use the network"); };
  const marker = "2RanyFixture123";
  const pausedFixtureCode = "TESTPAUSED4328";
  const flash = "40V97ATT";
  const ordinary = ["VSTCLCZ", "VSYGG5G", "VSDJR76"];
  const vkusMarker = "2Ranyo4Q812";
  const vkusLink = "https://vksvl.prfl.me/sites/v1ru4d?erid=" + vkusMarker;
  const vkus = fixtureRow(1341, "ВкусВилл Доставка", flash, vkusLink, vkusMarker);
  vkus.groups[0].promocodes.push(...ordinary.map((code, index) => ({
    ...vkus.groups[0].promocodes[0], code, id: 134100 + index + 2,
    name: ["Скидка 600 ₽ от 3000 ₽", "Скидка 250 ₽ от 1250 ₽", "Скидка 200 ₽ от 1000 ₽"][index],
  })));
  const fixture = [
    vkus,
    fixtureRow(501233, "Same code different project", flash, "https://fixture.prfl.me/sites/other?erid=" + marker, marker),
    fixtureRow(4328, "Перекрёсток Доставка", pausedFixtureCode, PEREKRESTOK_OCT16_LINK, PEREKRESTOK_OCT16_ERID),
    ...Array.from({ length: 12 }, (_, i) => fixtureRow(501234 + i, "Fixture " + i,
      "TESTCONTROLCODE" + i, "https://fixture.prfl.me/sites/local-test?erid=" + marker, marker)),
  ];
  saveLiveWidgetSnapshot(JSON.stringify({ data: fixture }), fixture.length);
  Date.now = () => Date.parse("2026-12-17T15:00:00+03:00");
  assert((await getPerfluenceAuditCoupons()).some(c => c.store.id === 4328 && c.promocode.code === pausedFixtureCode), "Raw input remains diagnostic");
  const rawBefore = readLiveWidgetSnapshot().payload;
  assert(JSON.parse(rawBefore).data.some(row => row.project.id === 1341 &&
    row.groups.some(group => group.promocodes.some(c => c.code === flash))),
    "Flash is present in the original widget snapshot");
  const combined = await getCoupons();
  for (const offers of [await getPerfluenceCoupons(), combined]) {
    assert(!offers.some(c => c.store.id === 1341 && c.promocode.code === flash),
      "Hide only the exact VkusVill flash from both public readers");
    assert(offers.some(c => c.store.id === 501233 && c.promocode.code === flash),
      "The same code from another project remains public");
    assert(!offers.some(c => c.store.id === 4328), "Hide paused project from public feed and catalogue");
    assert(offers.length > 10, "Other projects remain in the catalogue");
    assert(offers.some(c => c.promocode.code === "TESTCONTROLCODE0"), "The fixture drives both public readers");
  }
  const store = (await getAllStores()).find(s => s.slug === "perekrestok-dostavka");
  assert(store, "Keep the store on its ordinary URL");
  assert.deepEqual(store.coupons, []);
    for (const code of ordinary) {
      const offer = combined.find(c => c.store.id === 1341 && c.promocode.code === code);
      assert(offer && offer.affiliate.link === vkusLink && offer.affiliate.ordMarker === vkusMarker,
        "Preserve ordinary code and marking: " + code);
    }
  const vkusStore = (await getAllStores()).find(s => s.id === 1341);
  assert(vkusStore && !vkusStore.coupons.some(c => c.promocode.code === flash), "Hide flash from store reader");
  assert(ordinary.every(code => vkusStore.coupons.some(c => c.promocode.code === code)),
    "Store retains all three ordinary codes");
  assert.equal(readLiveWidgetSnapshot().payload, rawBefore, "Public quarantine never rewrites raw snapshot");
} finally {
  Date.now = realNow;
  globalThis.fetch = realFetch;
  for (const key of keys) {
    if (oldEnv[key] === undefined) delete process.env[key];
    else process.env[key] = oldEnv[key];
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("PEREKRESTOK 17 DEC: website-only pause, public feed, neutral URL and both guides PASS");
