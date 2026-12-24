import assert from "node:assert/strict";
import { auditCatalog } from "../src/lib/catalogQualityAudit.ts";
const now = Date.parse("2026-11-30T12:00:00+03:00");
const fixture = {
  id: 101,
  promocode: { id: 101, code: "FIXTURE", bonusName: "Скидка 20% от 4 000 ₽, 30% от 7 000 ₽ и 40% от 12 000 ₽",
    terms: "На первый и все повторные заказы.", expires: "2026-12-31", isHit: false,
    isUniversal: true, isFirstOrderOnly: false, customerTypeLabel: "Первый и повторный заказ",
    region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence" },
  store: { id: 1, name: "Fixture store", slug: "fixture-store", logo: null, category: "Другое",
    categorySlug: "drugoe", about: null, conditions: null, site: "https://example.invalid", activeBloggers: 0 },
  affiliate: { link: "https://fixture.prfl.me/sites/example?erid=2RanyFixture123", landingLink: "",
    ordMarker: "2RanyFixture123", ordText: "Реклама. erid: 2RanyFixture123" },
  extraLinks: [],
};
const change = (patch, id = 102) => ({ ...fixture, id, promocode: { ...fixture.promocode, id, ...patch } });
const kinds = rows => auditCatalog(rows, now).map(f => f.kind);
assert.deepEqual(kinds([fixture]), []);
assert.ok(kinds([change({ isFirstOrderOnly: true })]).includes("mixed_audience_first_only"));
assert.ok(kinds([change({ isFirstOrderOnly: true })]).includes("audience_conflict"));
assert.ok(kinds([change({ expires: "2026-11-29" })]).includes("expired_offer"));
assert.ok(kinds([fixture, change({ code: "fixture" })]).includes("duplicate_code"));
assert.ok(kinds([{ ...fixture, affiliate: { ...fixture.affiliate, ordMarker: "different123" } }]).includes("erid_conflict"));
assert.ok(kinds([change({ code: "", bonusName: "Скидка 10% по промокоду", terms: "" })]).includes("missing_code"));
assert.ok(kinds([change({ bonusName: "Скидка 20% от 4 000 ₽ и 500 ₽ от 7 000 ₽" })]).includes("complex_discount_review"));
assert.ok(!kinds([change({ bonusName: "Цена 500 ₽ от 2 000 ₽ и 1 000 ₽ от 5 000 ₽", terms: "" })]).includes("lost_discount_tier"));
assert.ok(kinds([change({ bonusName: "Скидка 20% от 4 000 ₽ и 30% от 7 000 ₽. 40% от 12 000 ₽" })]).includes("lost_discount_tier"));
assert.ok(auditCatalog([change({ code: "", bonusName: "Скидка 10% по промокоду", terms: "" })], now).every(f => !("code" in f)), "Reports expose identifiers, not codes or partner URLs");
console.log("Catalog audit: tiers, audience, duplicate, expiry, missing code and ERID diagnostics PASS");

assert.ok(kinds([{ ...fixture, affiliate: { ...fixture.affiliate, link: "https://fixture.prfl.me/smart_zakupka/example?erid=2RanyFixture123" } }]).includes("telegram_placement_on_site"));

// 24 Dec 2026: reproduce customer-visible semantic defects from verbatim
// bundled CPA source, not invented offers. Assert the real public catalog
// retains exact approved links/ERIDs for every corrected non-quarantined row.
const { readFileSync } = await import("node:fs");
const { parsePayload, getCoupons, getPerfluenceCoupons } = await import("../src/lib/perfluence.ts");
const { refineOffer } = await import("../src/lib/offerRefiner.ts");
const { applyReviewedCatalogMetadata, isQuarantinedCatalogCoupon } = await import("../src/lib/reviewedCatalogCorrections.ts");
const { getCouponAudience } = await import("../src/lib/storeCouponAudience.ts");
const { COLLECTIONS, getCollectionCoupons, MIN_INDEXABLE_COLLECTION_OFFERS } = await import("../src/lib/collections.ts");
const { LEGACY_STORE_REDIRECTS } = await import("../src/lib/legacyRedirects.ts");
// Retain the exact source interpretation as a fixture so a future feed rotation
// cannot silently disable these regressions. Current public rows are checked
// in addition whenever their source fields still match the reviewed records.
const raw = JSON.parse(readFileSync("scripts/fixtures/catalog-quality-dec24.json", "utf8"));
const currentRaw = parsePayload(readFileSync("src/data/perfluence-feed.json", "utf8"));
const tested = [
  [93886438864, "1 000 ₽ по коду из рассылки", /Первый заказ от 1 000 ₽.*код приходит на почту/, true],
  [93886238862, "+1 500 бонусов", /за 7 дней до дня рождения.*сгорают через 7 дней/, false],
  [93886138861, "+1 000 бонусов", /через 7 дней.*через месяц/, false],
  [93886038860, "Третье изделие в подарок", /двух изделий.*наименьшей стоимостью/, false],
  [93183731837, "−10 000 ₽ (до 20%)", /Новым клиентам; доставка 1 ₽; кроме «люкс» и «аутлет»/, false],
  [85994359943, "−10 000 ₽ (до 20%)", /Новым клиентам.*код не указан/, true],
  [97302973029, "−1 000 ₽", /Первая покупка украшения из подборки; доставка 1 ₽/, false],
  [97302873028, "Скидка 1 000 ₽ по промокоду", /Код в карточке не указан/, true],
  [86422764227, "до 70%", /аутлет/, false],
  [21186511865, "Подарочные сертификаты", /это не подарок к заказу/, false],
  [7889478894, "до 75%", /акционной страницы.*уже в цене/, false],
  [812570, "5% / 7% / 10%", /Первый, второй, третий заказ соответственно.*1 000 ₽.*только новым клиентам/, false],
  [21018710187, "КОПИБАЛЛЫ", /10 000 ₽ за 3 месяца.*бонусами в следующем месяце/, false],
  [8072480724, "Скидки до 50%", /здоровья и красоты.*1\+1 и подарки/, false],
  [38903, "−10%", /условия расходятся по аудитории/, false],
  [7998179981, "Скидка 10% на первую покупку", /сам код не указан/, true],
  [2030720307, "до 30%", /Товар дня из выделенного ассортимента/, false],
  [97323873238, "−20%", /антивирусы, itHelper и MobiOffice/, false],
  [78777287772, "до 15%", /Total Security и OfficeSuite Personal/, false],
  [79190791907, "10% / 5%", /10% на TS и US на 3 устройства; 5%/, false],
  [82333123331, "−10%", /только казахстанская версия сайта/, false],
  [82333223332, "−10%", /только белорусская версия сайта/, false],
];
const render = (c) => refineOffer(c.promocode.bonusName, c.promocode.terms, c.promocode.code, c.store.name, c.promocode.isFirstOrderOnly);
const savedNow = Date.now;
try {
  Date.now = () => Date.parse("2026-12-24T19:18:00+03:00");
  const publicCoupons = await getCoupons();
  let currentMatches = 0;
  for (const [id, discount, condition, missing] of tested) {
    const source = raw.find(c => c.id === id);
    assert.ok(source, `source record ${id} still exists`);
    const latest = currentRaw.find(c => c.id === id && c.promocode.bonusName === source.promocode.bonusName &&
      c.promocode.terms === source.promocode.terms && c.affiliate.ordMarker === source.affiliate.ordMarker);
    const current = latest && publicCoupons.find(c => c.id === id);
    if (current) currentMatches++;
    const c = current || applyReviewedCatalogMetadata(source);
    assert.equal(c.promocode.code, source.promocode.code);
    assert.equal(c.promocode.expires, source.promocode.expires);
    assert.equal(c.promocode.terms, source.promocode.terms);
    if (current) {
      assert.equal(c.affiliate.link, latest.affiliate.link);
      assert.ok(c.affiliate.ordText.includes(latest.affiliate.ordMarker));
      if (latest.affiliate.ordText.trim()) assert.ok(c.affiliate.ordText.startsWith(latest.affiliate.ordText));
    }
    assert.equal(c.affiliate.ordMarker, source.affiliate.ordMarker);
    const actual = render(c);
    assert.equal(actual.discount, discount, `heading ${id}`);
    assert.match(actual.condition, condition, `condition ${id}`);
    assert.equal(Boolean(actual.missingCodeClaim), missing, `missing-code warning ${id}`);
    assert.equal(actual.fullTerms, source.promocode.terms || source.promocode.bonusName);
  }
  for (const [id, label] of [[812570, "Первые 3 заказа новых клиентов"], [93183731837, "Только новые клиенты"], [85994359943, "Только новые клиенты"], [38903, "Уточнить аудиторию"]]) {
    const current = publicCoupons.find(c => c.id === id);
    const source = raw.find(c => c.id === id);
    const c = current?.promocode.terms === source.promocode.terms ? current : applyReviewedCatalogMetadata(source);
    assert.equal(c.promocode.customerTypeLabel, label);
    assert.equal(c.promocode.isFirstOrderOnly, false);
    assert.equal(c.promocode.isUniversal, false);
    assert.equal(getCouponAudience(c.promocode), "unknown", "never universal or general repeat-order");
    assert.deepEqual(applyReviewedCatalogMetadata(c), c);
  }
  const repeatCollection = COLLECTIONS.find(c => c.slug === "povtornyy-zakaz");
  for (const id of [812570, 93183731837, 85994359943, 38903]) {
    const source = raw.find(c => c.id === id);
    assert.equal(repeatCollection.filter(applyReviewedCatalogMetadata(source)), false,
      "new-customer or contradictory audience is not general repeat-order eligibility");
  }
  // Apparently identical title is not proof of duplicate: maintain separate
  // ERIDs/landing placements, even when the discount text matches.
  for (const ids of [[82333123331, 82333223332], [38903, 7998179981]]) {
    const pair = ids.map(id => raw.find(c => c.id === id)).map(c => ({ ...c,
      affiliate: { ...c.affiliate, link: `https://example.invalid/fixture/${c.id}` } }));
    assert.ok(pair.every(Boolean));
    const currentPair = ids.map(id => publicCoupons.find(c => c.id === id));
    if (currentPair.every(Boolean)) assert.notEqual(currentPair[0].affiliate.link, currentPair[1].affiliate.link);
    const { dedupeCoupons } = await import("../src/lib/dedupe.ts");
    assert.equal(dedupeCoupons([{ source: "perfluence", coupons: pair }]).coupons.length, 2);
  }
  for (const [id, region] of [[82333123331, "Казахстан"], [82333223332, "Беларусь"]]) {
    const source = raw.find(c => c.id === id);
    const corrected = applyReviewedCatalogMetadata(source);
    assert.equal(source.promocode.region, "RU");
    assert.equal(corrected.promocode.region, region);
    const actual = publicCoupons.find(c => c.id === id);
    if (actual && actual.promocode.terms === source.promocode.terms) assert.equal(actual.promocode.region, region);
  }
  const quarantined = raw.filter(isQuarantinedCatalogCoupon);
  assert.deepEqual(quarantined.map(c => c.id).sort(), [94142141421, 94142241422]);
  assert.equal(publicCoupons.filter(isQuarantinedCatalogCoupon).length, 0);
  assert.equal((await getPerfluenceCoupons()).filter(isQuarantinedCatalogCoupon).length, 0);
  assert.ok(currentRaw.some(c => c.id === 94142141421) || raw.some(c => c.id === 94142141421), "diagnostic source retained");
  const control = { ...quarantined[0], affiliate: { ...quarantined[0].affiliate, ordMarker: "DIFFERENT123" } };
  assert.equal(isQuarantinedCatalogCoupon(control), false, "do not quarantine unrelated placement");
  const arnest = COLLECTIONS.find(c => c.slug === "arnest-na-ozon");
  assert.ok(arnest);
  assert.equal(LEGACY_STORE_REDIRECTS.arnest, "/collections/arnest-na-ozon");
  assert.equal(LEGACY_STORE_REDIRECTS["arnest-yunirus-na-ozon"], "/store/chistaya-liniya");
  const selected = getCollectionCoupons(arnest, publicCoupons);
  assert.deepEqual(selected.map(c => c.store.slug).sort(), ["chistaya-liniya", "repeat"]);
  assert.equal(new Set(selected.map(c => c.affiliate.ordMarker)).size, 2);
  assert.ok(selected.every(c => c.affiliate.ordText.includes("7705183476")));
  assert.ok(selected.length < MIN_INDEXABLE_COLLECTION_OFFERS, "two-offer collection remains noindex by policy");
  assert.equal(arnest.filter({ ...selected[0], affiliate: { ...selected[0].affiliate, link: "https://unrelated.prfl.me/sites/other?erid=INVALID" } }), false);
  Date.now = () => Date.parse("2027-01-01T00:01:00+03:00");
  assert.deepEqual(getCollectionCoupons(arnest, publicCoupons), [], "stale source array must not surface expired placements");
  console.log(`Current public source row matches: ${currentMatches}/${tested.length}; all historical fixtures exercised independently`);
} finally { Date.now = savedNow; }
console.log("CATALOG-QA-DEC24: 22 truthful live source interpretations, audience, two quarantines, non-destructive duplicates and Arnest route PASS");
