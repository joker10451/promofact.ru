import assert from "node:assert/strict";
import { parseCpaFeed, isExcludedCpaCampaign } from "./import-cpa-feed.mjs";

assert.equal(isExcludedCpaCampaign("amwine.ru", "https://amwine.ru"), true);
assert.equal(isExcludedCpaCampaign("ast.wine", "https://ast.wine"), true);
assert.equal(isExcludedCpaCampaign("winlab", "https://winlab.ru"), true);
assert.equal(isExcludedCpaCampaign("tvoydom.ru", "https://tvoydom.ru"), false);

const advcakeJson = JSON.stringify({
  data: [
    {
      id: 501,
      offer_id: 77,
      offer_name: "М.Видео",
      site_url: "https://www.mvideo.ru",
      title: "Скидка 1 000 ₽ на технику от 10 000 ₽",
      promocode: "MVIDEO1000",
      link: "https://go.redav.online/abc123?erid=2VfnxxTEST1&m=61",
      date_end: "2027-12-31 23:59:59",
      customer_type: "existing",
      regions: ["RU"],
    },
    {
      id: 502,
      offer_id: 77,
      offer_name: "М.Видео",
      site_url: "https://www.mvideo.ru",
      title: "Ликвидация ноутбуков со скидкой до 40%",
      promocode: "",
      link: "https://go.redav.online/def456?erid=2VfnxxTEST2",
      date_end: "2027-12-31 23:59:59",
    },
    {
      id: 503,
      offer_id: 77,
      offer_name: "М.Видео",
      title: "Старая акция",
      promocode: "OLD",
      link: "https://go.redav.online/old",
      date_end: "2021-01-01 00:00:00",
    },
  ],
});

const advParsed = parseCpaFeed(advcakeJson, { source: "advcake", nowMs: Date.parse("2026-11-29T00:00:00Z") });
assert.equal(advParsed.length, 1);
assert.equal(advParsed[0].promocodes.length, 1);
assert.equal(advParsed[0].promocodes[0].code, "MVIDEO1000");
assert.equal(advParsed[0].promocodes[0].repeat_order, true);
assert.equal(advParsed[0].promocodes[0].ord_marker, "2VfnxxTEST1");
assert.equal(advParsed[0].links.length, 1);
assert.equal(advParsed[0].links[0].erid, "2VfnxxTEST2");

const getbloggerJson = JSON.stringify({
  items: [
    {
      id: 9001,
      advertiser: "Лента Онлайн",
      url: "https://gtblg.ru/test99?erid=2SDnjGTBLG1",
      title: "Скидка 25% на первый заказ",
      code: "LENTA25",
      end_date: "31.12.2027",
    },
  ],
});

const gbParsed = parseCpaFeed(getbloggerJson, { source: "getblogger", nowMs: Date.parse("2026-11-29T00:00:00Z") });
assert.equal(gbParsed.length, 1);
assert.equal(gbParsed[0].campaignName, "Лента Онлайн");
assert.equal(gbParsed[0].promocodes[0].code, "LENTA25");
assert.equal(gbParsed[0].promocodes[0].ord_marker, "2SDnjGTBLG1");

// Adv.Cake v2 API (/promocodes + /promotions + /offers): `name` is the code, `short_name` is headline,
// non-RU/scheduled items are skipped, duplicate promo promotions don't emit code-free deals.
const advV2Offers = [
  {
    id: 699, name: "nadpo.ru", country: "RU", currency: "RUB", active: true, available: true,
    website_url: "https://psy.nadpo.ru", thumbnail: "https://static.advcake.ru/upload/logos/nadpo.png",
    category: { name: "Образование" }, description: "Обучение психологии",
    advertiser: { entity_name: "АНО НАДПО", entity_tin: "7727344053" },
  },
  {
    id: 976, name: "letoile.kz", country: "RU", currency: "KZT", active: true, available: true,
    geos: [{ name: "KZ" }],
  },
];
const advV2Promocodes = JSON.stringify({
  data: [
    {
      id: "pc69964", name: "ADVCAKE", short_name: "Скидка 5% на заказ",
      offer_id: 699, offer_name: "nadpo.ru", offer_url: "https://psy.nadpo.ru",
      description: "5% скидка на любой курс", date_start: "2025-12-29", date_end: "2027-12-31",
      active: true, status: "active",
      referral_link: "https://go.2038.pro/1001?erid=2VfnxxBjjrp&m=34",
      ad_marking: "Реклама. АНО НАДПО, ИНН 7727344053, erid: 2VfnxxBjjrp",
      promotion: { id: "pr21111" },
    },
    {
      id: "pc69965", name: "NOADMARK", short_name: "Бонус",
      offer_id: 699, offer_name: "nadpo.ru", date_start: "2025-12-29", date_end: "2027-12-31",
      active: true, status: "active",
      referral_link: "https://go.2038.pro/1002?erid=LdtCKcq69&m=34",
      ad_marking: "",
    },
    {
      id: "pcFuture", name: "SOON", short_name: "Скоро", offer_id: 699,
      active: false, status: "scheduled",
      referral_link: "https://go.2038.pro/1003?erid=2VfnxxBjjrp",
    },
    {
      id: "pcKz", name: "KZ5", short_name: "Скидка 5%", offer_id: 976, offer_name: "letoile.kz",
      active: true, status: "active", referral_link: "https://go.2038.pro/1004?erid=2VfnxxKZT1",
    },
    {
      id: "pcEridMismatch", name: "BADERID", short_name: "Скидка 5%", offer_id: 699, offer_name: "nadpo.ru",
      active: true, status: "active",
      referral_link: "https://go.2038.pro/1005?erid=2VfnxxAAA11",
      ad_marking: "Реклама. АНО НАДПО, erid: 2VfnxxBBB22",
    },
  ],
});
const advV2Promotions = [
  {
    id: "pr21111", offer_id: 699, offer_name: "nadpo.ru",
    title: "Скидка 5% по промокоду", active: true, status: "active", promocodes: [],
    landings: [{ link: "https://go.2038.pro/dup?erid=2VfnxxBjjrp" }],
  },
  {
    id: "pr29999", offer_id: 699, offer_name: "nadpo.ru",
    title: "Подарок к курсу без промокода", description: "Бесплатный гайд при оплате",
    active: true, status: "active", promocodes: [], date_end: "2027-12-31",
    landings: [{ link: "https://go.2038.pro/gift?erid=2VfnxxGIFT1" }],
    ad_marking: "Реклама. АНО НАДПО, ИНН 7727344053, erid: 2VfnxxGIFT1",
  },
];
const advV2Parsed = parseCpaFeed(advV2Promocodes, {
  source: "advcake",
  nowMs: Date.parse("2026-12-05T12:00:00Z"),
  offers: advV2Offers,
  promotions: advV2Promotions,
});
assert.equal(advV2Parsed.length, 1, "Only allowed RU active offer must remain");
assert.equal(advV2Parsed[0].promocodes.length, 2);
assert.equal(advV2Parsed[0].promocodes[0].code, "ADVCAKE");
assert.equal(advV2Parsed[0].promocodes[0].name, "Скидка 5% на заказ");
assert.match(advV2Parsed[0].promocodes[1].ord_custom_text, /АНО НАДПО.*ИНН 7727344053.*erid: LdtCKcq69/);
assert.equal(advV2Parsed[0].links.length, 1, "Duplicate promotion pr21111 must be skipped, gift pr29999 kept");
assert.equal(advV2Parsed[0].links[0].erid, "2VfnxxGIFT1");

console.log("PASS: Adv.Cake & GetBlogger CPA feed parser (JSON/XML, repeat_order, ERID, expiry)");

// New Year's Eve auto-sync #181 prompted reproduction of this date-only boundary issue.
// Cover both coded/promotions paths and inclusive Moscow start/end boundaries.
const batch = [{
  id: "pcBoundary", offer_id: 699, offer_name: "Test Store", active: true, status: "active",
  name: "BOUNDARY", short_name: "Скидка за заказ",
  referral_link: "https://example.invalid/code?erid=2VfnxxBOUND1",
  ad_marking: "Реклама. Тест, erid: 2VfnxxBOUND1",
}];
const boundaryPromo = {
  id: "prBoundary", offer_id: 699, offer_name: "Test Store", active: true, status: "active",
  title: "Подарок к заказу", promocodes: [],
  landings: [{ link: "https://example.invalid/promotion?erid=2VfnxxBOUND2" }],
  ad_marking: "Реклама. Тест, erid: 2VfnxxBOUND2",
};
function boundaryRows(dateFields, now) {
  const parsed = parseCpaFeed(JSON.stringify(batch.map(c => ({ ...c, ...dateFields }))), {
    source: "advcake", nowMs: Date.parse(now), promotions: [{ ...boundaryPromo, ...dateFields }],
  });
  return parsed.flatMap(c => [...c.promocodes.map(p => p.date), ...c.links.map(l => l.date_end)]);
}
for (const date of ["2026-12-31", "31.12.2026"]) {
  const fields = { date_start: date, date_end: date };
  assert.deepEqual(boundaryRows(fields, "2026-12-30T20:59:59.999Z"), [], `${date}: not active before midnight Moscow`);
  assert.deepEqual(boundaryRows(fields, "2026-12-30T21:00:00.000Z"), ["31.12.2026", "31.12.2026"], `${date}: active from midnight Moscow`);
  assert.deepEqual(boundaryRows(fields, "2026-12-31T07:52:22.175Z"), ["31.12.2026", "31.12.2026"], `${date}: retained at actual import timestamp`);
  assert.deepEqual(boundaryRows(fields, "2026-12-31T07:58:10.267Z"), ["31.12.2026", "31.12.2026"], `${date}: retained at actual auto-sync commit timestamp`);
  assert.deepEqual(boundaryRows(fields, "2026-12-31T20:59:59.999Z"), ["31.12.2026", "31.12.2026"], `${date}: active through end of Moscow day`);
  assert.deepEqual(boundaryRows(fields, "2026-12-31T21:00:00.000Z"), [], `${date}: expired at next Moscow day`);
}
// Do not treat actual timestamp midnight as a date-only value.
assert.deepEqual(boundaryRows({ date_end: "2026-12-31T00:00:00Z" }, "2026-12-31T00:00:00.001Z"), []);
assert.deepEqual(boundaryRows({ date_end: "2026-12-31 00:00:00+03:00" }, "2026-12-30T21:00:00.001Z"), []);
assert.deepEqual(boundaryRows({ date_end: "2026-12-31T12:15:00+03:00" }, "2026-12-31T09:15:00.000Z"), ["31.12.2026", "31.12.2026"]);
assert.deepEqual(boundaryRows({ date_end: "2026-12-31T12:15:00+03:00" }, "2026-12-31T09:15:00.001Z"), []);
assert.deepEqual(boundaryRows({ date_start: "2026-12-31T12:15:00+03:00" }, "2026-12-31T09:14:59.999Z"), []);
for (const invalid of ["2026-02-29", "31.02.2026", "2026-13-01", "00.12.2026"]) {
  assert.deepEqual(boundaryRows({ date_end: invalid }, "2026-01-01T00:00:00Z"), [], `invalid expiry must not become undated: ${invalid}`);
  assert.deepEqual(boundaryRows({ date_start: invalid }, "2026-12-31T00:00:00Z"), [], `invalid start must not become active: ${invalid}`);
}
assert.deepEqual(boundaryRows({}, "2026-12-31T07:52:22.175Z"), ["", undefined], "missing dates retain prior policy");
console.log("PASS: CPA Moscow calendar-date boundaries, exact timed expiry, and invalid-date handling");
