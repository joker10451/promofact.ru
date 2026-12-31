import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { GET } from "../src/app/partner/soyuzmultfilm/route.ts";
import { DEC31_REVIEW_START, supersededByDec30WebsiteOffer, exactDec30WebsiteOffer } from "../src/lib/perfluenceDec30Website.ts";

const realNow = Date.now;
try {
  Date.now = () => Date.parse("2027-01-10T23:59:59+03:00");
  const live = GET();
  assert.equal(live.status, 200);
  assert.match(live.headers.get("cache-control"), /no-store/);
  assert.equal(live.headers.get("cloudflare-cdn-cache-control"), "no-store");
  assert.match(live.headers.get("content-security-policy"), /default-src 'none'/);
  const html = await live.text();
  assert.match(html, /MULT20/);
  assert.match(html, /скидкой 20%/);
  assert.match(html, /Реклама\. Рекламодатель ООО «СМФ Интертеймент», ИНН 9715471340 erid: 2Ranym651qv/);
  assert.match(html, /approved-mult20\.png/);
  assert.deepEqual([...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1]), [
    "https://sberbank1.prfl.me/sites/487xge?erid=2Ranym651qv",
  ]);
  assert.doesNotMatch(html, /<script\b|\/(?:catalog|store|collections|promokody)\b|yandex\.ru\/ads|widget\.perfluence/i);
  assert.match(html, /rel="sponsored nofollow noopener"/);
  Date.now = () => Date.parse("2027-01-11T00:00:00+03:00");
  const expired = GET();
  assert.equal(expired.status, 410);
  assert.equal(expired.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.match(expired.headers.get("cache-control"), /no-store/);
  assert.equal(expired.headers.get("cloudflare-cdn-cache-control"), "no-store");
  const archived = await expired.text();
  assert.match(archived, /Акция завершена/);
  assert.doesNotMatch(archived, /MULT20|487xge|<a\b|<img\b|2Ranym651qv/i);
  const poster = readFileSync("public/partner/soyuzmultfilm/approved-mult20.png");
  assert.equal(createHash("sha256").update(poster).digest("hex"), "35a24551415844327a6ef78c24b1c153e308c038e905da56cc0dc68529897cd5");
  // Actual auto-import witnessed on the generic live store page on Dec 31.
  const raw = { id: 1766910917952,
    store: { id: 4835, slug: "novogodnee-shou-tayna-vselennoy-soyuzmul-tfil-m" },
    promocode: { code: "MULT20" },
    affiliate: { link: "https://sberbank1.prfl.me/sites/487xge?erid=2Ranym651qv",
      ordMarker: "2Ranym651qv", ordText: "Реклама. Рекламодатель ООО «СМФ Интертеймент», ИНН 9715471340. erid: 2Ranym651qv" } };
  Date.now = () => DEC31_REVIEW_START;
  assert.ok(supersededByDec30WebsiteOffer(raw));
  assert.ok(!exactDec30WebsiteOffer(raw));
  assert.ok(!supersededByDec30WebsiteOffer(raw, DEC31_REVIEW_START-1));
  assert.ok(!supersededByDec30WebsiteOffer({...raw,id:123456}));
  assert.ok(!supersededByDec30WebsiteOffer({...raw,affiliate:{...raw.affiliate,link:"https://other.prfl.me/sites/example?erid=2Ranym651qv"}}));
  const { isPublishableWidgetOffer, isApprovedPublicCouponPlacement } = await import("../src/lib/perfluence.ts");
  assert.ok(!isPublishableWidgetOffer(raw));
  assert.ok(!isApprovedPublicCouponPlacement(raw));
  console.log("PASS: exact duplicate auto-import excluded from public policies; standalone preserved.");
  console.log("PASS: standalone approved SITE page, exact link/code/marker/asset, no mixed promotion, no cache, Moscow expiry boundary.");
} finally {
  Date.now = realNow;
}
