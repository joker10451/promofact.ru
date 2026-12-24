import assert from "node:assert/strict";
import {
  WEBSITE_ACCOUNT_ID as siteId, TELEGRAM_ACCOUNT_ID as tgId,
  REVIEW_FRESHNESS_MS, websiteRegistryKey, classifyPlacementUrl,
  resolveWebsitePlacementRegistry, resolvePublicationRoute,
  evaluateIndependentPublicCode, planWebsitePlacementShadow, buildPlacementChannelMatrix,
} from "../src/lib/perfluenceWebsitePlacementRegistry.ts";
const now = Date.parse("2026-12-24T19:00:00+03:00");
const at = (ms = now) => new Date(ms).toISOString();
const site = { projectId: 99, accountId: siteId, channel: "website", status: "approved", policy: "allowed", observedAt: at() };
const tg = { projectId: 99, accountId: tgId, channel: "telegram", status: "approved", policy: "allowed", observedAt: at() };
const marker = "2FAKEsite90";
const link = "https://example.prfl.me/sites/siteabc?erid=" + marker;
const telegramMarker = "2FAKEtele90";
const telegramLink = "https://example.prfl.me/smart_zakupka/tgxyz?erid=" + telegramMarker;
const ordText = "Реклама. Тестовый рекламодатель. erid: " + marker;
const offer = {
  affiliateUrl: link, erid: marker, ordText, bonusName: "Скидка 10%",
  terms: "10% на первый заказ от 1 000 ₽, максимум 500 ₽",
  audience: "first", minimumOrderRub: 1000, maximumDiscountRub: 500, region: "RU",
  couponExpiresAt: "2026-12-31", trackingUntil: "2027-01-02T00:00:00+03:00",
  trackingMode: "link-and-code", ordRemoveAt: "2027-01-03T00:00:00+03:00",
};
const record = {
  network: "perfluence", projectId: 99, accountId: siteId, channel: "website",
  code: " MiXeD27 ", storeSlug: "example-store", postId: "123",
  sourceReportUrl: "https://dash.perfluence.net/posts/update/123?project_id=99", reviewState: "confirmed",
  publishedAt: at(now - 10000), observedAt: at(now - 1000), status: "published", account: site, offer,
};
const newerTelegram = {
  ...record, accountId: tgId, channel: "telegram", postId: "999", publishedAt: at(now - 1000), observedAt: at(),
  account: tg, offer: { ...offer, affiliateUrl: telegramLink, erid: telegramMarker, ordText: ordText.replace(marker, telegramMarker) },
};
const resolve = (events, timestamp = now) => resolveWebsitePlacementRegistry(events, timestamp);
const one = (events, timestamp = now) => {
  const x = resolve(events, timestamp);
  assert.equal(x.resolutions.length, 1);
  return x.resolutions[0];
};
const reason = (rec, expected, timestamp = now) => {
  const result = one([rec], timestamp);
  assert.equal(result.state, "quarantined");
  assert.equal(result.reason, expected);
};
assert.equal(websiteRegistryKey(99, "MiXeD27"), websiteRegistryKey(99, " mixed27 "));
assert.notEqual(websiteRegistryKey(100, "MiXeD27"), websiteRegistryKey(99, "MiXeD27"));
assert.equal(websiteRegistryKey(99, "    "), null);
assert.equal(classifyPlacementUrl(link), "website");
assert.equal(classifyPlacementUrl(telegramLink), "telegram");
for (const value of [
  "https://example.prfl.me/vk/abc?erid=" + marker,
  "https://example.prfl.me/smart_zakupka/../sites/abc?erid=" + marker,
  "https://example.prfl.me/sites/a%2Fb?erid=" + marker,
  "https://example.prfl.me/sites/abc#bad",
  "https://u@example.prfl.me/sites/abc",
  "http://example.prfl.me/sites/abc",
]) assert.equal(classifyPlacementUrl(value), "unknown", value);
assert.equal(classifyPlacementUrl("https://other.example/offer?from=prfl.me"), "external");

// A newer Telegram report cannot replace a site report; stable regardless of input order.
for (const events of [[record, newerTelegram], [newerTelegram, record]]) {
  const result = resolve(events);
  assert.equal(result.ignoredNonWebsiteEvents, 1);
  assert.equal(result.resolutions[0].state, "verified");
  assert.equal(result.resolutions[0].latest.offer.affiliateUrl, link);
  assert.equal(result.resolutions[0].latest.code, record.code);
}
assert.equal(resolve([newerTelegram]).resolutions.length, 0);
assert.deepEqual(resolve([record, record]).resolutions, resolve([record]).resolutions);
const newer = { ...record, postId: "124", sourceReportUrl: "https://dash.perfluence.net/posts/update/124",
  publishedAt: at(now - 5000), observedAt: at(now - 2000) };
const lateOldRevocation = { ...record, status: "revoked", observedAt: at(now) };
assert.equal(one([newer, lateOldRevocation]).latest.postId, "124", "Revoking older post cannot remove valid newer post");
const revoked = { ...newer, status: "revoked", observedAt: at(now) };
for (const events of [[revoked, record, newerTelegram, newer], [record, newer, revoked, newerTelegram]]) {
  assert.equal(one(events).reason, "latest-site-report-not-published");
  assert.equal(one(events).latest.postId, "124");
}
assert.equal(one([newer, {...newer, offer: {...offer, terms: "contradiction"}}]).reason, "conflicting-latest-site-observation");
assert.equal(one([newer, {...newer, postId: "125"}]).reason, "ambiguous-latest-site-post");
assert.equal(one([newer, {...newer, publishedAt: at(now - 6000)}]).reason, "post-publication-time-conflict");
assert.equal(one([record, { ...newer, sourceReportUrl: "https://dash.perfluence.net/posts/update/123" }]).reason, "unverified-site-report-reference");
reason({ ...record, reviewState: "ambiguous" }, "ambiguous-site-report-terms");
reason({ ...record, status: "pending" }, "latest-site-report-not-published");
reason({ ...record, publishedAt: "2026-02-31T12:00:00+03:00" }, "invalid-site-report-event");
reason({ ...record, observedAt: at(now+1) }, "invalid-site-report-event");
reason({ ...record, account: {...site, status:"prohibited"} }, "site-account-not-currently-approved");
reason({ ...record, account: {...tg} }, "site-account-not-currently-approved");
reason({ ...record, account: {...site, observedAt: at(now-REVIEW_FRESHNESS_MS-1)} }, "site-account-not-currently-approved");
reason({ ...record, offer: { ...offer, affiliateUrl: telegramLink } }, "site-url-erid-mismatch");
reason({ ...record, offer: { ...offer, affiliateUrl: link + "&erid=" + marker } }, "site-url-erid-mismatch");
reason({ ...record, offer: { ...offer, ordText: ordText + ", erid: ?" } }, "site-url-erid-mismatch");
reason({ ...record, offer: { ...offer, terms: "" } }, "unverified-offer-terms");
reason({ ...record, offer: { ...offer, minimumOrderRub: -1 } }, "unverified-offer-terms");
reason({ ...record, offer: { ...offer, couponExpiresAt: "2026-02-31" } }, "invalid-or-unverified-deadline");
reason({...record, offer:{...offer, ordRemoveAt: "2026-12-24"}}, "ord-removal-due");
reason({...record, offer:{...offer, trackingUntil: at(now)}}, "tracking-ended");
reason({...record, offer:{...offer, couponExpiresAt: at(now-1)}}, "coupon-expired");
assert.equal(one([{...record, offer:{...offer, couponExpiresAt: at(now)}}]).safeUntilExclusive, now+1);
const staleAt = now + REVIEW_FRESHNESS_MS + 1;
reason({...record, observedAt: at(now), account: {...site, observedAt: at(staleAt)}}, "stale-site-report-observation", staleAt);

// Routing is explicit and mutually exclusive; "unknown" is never TG-only.
const route = (website, telegram = tg, globalPolicy = "allowed") =>
  resolvePublicationRoute({ projectId:99, website, telegram, globalPolicy }, now);
assert.deepEqual(route(site), {route:"SITE_FIRST", reason:"verified-site-available", reportChannelAfterVerifiedPublish:"website"});
assert.equal(route(undefined).route, "DEFER");
assert.equal(route({...site,status:"unknown"}).route, "DEFER");
assert.equal(route({...site,policy:"unknown"}).route, "DEFER");
assert.equal(route({...site,observedAt:at(now-REVIEW_FRESHNESS_MS-1)}).route, "DEFER");
assert.deepEqual(route({...site,status:"denied"}), {route:"TG_ONLY",reason:"site-account-unavailable",reportChannelAfterVerifiedPublish:"telegram"});
assert.deepEqual(route({...site,policy:"prohibited"}), {route:"TG_ONLY",reason:"explicit-site-prohibition",reportChannelAfterVerifiedPublish:"telegram"});
assert.equal(route({...site,status:"denied"},{...tg,policy:"prohibited"}).route, "BLOCKED");
assert.equal(route({...site,status:"denied"},{...tg,status:"unknown"}).route, "DEFER");
assert.equal(route(site,tg,"prohibited").route, "BLOCKED");

// Generic independently permitted public code is not an affiliate fallback.
const generic = { projectId:99, code:"GENERIC", merchantDomain:"merchant.example",
  officialSourceUrl:"https://merchant.example/help/promos", destinationUrl:"https://merchant.example/",
  observedAt:at(),expiresAt:"2026-12-31",rights:"explicit-independent-publication-allowed",
  genericNonAffiliate:true,personalOrAffiliate:false };
const genericRule = (website, evidence=generic) => evaluateIndependentPublicCode({projectId:99, website, globalPolicy:"allowed", evidence}, now);
assert.equal(genericRule({...site,status:"denied"}).eligible, true);
assert.equal(genericRule({...site,status:"prohibited"}).eligible, false);
assert.equal(genericRule({...site,policy:"prohibited"}).eligible, false);
assert.equal(genericRule(undefined).eligible, false);
for (const evidence of [
  {...generic,rights:"unknown"}, {...generic,personalOrAffiliate:true},
  {...generic,destinationUrl:link}, {...generic,destinationUrl:"https://merchant.example/?ref=x"},
  {...generic,officialSourceUrl:"https://fake.merchant.example/help/promos"},
  {...generic,expiresAt:"2026-12-23"},
]) assert.equal(genericRule({...site,status:"denied"}, evidence).eligible, false);

// Shadow compares all attribution + terms, without changing input rows or
// incorrectly assuming raw site-shaped links prove approval.
const siteRow = {
  id: 1, store:{id:99,slug:"example-store"}, promocode:{code:record.code, group:"perfluence",
    bonusName:offer.bonusName, terms:offer.terms, expires:offer.couponExpiresAt, region:"RU",
    isFirstOrderOnly:true,isUniversal:false, minimumOrder:{value:1000,currency:"RUB"}},
  affiliate:{link, landingLink:link, ordText}, extraLinks:[],
};
const tgRow = {...siteRow,id:2,affiliate:{link:telegramLink,landingLink:telegramLink,ordText:ordText.replace(marker, telegramMarker)}};
const externalRow = {...siteRow,id:3,store:{id:8_000_001,slug:"external"},promocode:{...siteRow.promocode,group:"advcake"},
  affiliate:{link:"https://other.example/click?from=prfl.me",ordText:"Реклама"}};
const old = JSON.stringify([siteRow,tgRow,externalRow]);
const shadow = planWebsitePlacementShadow([tgRow, siteRow, externalRow,siteRow],resolve([record,newerTelegram]));
assert.deepEqual(shadow.findings.map(x=>x.action), ["replace-with-verified-site","review-safe-cutoff","unchanged-external","replace-with-verified-site"]);
assert.equal(shadow.findings[1].reason, "public-expiry-exceeds-verified-window");
assert.equal(shadow.findings[1].safeUntilExclusive, one([record]).safeUntilExclusive);
const short = {...record,offer:{...offer,couponExpiresAt:at(now+5)}};
const shortRow = {...siteRow,promocode:{...siteRow.promocode,expires:at(now+5)}};
assert.equal(planWebsitePlacementShadow([shortRow],resolve([short])).findings[0].action,"verified-site");
assert.equal(JSON.stringify([siteRow,tgRow,externalRow]), old);
const missing = planWebsitePlacementShadow([externalRow],resolve([record]));
assert.deepEqual(missing.missingVerifiedKeys,[websiteRegistryKey(99,record.code)]);
assert.equal(planWebsitePlacementShadow([tgRow],resolve([record,newer,revoked])).findings[0].action,"quarantine");
assert.equal(planWebsitePlacementShadow([tgRow],resolve([])).findings[0].reason,"telegram-link-on-website");
assert.equal(planWebsitePlacementShadow([siteRow],resolve([])).findings[0].action,"review-legacy-site");
assert.equal(planWebsitePlacementShadow([{...siteRow,promocode:{...siteRow.promocode,terms:"different"}}],resolve([record])).findings[0].action,"replace-with-verified-site");
assert.equal(planWebsitePlacementShadow([{...siteRow,affiliate:{...siteRow.affiliate,landingLink:telegramLink}}],resolve([])).findings[0].reason,"telegram-link-on-website");

// Any "Telegram-only" conclusion requires a separately inspected exact
// published TG report AND a documented current site report search.
const codeEvidence = {projectId:99,code:record.code,observedAt:at(),websiteAccount:site,telegramAccount:tg,
  globalPolicy:"allowed",websiteReportSearch:{projectId:99,accountId:siteId,channel:"website",
    code:record.code,status:"no-current-site-report",scope:"all-current-reports",checkedAt:at(),
    sourceProjectReportsUrl:"https://dash.perfluence.net/project/99/posts"},
  telegramReport:{accountId:tgId,channel:"telegram",status:"published",postId:"999",
    sourceReportUrl:"https://dash.perfluence.net/posts/update/999",observedAt:at(),
    affiliateUrl:telegramLink,erid:telegramMarker,ordText:ordText.replace(marker,telegramMarker)}};
assert.equal(buildPlacementChannelMatrix([tgRow],resolve([]),[],now)[0].attributionStatus,"telegram-link-status-unknown");
assert.equal(buildPlacementChannelMatrix([tgRow],resolve([]),[{...codeEvidence,websiteReportSearch:undefined,noCurrentWebsiteReportConfirmed:true}],now)[0].attributionStatus,"telegram-link-status-unknown");
const matrix=buildPlacementChannelMatrix([tgRow],resolve([]),[codeEvidence],now)[0];
assert.equal(matrix.attributionStatus,"telegram-only-code-confirmed");
assert.equal(matrix.websiteReport,"confirmed-absent");
assert.equal(matrix.telegramReport,"verified");
assert.equal(matrix.renderedAffiliate,"telegram");
assert.equal(matrix.projectRoute,"SITE_FIRST","Approved website account still has site-first routing, even if this code lacks a site report");
assert.equal(buildPlacementChannelMatrix([tgRow],resolve([record]),[codeEvidence],now)[0].attributionStatus,"review-verified-site-replacement");
const partial = {...codeEvidence,websiteReportSearch:undefined,publishedSiteReport:{accountId:siteId,channel:"website",
  status:"published",code:record.code,postId:"123",sourceReportUrl:"https://dash.perfluence.net/posts/update/123",
  observedAt:at(),reviewState:"terms-or-link-review-pending"}};
assert.equal(buildPlacementChannelMatrix([tgRow],resolve([]),[partial],now)[0].websiteReport,"published-site-record-confirmed");
assert.equal(buildPlacementChannelMatrix([tgRow],resolve([]),[partial],now)[0].attributionStatus,"published-site-record-terms-or-link-review-pending");
assert.equal(buildPlacementChannelMatrix([tgRow],resolve([]),[{...codeEvidence,publishedSiteReport:partial.publishedSiteReport}],now)[0].websiteReport,"unknown");
assert.equal(buildPlacementChannelMatrix([tgRow],resolve([]),[{...codeEvidence,websiteReportSearch:{...codeEvidence.websiteReportSearch,code:"another"}}],now)[0].attributionStatus,"telegram-link-status-unknown");
assert.equal(buildPlacementChannelMatrix([tgRow],resolve([]),[codeEvidence,{...codeEvidence,websiteReportSearch:undefined,noCurrentWebsiteReportConfirmed:true}],now)[0].attributionStatus,"telegram-link-status-unknown");
console.log("PASS: site-first publication, explicit TG-only, independent public code, registry ordering, tombstones, conflicts, dates, links, terms, shadow matrix and immutable external catalogue.");
