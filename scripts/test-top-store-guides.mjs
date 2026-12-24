import assert from "node:assert/strict";
const { getStoreBuyerGuide } = await import("../src/lib/storeBuyerGuides.ts");

for (const slug of ["flowwow", "pyaterochka", "tanukifamily", "vazhnaya-ryba", "yandeks-tsvety", "dodo-pizza", "samokat", "yandeks-lavka", "perekrestok-dostavka", "fmart", "tutu", "farfor", "vkusvill-dostavka", "poizon", "m-kosmetik", "kinopoisk", "yandex-eda", "letual", "zolotoe-yabloko", "podruzhka"]) {
  const g = getStoreBuyerGuide(slug);
  assert(g, "Missing guide for " + slug);
  assert(g.intro.length > 95 && g.checks.length >= 3, "Guide too thin: " + slug);
  const text = g.intro + g.checks.map((c) => c.title + c.explanation).join(" ");
  // Codes, percentages and prices go stale: they live in the offer cards, not in static copy.
  assert(!/\b[A-Za-zА-Яа-я]{2,}\d{2,}\b|\d+\s?%|\d[\d\s]*₽/u.test(text), "Static guide must not hard-code codes or figures: " + slug);
}
console.log("Top store guides: no hard-coded codes or figures PASS");

// Actual Poizon figures are calculated from both exact live reviewed site offers, never static text.
const { getReviewedDec22SitePlacements } = await import("../src/lib/perfluenceDec22SitePlacements.ts");
const now = Date.parse("2026-12-24T20:00:00+03:00");
const end = Date.parse("2027-01-31T23:59:00+03:00");
const offers = getReviewedDec22SitePlacements(now).filter(c => c.store.slug === "poizon");
const dynamic = getStoreBuyerGuide("poizon", offers, now);
assert.equal(dynamic.checks.length, getStoreBuyerGuide("poizon").checks.length + 2);
assert.match(dynamic.checks.at(-2).explanation, /17%.*12%.*1\s*700\s*₽.*1\s*200\s*₽.*2\s*000\s*₽.*2\s*400\s*₽/u);
assert.match(dynamic.checks.at(-1).explanation, /12%.*8%.*2\s*000\s*₽.*2\s*400\s*₽/u);
assert.match(dynamic.checks.at(-1).explanation, /для одного товара/);
assert.strictEqual(getStoreBuyerGuide("poizon", offers, end + 1), getStoreBuyerGuide("poizon"));
assert.strictEqual(getStoreBuyerGuide("poizon", offers.filter(c => !c.promocode.code.startsWith("STDEC")), now), getStoreBuyerGuide("poizon"));
const wrong = offers.map(c => c.promocode.code.startsWith("STDEC") ? {...c, affiliate: {...c.affiliate, link: "https://poizon.prfl.me/smart_zakupka/other?erid=2Ranymxi1vk"}} : c);
assert.strictEqual(getStoreBuyerGuide("poizon", wrong, now), getStoreBuyerGuide("poizon"));
console.log("Poizon dynamic comparison: true active rates/caps and no static or stale claims PASS");
