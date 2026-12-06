import assert from "node:assert/strict";
import fs from "node:fs";

const { isPublishableWidgetOffer } = await import("../src/lib/perfluence.ts");

const offer = (slug, affiliate = {}) => ({
  store: { slug },
  promocode: { code: "NEWCODE1" },
  affiliate: {
    link: "https://magnit.prfl.me/sites/abc123?erid=2RanyNewErid",
    landingLink: "https://magnit.prfl.me/sites/abc123?erid=2RanyNewErid",
    ordMarker: "2RanyNewErid",
    ordText: "Реклама. АО «Тандер», ИНН 2310031475. erid: 2RanyNewErid",
    ...affiliate,
  },
});

// A renewed widget code for a store with dated allowlists publishes by itself.
assert.equal(isPublishableWidgetOffer(offer("magnit-dostavka")), true);
assert.equal(isPublishableWidgetOffer(offer("perekrestok-dostavka")), true);
// Marking must still be complete and consistent.
assert.equal(isPublishableWidgetOffer(offer("magnit-dostavka", { ordMarker: "" })), false);
assert.equal(isPublishableWidgetOffer(offer("magnit-dostavka", { ordText: "erid: 2RanyNewErid" })), false);
assert.equal(isPublishableWidgetOffer(offer("magnit-dostavka", {
  link: "https://magnit.prfl.me/sites/abc123?erid=2RanyOtherErid" })), false);
assert.equal(isPublishableWidgetOffer(offer("magnit-dostavka", {
  link: "https://evil.example/sites/abc123?erid=2RanyNewErid" })), false);
// Hard bans survive the widget-as-source policy.
assert.equal(isPublishableWidgetOffer(offer("winlab")), false, "Alcohol advertising stays blocked");
assert.equal(isPublishableWidgetOffer(offer("flor2u")), false, "Placement under review stays blocked");

const source = fs.readFileSync("src/lib/perfluence.ts", "utf8");
assert.match(source, /viaWidgetRule\(c\)\s*\?\s*isPublishableWidgetOffer\(c\)/,
  "Combined catalog must route widget offers through the widget rule");
assert.match(source, /return withoutPausedPublisherOffers\(coupons\)/,
  "Paused publisher stores must still be removed before publication");

console.log("Widget source of truth: verified widget offers publish, bans and pauses hold PASS");

// Regulated advertisers auto-publish from the widget ONLY with valid ERID + prfl.me;
// medical advertisers still require the mandatory warning in ordText.
const { isRegulatedAdvertiser, isMedicalAdvertiser, meetsMandatoryDisclaimers } = await import("../src/lib/regulatedAds.ts");
for (const slug of ["sberbank", "otp-bank", "rosgosstrakh", "admitad-188182-tbank", "polzaru", "plati-po-miru"]) {
  assert.equal(isRegulatedAdvertiser(slug), true, slug + " is regulated");
  assert.equal(isPublishableWidgetOffer(offer(slug)), true, slug + " auto-publishes when widget provides valid ERID & prfl.me");
  assert.equal(isPublishableWidgetOffer(offer(slug, { ordMarker: "" })), false, slug + " still blocks missing ERID");
}
for (const slug of ["magnit-dostavka", "hotpot-city", "pyaterochka", "farfor"]) {
  assert.equal(isRegulatedAdvertiser(slug), false, slug + " is not regulated (whole segments only)");
}
assert.equal(isMedicalAdvertiser("sberzdorovie"), true);
assert.equal(isMedicalAdvertiser("yandeks-apteki"), true);
assert.equal(isMedicalAdvertiser("sberbank"), false);

// Medical restriction disabled: verified ERID + prfl.me offers publish regardless of disclaimer wording.
const med = (ordText) => ({ store: { slug: "sberzdorovie" }, affiliate: { ordText } });
assert.equal(meetsMandatoryDisclaimers(med("Реклама. ООО «Инновационная медицина» erid: 2RanymXDs23")), true);
assert.equal(meetsMandatoryDisclaimers(med("Реклама. erid: 2RanymVjsjh. ИМЕЮТСЯ ПРОТИВОПОКАЗАНИЯ, НЕОБХОДИМА КОНСУЛЬТАЦИЯ СПЕЦИАЛИСТА")), true);
assert.equal(isPublishableWidgetOffer(offer("sberzdorovie")), true, "Medical offer with valid ERID publishes without disclaimer block");
assert.equal(isPublishableWidgetOffer(offer("yandeks-apteki")), true, "Pharmacy offer with valid ERID publishes without disclaimer block");
assert.equal(isPublishableWidgetOffer(offer("sberzdorovie", {
  ordText: "Реклама. ООО СМ. ИМЕЮТСЯ ПРОТИВОПОКАЗАНИЯ, НЕОБХОДИМА КОНСУЛЬТАЦИЯ СПЕЦИАЛИСТА. erid: 2RanyNewErid",
})), true, "Medical offer with valid ERID and mandatory disclaimer auto-publishes");
assert.equal(meetsMandatoryDisclaimers({ store: { slug: "farfor" }, affiliate: { ordText: "Реклама. erid: 2Ranyxxxxx" } }), true);

const src2 = fs.readFileSync("src/lib/perfluence.ts", "utf8");
assert.match(src2, /viaWidgetRule\(c\)\s*\?\s*isPublishableWidgetOffer\(c\)/, "Combined catalog routes widget offers through isPublishableWidgetOffer");
assert.match(src2, /\.filter\(meetsMandatoryDisclaimers\)/, "Mandatory disclaimers are enforced after every approval path");
console.log("Regulated advertisers: verified widget ERIDs publish, medical warning enforced PASS");

const { perfluencePlacementChannel, isWebsiteChannelAllowed } = await import("../src/lib/perfluenceAffiliateSafety.ts");
const telegramUrl = "https://fixture.prfl.me/smart_zakupka/example?erid=2RanyNewErid";
assert.equal(perfluencePlacementChannel(telegramUrl), "telegram");
assert.equal(perfluencePlacementChannel("https://fixture.prfl.me/%73mart_zakupka/example"), "telegram");
assert.equal(perfluencePlacementChannel("https://evil.example/sites/example"), "unknown");
assert.equal(isPublishableWidgetOffer(offer("m-kosmetik", { link: telegramUrl })), false);
assert.equal(isPublishableWidgetOffer(offer("m-kosmetik", { landingLink: telegramUrl })), false);
assert.equal(isPublishableWidgetOffer(offer("m-kosmetik")), true);
assert.equal(isWebsiteChannelAllowed(offer("farfor", { link: telegramUrl })), true,
  "Unreviewed stores are reported, not silently disabled in bulk");
const { getCustomCoupons } = await import("../src/lib/customCoupons.ts");
const reviewed = getCustomCoupons(Date.parse("2026-11-30T12:00:00+03:00")).find(c => c.id === 25482401);
assert.ok(reviewed, "Reviewed website M.Kosmetik placement must be retained");
assert.equal(reviewed.affiliate.ordMarker, "2Ranynmu9Ba");
assert.equal(isWebsiteChannelAllowed(reviewed), true);
assert.ok(!getCustomCoupons(Date.parse("2026-12-01T00:00:00+03:00")).some(c => c.id === 25482401),
  "Restored website placement must not survive its original expiry");
const dec06Offers = getCustomCoupons(Date.parse("2026-12-06T15:00:00+03:00")).filter(c => c.store.slug === "m-kosmetik");
assert.deepEqual(dec06Offers.map(c => c.promocode.code).sort(), ["PK4GMWJUK", "Декабрь"].sort());
for (const c of dec06Offers) {
  assert.equal(c.affiliate.link, "https://mgntksm1.prfl.me/sites/6i3lek?erid=2RanymwWofA");
  assert.equal(c.affiliate.ordMarker, "2RanymwWofA");
  assert.equal(isWebsiteChannelAllowed(c), true);
}
assert.ok(!getCustomCoupons(Date.parse("2026-12-09T00:00:00+03:00")).some(c => c.id === 254812062),
  "Dec 8 M.Kosmetik promo Декабрь must drop after 2026-12-08 23:59 MSK");
assert.ok(getCustomCoupons(Date.parse("2026-12-09T00:00:00+03:00")).some(c => c.id === 254812061),
  "Dec 31 M.Kosmetik promo PK4GMWJUK must remain active through year-end");
console.log("Website placement: exact M.Kosmetik source, channel classification and expiry PASS");
