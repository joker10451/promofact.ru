import assert from "node:assert/strict";
import { parseAdmitadXmlFeed } from "./import-admitad-xml.mjs";

const sampleXml = `<?xml version="1.0" encoding="utf-8"?>
<admitad_coupons>
  <advcampaigns>
    <advcampaign id="14647">
      <name>Спортмастер</name>
      <site>https://www.sportmaster.ru</site>
      <advertiser_legal_info>ООО «Спортмастер», ИНН 7728551528</advertiser_legal_info>
    </advcampaign>
  </advcampaigns>
  <coupons>
    <coupon id="1001">
      <name>Скидка 15% на первый онлайн-заказ</name>
      <advcampaign_id>14647</advcampaign_id>
      <promocode>SPORT15</promocode>
      <gotolink>https://trckcp.com/dl/abc/?erid=2SDnje12345</gotolink>
      <date_end>2027-12-31 23:59:59</date_end>
      <discount>15%</discount>
    </coupon>
    <coupon id="1002">
      <name>Распродажа зимней экипировки до -50%</name>
      <advcampaign_id>14647</advcampaign_id>
      <promocode>Не требуется</promocode>
      <gotolink>https://trckcp.com/dl/def/?erid=2SDnje67890</gotolink>
      <date_end>2027-12-31 23:59:59</date_end>
    </coupon>
    <coupon id="1003">
      <name>Истекшая акция</name>
      <advcampaign_id>14647</advcampaign_id>
      <promocode>OLD10</promocode>
      <gotolink>https://trckcp.com/dl/old/?erid=2SDnje00000</gotolink>
      <date_end>2020-01-01 00:00:00</date_end>
    </coupon>
  </coupons>
</admitad_coupons>`;

const parsed = parseAdmitadXmlFeed(sampleXml, Date.parse("2026-11-29T00:00:00Z"));
assert.equal(parsed.length, 1, "Should group coupons under 1 campaign");
const camp = parsed[0];
assert.equal(camp.campaignName, "Спортмастер");
assert.equal(camp.promocodes.length, 1, "Should keep 1 active promocode and drop expired");
assert.equal(camp.promocodes[0].code, "SPORT15");
assert.equal(camp.promocodes[0].ord_marker, "2SDnje12345");
assert.equal(camp.links.length, 1, "Should convert code-free 'Не требуется' deal into link offer");
assert.equal(camp.links[0].erid, "2SDnje67890");
console.log("PASS: XML coupon & deal feed parser (active codes, code-free links, expiry filter, ERID)");
