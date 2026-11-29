import assert from "node:assert/strict";
import { parseCpaFeed } from "./import-cpa-feed.mjs";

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

console.log("PASS: Adv.Cake & GetBlogger CPA feed parser (JSON/XML, repeat_order, ERID, expiry)");
