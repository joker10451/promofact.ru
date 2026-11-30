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
