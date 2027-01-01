import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { buildVkCandidate, selectVkCandidates, vkFingerprint, vkDeliveryKey } from "../src/lib/vkEditorial.ts";
import { runVkEditorial, runVkScheduled, exactCardVisible } from "./vk-editorial-runner.mjs";
import { publicVkResult, allowPrivateVkPreview } from "./vk-public-output.mjs";

const now = Date.parse("2026-12-25T10:00:00+03:00");
const owner = "-123456789";
const coupon = {
  id: 501,
  store: { id: 43, name: "Пекарня", slug: "fixture-bakery", category: "Доставка еды", categorySlug: "dostavka-edy" },
  promocode: {
    id: 501, code: "BAKE500", bonusName: "500 ₽ при заказе от 2 000 ₽",
    terms: "Первый заказ от 2 000 ₽, одна активация. Москва.",
    expires: "2026-12-28T23:59:00+03:00", region: "Москва", isFirstOrderOnly: true, isBarcode: false,
  },
  affiliate: { link: "https://example.prfl.me/sites/abcdef?erid=2RanySITE", landingLink: "", ordText: "Реклама. ООО Пекарня, ИНН 1234567890. erid: 2RanySITE" },
};
function review(c = coupon, overrides = {}) {
  return {
    couponId: c.id, ownerId: owner, fingerprint: vkFingerprint(c),
    permissionSource: "https://example.test/verified-vk-permission", reviewedAt: new Date(now - 3600000).toISOString(),
    validUntil: new Date(now + 12 * 3600000).toISOString(),
    summary: "Первый заказ от 2 000 ₽, одна активация. Москва.",
    classification: "editorial", permissionKind: "public-shareable-code", format: "offer", ...overrides,
  };
}
const candidate = buildVkCandidate(coupon, review(), owner, now);
assert.ok(candidate);
assert.match(candidate.text, /500 ₽ при заказе от 2 000 ₽/);
assert.match(candidate.text, /Промокод: BAKE500/);
assert.match(candidate.text, /28 декабря 2026 г[.,]+(?: в)? 23:59 МСК/);
assert.match(candidate.text, /Первый заказ/);
assert.match(candidate.text, /Москва/);
assert.doesNotMatch(candidate.text, /example\.prfl\.me|2RanySITE|Реклама\./);
const url = new URL(candidate.url);
assert.equal(url.origin, "https://promofact.ru");
assert.equal(url.hash, "#coupon-501");
assert.equal(url.searchParams.get("utm_source"), "vk");
assert.equal(url.searchParams.get("utm_content"), "501");
const variant = buildVkCandidate(coupon, review(coupon, { format: "deadline" }), owner, now);
assert.notEqual(variant.text, candidate.text);
assert.match(variant.text, /^До /);
const ad = buildVkCandidate(coupon, review(coupon, {
  classification: "advertisement", permissionKind: "vk-ad-placement", vkErid: "2RanyVK123", vkLegalText: "Реклама. ООО Пекарня, ИНН 1234567890.",
  vkTextMarkingApproved: true,
}), owner, now);
assert.ok(ad);
assert.match(ad.text, /Реклама\. ООО Пекарня, ИНН 1234567890\. erid: 2RanyVK123/);
assert.doesNotMatch(ad.text, /2RanySITE|example\.prfl\.me/);
assert.equal(buildVkCandidate(coupon, review(coupon, { classification: "advertisement" }), owner, now), null);
assert.equal(buildVkCandidate(coupon, { ...ad.review, vkErid: "2RanySITE" }, owner, now), null);
assert.equal(buildVkCandidate(coupon, { ...ad.review, vkTextMarkingApproved: false }, owner, now), null);
assert.equal(buildVkCandidate(coupon, { ...ad.review, vkTextMarkingApproved: "false" }, owner, now), null);
assert.equal(buildVkCandidate(coupon, review(coupon, { permissionSource: "" }), owner, now), null);
assert.equal(buildVkCandidate(coupon, review(coupon, { ownerId: "-99" }), owner, now), null);
assert.equal(buildVkCandidate(coupon, review(coupon, { validUntil: new Date(now - 1).toISOString() }), owner, now), null);
assert.equal(buildVkCandidate(coupon, review(coupon, { reviewedAt: new Date(now - 25 * 3600000).toISOString() }), owner, now), null);
assert.equal(buildVkCandidate(coupon, review(coupon, { validUntil: new Date(now + 2 * 86400000).toISOString() }), owner, now), null);
assert.equal(buildVkCandidate(coupon, review(coupon, { summary: "Скидка. https://external.test/" }), owner, now), null);
for (const changes of [
  { promocode: { expires: null } },
  { promocode: { expires: "2027-02-31" } },
  { promocode: { expires: "2026-12-26T09:59:59+03:00" } },
  { promocode: { code: "NO_CODE" } },
  { promocode: { isBarcode: true } },
  { affiliate: { link: "https://example.prfl.me/smart_zakupka/abcdef?erid=2RanySITE" } },
  { store: { slug: "winlab" } },
  { store: { category: "Банки и финансы" } },
  { store: { slug: "plati-po-miru" } },
]) {
  const c = { ...coupon, ...Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, { ...coupon[k], ...v }])) };
  assert.equal(buildVkCandidate(c, review(c), owner, now), null, JSON.stringify(changes));
}
assert.equal(buildVkCandidate({ ...coupon, promocode: { ...coupon.promocode, terms: "Изменились условия" } }, review(), owner, now), null);
assert.equal(selectVkCandidates([coupon], [], owner, now).length, 0);
assert.equal(selectVkCandidates([coupon], [review(), review()], owner, now).length, 0);
assert.equal(selectVkCandidates([coupon, coupon], [review()], owner, now).length, 0);
const dup = { ...coupon, id: 502, promocode: { ...coupon.promocode, id: 502 } };
assert.equal(selectVkCandidates([coupon, dup], [review(), review(dup)], owner, now).length, 0);
assert.equal(vkDeliveryKey(coupon), vkDeliveryKey(dup), "IDs must not reset duplicate protection");
assert.equal(selectVkCandidates([coupon], [review()], owner, now, "another-store").length, 0);

const card = '<article class="card" id="coupon-501"><div>Пекарня</div><div>BA••••00</div><p>до 28 декабря</p><a href="' + coupon.affiliate.link.replace("&", "&amp;") + '">Условия</a><p>' + coupon.affiliate.ordText + '</p></article>';
assert.equal(exactCardVisible(card, coupon), true);
assert.equal(exactCardVisible('<script>' + JSON.stringify(card) + '</script>', coupon), false, "serialized hydration must not count");
assert.equal(exactCardVisible(card.replace("coupon-501", "coupon-502"), coupon), false);
assert.equal(exactCardVisible(card.replace("abcdef", "replaced"), coupon), false);
assert.equal(exactCardVisible(card.replace("2RanySITE</p>", "fake</p>"), coupon), false);
assert.equal(exactCardVisible(card + card, coupon), false);
assert.equal(exactCardVisible(card.replace("BA••••00", "ZZ••••99"), coupon), false);
assert.equal(exactCardVisible(card.replace("28 декабря", "27 декабря"), coupon), false);
assert.equal(exactCardVisible(card.replace("Пекарня</div>", "Уточните условия</div>"), coupon), false);
const protectedCoupon = { ...coupon, affiliate: { ...coupon.affiliate, link: "https://merchant.example/test" } };
assert.equal(exactCardVisible(card.replace(coupon.affiliate.link, "#coupon-501"), protectedCoupon), true);
assert.equal(exactCardVisible(card.replace(coupon.affiliate.link, "#coupon-501"), coupon), false);


const env = {
  VK_AUTOPUBLISH_ENABLED: "true", VK_OWNER_ID: owner, VK_USER_TOKEN: "mock-vk-token",
  NEXT_PUBLIC_SUPABASE_URL: "https://fixture.supabase.test", SUPABASE_SERVICE_ROLE_KEY: "mock-db-key",
};
const calls = [];
let reserved = false;
let catalogReads = 0;
let storeReads = 0;
let badFinal = false;
let missingCard = false;
let sendUncertain = false;
let finishBad = false;
let reserveAvailable = true;
let previewAvailable = true;
let malformedPreview = false;
const json = (obj, status = 200) => Response.json(obj, { status });
const mockFetch = async (target, init) => {
  const u = new URL(target);
  calls.push({ host: u.host, path: u.pathname, method: init?.method || "GET" });
  if (u.origin === "https://promofact.ru" && u.pathname === "/api/catalog") {
    catalogReads++;
    return json({ coupons: badFinal && catalogReads >= 2 ? [{ ...coupon, promocode: { ...coupon.promocode, terms: "Изменились" } }] : [coupon] });
  }
  if (u.origin === "https://promofact.ru" && u.pathname === "/store/fixture-bakery") {
    storeReads++;
    return new Response(missingCard ? "<html>empty</html>" : card);
  }
  if (u.pathname === "/rest/v1/rpc/preview_vk_editorial_delivery") {
    assert.equal(init?.method || "GET", "GET");
    assert.equal(u.searchParams.get("p_key"), candidate.deliveryKey);
    assert.equal(u.searchParams.get("p_store"), candidate.coupon.store.slug);
    assert.equal(init.headers.Authorization, "Bearer mock-db-key");
    return !previewAvailable ? json({}, 503) : malformedPreview ? json({ value: true }) : json(!reserved);
  }
  if (u.pathname === "/rest/v1/rpc/reserve_vk_editorial_delivery") {
    assert.equal(init.method, "POST");
    assert.equal(JSON.parse(init.body).p_key, candidate.deliveryKey);
    if (!reserveAvailable) return json({}, 503);
    if (reserved) return json(false);
    reserved = true;
    return json(true);
  }
  if (u.href === "https://api.vk.com/method/wall.post") {
    assert.equal(init.method, "POST");
    const payload = new URLSearchParams(init.body);
    assert.equal(payload.get("owner_id"), owner);
    assert.equal(payload.get("from_group"), "1");
    assert.equal(payload.get("guid"), candidate.deliveryKey);
    assert.equal(payload.get("message"), candidate.text);
    assert.equal(payload.get("attachments"), candidate.url);
    assert.equal(payload.get("access_token"), "mock-vk-token");
    if (sendUncertain) throw Error("simulated network uncertainty");
    return json({ response: { post_id: 17 } });
  }
  if (u.pathname === "/rest/v1/posting_deliveries") {
    assert.equal(init.method, "PATCH");
    assert.equal(u.searchParams.get("delivery_key"), "eq." + candidate.deliveryKey);
    const body = JSON.parse(init.body);
    assert.equal(body.status, "sent");
    assert.equal(body.message_id, 17);
    return finishBad ? json([], 503) : json([{ delivery_key: candidate.deliveryKey }]);
  }
  throw Error("unexpected request");
};
const run = opts => runVkEditorial({ reviews: [review()], env, fetchImpl: mockFetch, now: () => now, refreshReviews: async () => ({ reviews: [review()], informationReviews: [] }), ...opts });
const clear = () => { calls.length = 0; catalogReads = 0; storeReads = 0; };
assert.equal((await run({ reviews: [] })).status, "no-reviewed-offers");
assert.equal(calls.length, 0);
assert.equal((await run({ dryRun: false, env: { ...env, VK_AUTOPUBLISH_ENABLED: "false" } })).status, "disabled");
assert.equal(calls.length, 0);
const initialPreview = await run({ env: { ...env, VK_USER_TOKEN: "" } });
assert.equal(initialPreview.status, "preview");
assert.equal(initialPreview.historyChecked, true);
assert.equal(initialPreview.previews[0].slotAvailable, true);
assert.match(initialPreview.previews[0].pilotPermit, /^offer:501:[0-9a-f]{64}:[0-9a-f]{64}$/);
// Public repository log boundary, not a shallow key blacklist. Actual reviewed
// candidate contains a code, text, URL and permit; public output cannot.
const sanitizedPreview = publicVkResult(initialPreview);
assert.equal(sanitizedPreview.previews[0].id,501);
assert.equal(sanitizedPreview.previews[0].store,"fixture-bakery");
assert.equal(sanitizedPreview.previews[0].slotAvailable,true);
assert.equal(sanitizedPreview.previews[0].reviewSelector,initialPreview.previews[0].reviewSelector);
assert.doesNotMatch(JSON.stringify(sanitizedPreview),/BAKE500|2RanySITE|https?:|pilotPermit|"text"|"url"/);
assert.equal(allowPrivateVkPreview([],{}),false);
assert.equal(allowPrivateVkPreview(["--private-preview"],{}),true);
for(const publicEnv of [{GITHUB_ACTIONS:"true"},{CI:"true"},{VK_PUBLIC_OUTPUT:"1"}])assert.throws(()=>allowPrivateVkPreview(["--private-preview"],publicEnv),/forbidden/);
assert.equal(catalogReads, 1);
assert.equal(storeReads, 1);
assert.ok(calls.every(c => c.method === "GET"));
assert.equal(calls.filter(c => c.path === "/rest/v1/rpc/preview_vk_editorial_delivery").length, 1);
clear();
assert.equal((await run({ dryRun: false })).status, "posted");
assert.equal(catalogReads, 2);
assert.equal(storeReads, 2);
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 1);
clear();
assert.equal((await run({ dryRun: false })).status, "no-delivery-slot");
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 0);
clear(); reserved = false; badFinal = true;
assert.equal((await run({ dryRun: false })).status, "source-changed-after-reserve");
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 0);
assert.equal(reserved, true);
clear(); reserved = false; badFinal = false; missingCard = true;
assert.equal((await run({ dryRun: false })).status, "no-delivery-slot");
assert.equal(reserved, false);
clear(); missingCard = false; sendUncertain = true;
assert.equal((await run({ dryRun: false })).status, "send-uncertain");
assert.equal(reserved, true);
clear(); sendUncertain = false;
assert.equal((await run({ dryRun: false })).status, "no-delivery-slot");
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 0);
clear(); reserved = false; finishBad = true;
assert.equal((await run({ dryRun: false })).status, "posted-ledger-unconfirmed");
assert.equal(reserved, true);
clear(); reserved = false; finishBad = false; reserveAvailable = false;
await assert.rejects(run({ dryRun: false }), /reservation unavailable/);
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 0);
clear(); reserveAvailable = true;
await assert.rejects(run({ dryRun: false, env: { ...env, VK_USER_TOKEN: "" } }), /configuration missing/);
assert.equal(calls.length, 0);

// Independent own-site information lane: reviewed exact fixed copy, no branded
// offers or affiliate payload and same durable reservation/final check.
const { VK_INFORMATION, vkInfoFingerprint, selectVkInformation, vkInfoIdeas } = await import("../src/lib/vkInformation.ts");
const infoReview = item => ({
  id: item.id, ownerId: owner, fingerprint: vkInfoFingerprint(item),
  classification: "own-site-information", permissionSource: "https://example.test/own-community-review",
  reviewedAt: new Date(now - 3600000).toISOString(), validUntil: new Date(now + 3600000).toISOString(),
});
const infoReviews = VK_INFORMATION.map(infoReview);
assert.equal(selectVkInformation([], owner, now).length, 0);
assert.equal(selectVkInformation([{ ...infoReviews[0], fingerprint: "wrong" }], owner, now).length, 0);
assert.equal(selectVkInformation([{ ...infoReviews[0], ownerId: "-999" }], owner, now).length, 0);
const infoIdeas = vkInfoIdeas();
assert.equal(infoIdeas.length, 2);
assert.ok(infoIdeas.every(x => !/erid|prfl\.me|Промокод:/i.test(x.text) && x.url.startsWith("https://promofact.ru/")));
let infoReserved = false;
let infoSent = 0;
const infoCalls = [];
const infoFetch = async (target, init) => {
  const url = new URL(target);
  infoCalls.push([url.host, url.pathname, init?.method || "GET"]);
  if (url.origin === "https://promofact.ru") {
    const item = VK_INFORMATION.find(i => i.path === url.pathname);
    if (!item) throw new Error("Unexpected info path");
    return new Response("<h1>" + item.heading + "</h1>");
  }
  if (url.pathname === "/rest/v1/rpc/preview_vk_editorial_delivery") {
    assert.equal(init.method || "GET", "GET");
    const item = selectVkInformation(infoReviews, owner, now).find(c => url.searchParams.get("p_key") === c.deliveryKey);
    assert.ok(item);
    assert.equal(url.searchParams.get("p_store"), item.storeSlug);
    return json(!infoReserved);
  }
  if (url.pathname === "/rest/v1/rpc/reserve_vk_editorial_delivery") {
    const candidate = selectVkInformation(infoReviews, owner, now)[0];
    assert.equal(JSON.parse(init.body).p_key, candidate.deliveryKey);
    assert.equal(JSON.parse(init.body).p_store, "vk-information-calculator");
    if (infoReserved) return json(false);
    infoReserved = true;
    return json(true);
  }
  if (url.host === "api.vk.com") {
    infoSent++;
    const p = new URLSearchParams(init.body);
    assert.equal(p.get("message"), infoIdeas[0].text);
    assert.equal(p.get("attachments"), infoIdeas[0].url);
    return json({ response: { post_id: 29 } });
  }
  if (url.pathname === "/rest/v1/posting_deliveries") return json([{ delivery_key: selectVkInformation(infoReviews, owner, now)[0].deliveryKey }]);
  throw new Error("Unexpected info request");
};
const runInfo = opts => runVkEditorial({ reviews: [], informationReviews: infoReviews, env, fetchImpl: infoFetch, now: () => now, refreshReviews: async () => ({ reviews: [], informationReviews: infoReviews }), ...opts });
assert.equal((await runInfo()).previews.length, 2);
assert.ok(infoCalls.every(x => x[2] === "GET"));
assert.equal(infoCalls.filter(x => x[1] === "/rest/v1/rpc/preview_vk_editorial_delivery").length, 2);
assert.equal(infoSent, 0);
assert.equal((await runInfo({ dryRun: false })).status, "posted");
assert.equal(infoSent, 1);
assert.equal((await runInfo({ dryRun: false, store: "fixture-bakery" })).status, "no-reviewed-offers");
assert.equal(infoSent, 1);
infoReserved = false;
const infoPreview = (await runInfo()).previews[0];
assert.match(infoPreview.pilotPermit, /^information:calculator-percent-vs-fixed:[0-9a-f]{64}:[0-9a-f]{64}$/);
const manualInfo = opts => runInfo({ dryRun: false, manualReview: infoPreview.reviewSelector,
  env: { ...env, VK_AUTOPUBLISH_ENABLED: "false", VK_MANUAL_PILOT_PERMIT: infoPreview.pilotPermit }, ...opts });
assert.equal((await manualInfo()).status, "posted");
assert.equal(infoSent, 2);
assert.equal((await manualInfo()).status, "no-delivery-slot");
assert.equal(infoSent, 2);

// Durable queue is the only production input. Verify the actual scheduled
// entry point, no static fallback, and revocation between reserve and send.
const { loadVkReviewQueue, reviewIdentity, sameReview } = await import("./vk-reviewed-queue.mjs");
const { runVkReviewOperator } = await import("./vk-review-operator.mjs");
const row = (r = review(), kind = "offer") => ({
  owner_id: owner, kind, review_id: kind === "offer" ? String(r.couponId) : r.id,
  review: r, reviewed_at: r.reviewedAt, valid_until: r.validUntil, revoked_at: null,
});
let dbRows = [row()];
let unavailable = false;
let revokeOnReserve = false;
let revokeOnPreview = false;
let revokeBeforeReserve = false;
const dynamicFetch = async (target, init) => {
  const u = new URL(target);
  if (u.pathname === "/rest/v1/vk_reviewed_queue") {
    calls.push({ host: u.host, path: u.pathname, method: "GET" });
    assert.equal(u.searchParams.get("owner_id"), "eq." + owner);
    assert.equal(u.searchParams.get("revoked_at"), "is.null");
    assert.equal(u.searchParams.get("valid_until"), "gt." + new Date(now).toISOString());
    assert.equal(init.headers.Authorization, "Bearer mock-db-key");
    if (revokeBeforeReserve && calls.filter(c => c.path === u.pathname).length >= 2) dbRows = [];
    return unavailable ? json({}, 503) : json(dbRows);
  }
  const response = await mockFetch(target, init);
  if (revokeOnPreview && u.pathname === "/rest/v1/rpc/preview_vk_editorial_delivery") dbRows = [];
  if (revokeOnReserve && u.pathname === "/rest/v1/rpc/reserve_vk_editorial_delivery") dbRows = [];
  return response;
};
const dynamicRun = opts => runVkScheduled({ env, fetchImpl: dynamicFetch, now: () => now, ...opts });
clear(); reserved = false;
const actualPreview = await dynamicRun({ env: { ...env, VK_USER_TOKEN: "" } });
assert.equal(actualPreview.status, "preview");
assert.equal(actualPreview.historyChecked, true);
assert.equal(actualPreview.previews[0].slotAvailable, true);
assert.ok(calls.every(c => c.method === "GET"));
const { reviewSelector: exactReview, pilotPermit: manualPermit } = actualPreview.previews[0];
assert.equal((await dynamicRun({ exactReview })).previews.length, 1);
const pilotEnv = { ...env, VK_AUTOPUBLISH_ENABLED: "false", VK_MANUAL_PILOT_PERMIT: manualPermit };
const livePilot = (opts = {}) => dynamicRun({ dryRun: false, manualReview: exactReview, env: pilotEnv, ...opts });

// Cron remains off even when the exact manual permission is configured.
clear();
assert.equal((await dynamicRun({ dryRun: false, env: pilotEnv })).status, "disabled");
assert.equal(calls.length, 0);
assert.equal((await livePilot({ env: { ...env, VK_MANUAL_PILOT_PERMIT: "" } })).status, "pilot-not-authorized");
assert.equal(calls.length, 0, "an enabled schedule is NOT an exact manual permit");
assert.equal((await livePilot({ env: { ...pilotEnv, VK_MANUAL_PILOT_PERMIT: manualPermit + "a" } })).status, "pilot-not-authorized");
assert.equal(calls.length, 0);
assert.equal((await livePilot({ manualReview: "offer:502:" + "0".repeat(64) })).status, "pilot-not-authorized");
assert.equal(calls.length, 0);
await assert.rejects(livePilot({ manualReview: "" }), /Invalid exact pilot review selector/);
await assert.rejects(livePilot({ store: "fixture-bakery" }), /exclusive exact permit/);
await assert.rejects(livePilot({ dryRun: true }), /exclusive exact permit/);
await assert.rejects(dynamicRun({ dryRun: false, exactReview }), /preview-only/);
const wrongPayload = manualPermit.slice(0, -64) + "0".repeat(64);
assert.equal((await livePilot({ env: { ...pilotEnv, VK_MANUAL_PILOT_PERMIT: wrongPayload } })).status, "selected-review-not-eligible");
assert.ok(calls.every(c => c.method === "GET"));
clear();
assert.equal((await livePilot()).status, "posted");
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 1);
assert.equal(calls.filter(c => c.path === "/rest/v1/vk_reviewed_queue").length, 3);
clear();
assert.equal((await livePilot()).status, "no-delivery-slot");
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 0);
const blockedPreview = await dynamicRun({ exactReview });
assert.equal(blockedPreview.historyChecked, true);
assert.equal(blockedPreview.previews[0].slotAvailable, false, "pending/sent reservation visible in preview");
assert.equal(calls.filter(c => c.path === "/rest/v1/rpc/preview_vk_editorial_delivery").length, 1);
clear();
previewAvailable = false;
await assert.rejects(dynamicRun({ exactReview }), /preview ledger unavailable/);
assert.ok(calls.every(c => c.method === "GET"));
clear();
previewAvailable = true; malformedPreview = true;
await assert.rejects(dynamicRun({ exactReview }), /Invalid preview ledger response/);
assert.ok(calls.every(c => c.method === "GET"));
clear(); malformedPreview = false; reserved = false; sendUncertain = true;
assert.equal((await livePilot()).status, "send-uncertain");
clear(); sendUncertain = false;
assert.equal((await livePilot()).status, "no-delivery-slot");
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 0);

clear(); reserved = false;
dbRows = [];
assert.equal((await livePilot()).status, "selected-review-not-eligible", "revoked after preview, before manual run");
assert.ok(calls.every(c => c.method === "GET"));
clear(); dbRows = [row()]; revokeOnPreview = true;
assert.equal((await dynamicRun({ exactReview })).previews.length, 0, "revoked while previewing");
assert.ok(calls.every(c => c.method === "GET"));
clear(); dbRows = [row()]; revokeOnPreview = false; revokeBeforeReserve = true;
assert.equal((await livePilot()).status, "no-delivery-slot", "review revoked before reservation");
assert.equal(reserved, false);
assert.ok(calls.every(c => c.method === "GET"));
clear(); revokeBeforeReserve = false;
dbRows = [row(review(coupon, { summary: "Новое доказательство той же акции.", reviewedAt: new Date(now - 1000).toISOString() })), row(infoReviews[0], "information")];
assert.equal((await livePilot()).status, "selected-review-not-eligible", "old exact revision cannot fall back to another reviewed post");
assert.ok(calls.every(c => c.method === "GET"));
assert.equal((await dynamicRun({ exactReview })).status, "selected-review-not-eligible");
clear(); dbRows = [row(), row(infoReviews[0], "information")]; revokeOnReserve = true;
assert.equal((await livePilot()).status, "review-revoked-or-replaced-after-reserve");
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 0);
clear(); reserved = false; revokeOnReserve = false; dbRows = [row()];
clear(); reserved = false;
assert.equal((await dynamicRun({ dryRun: false })).status, "posted");
assert.equal(calls.filter(c => c.path === "/rest/v1/vk_reviewed_queue").length, 3, "initial, pre-reservation and final review checks");
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 1);
clear(); reserved = false; revokeOnReserve = true;
assert.equal((await dynamicRun({ dryRun: false })).status, "review-revoked-or-replaced-after-reserve");
assert.equal(calls.filter(c => c.host === "api.vk.com").length, 0);
assert.equal(reserved, true);
clear(); reserved = false; revokeOnReserve = false;
assert.equal((await dynamicRun({ dryRun: false })).status, "no-reviewed-offers");
assert.ok(calls.every(c => c.method === "GET"));
clear(); unavailable = true;
await assert.rejects(dynamicRun({ dryRun: false }), /queue unavailable/);
assert.ok(calls.every(c => c.method === "GET"));
clear(); unavailable = false; dbRows = [row()];
assert.equal((await dynamicRun({ env: { ...env, SUPABASE_SERVICE_ROLE_KEY: "" } })).status, "review-queue-not-configured");
await assert.rejects(dynamicRun({ dryRun: false, env: { ...env, SUPABASE_SERVICE_ROLE_KEY: "" } }), /queue not configured/);
assert.equal(calls.length, 0);
await assert.rejects(run({ dryRun: false, refreshReviews: undefined }), /Durable review source required/);
assert.equal(calls.length, 0);
const load = () => loadVkReviewQueue({ ownerId: owner, env, fetchImpl: dynamicFetch, now });
dbRows = [row(), row()];
await assert.rejects(load(), /Duplicate review queue identity/);
dbRows = [{ ...row(), owner_id: "-999" }];
await assert.rejects(load(), /Invalid review queue row/);
dbRows = [row(review(coupon, { validUntil: new Date(now - 1).toISOString() }))];
assert.equal((await load()).reviews.length, 0, "expired evidence response is ignored");
dbRows = [row()];
assert.equal((await load()).reviews.length, 1);
assert.ok(sameReview(review(), Object.fromEntries(Object.entries(review()).reverse())), "JSONB key ordering is irrelevant");
assert.equal(sameReview(review(), review(coupon, { summary: "Изменили" })), false);
assert.equal(reviewIdentity("offer", review(coupon, { permissionSource: "https://example.test/permission?access_token=SENSITIVE" })), null);
assert.equal(reviewIdentity("offer", { ...review(), unexpected: "secret" }), null);

// Operator never receives a wall.post code path and uses no delivery reservation.
// All writes are explicit --apply; the exact public card must still exist.
const opCalls = [];
let upsertConflict = false;
const operatorFetch = async (target, init) => {
  const u = new URL(target);
  opCalls.push({ host: u.host, path: u.pathname, method: init.method || "GET" });
  if (u.pathname === "/rest/v1/rpc/upsert_vk_review") {
    const body = JSON.parse(init.body);
    assert.equal(body.p_owner_id, owner);
    assert.equal(body.p_review_id, "501");
    assert.deepEqual(body.p_review, review());
    return json(!upsertConflict);
  }
  if (u.pathname === "/rest/v1/rpc/revoke_vk_review") {
    const body = JSON.parse(init.body);
    assert.equal(body.p_review_id, "501");
    assert.equal(body.p_expected_reviewed_at, review().reviewedAt);
    return json(true);
  }
  return dynamicFetch(target, init);
};
const op = opts => runVkReviewOperator({ env, fetchImpl: operatorFetch, now: () => now, kind: "offer", ...opts });
const unapprovedInspection=await op({ operation: "inspect", input: { couponId: 501 } });
assert.equal(unapprovedInspection.fingerprint,vkFingerprint(coupon));
assert.equal(unapprovedInspection.facts.code,"BAKE500");
const publicInspection=publicVkResult(unapprovedInspection);
assert.deepEqual(publicInspection.facts,{slug:"fixture-bakery"});
assert.doesNotMatch(JSON.stringify(publicInspection),/BAKE500|2RanySITE|https?:|"code"|"terms"|"bonus"/);
const restrictedResult=publicVkResult({status:"unapproved-offer-facts",sent:0, id:501, fingerprint:vkFingerprint(coupon),
  facts:{slug:"fixture-bakery",code:"SITE_ONLY_SECRET",terms:"ERIDOTHER",bonus:"https://private.example/ref"},
  previews:[{id:501,store:"fixture-bakery",text:"SITE_ONLY_SECRET ERIDOTHER",url:"https://private.example/",pilotPermit:"PRIVATE_PERMIT",permissionSource:"https://private.example/ref"}],
  unexpected:{code:"SITE_ONLY_SECRET"}});
assert.doesNotMatch(JSON.stringify(restrictedResult),/SITE_ONLY_SECRET|ERIDOTHER|private\.example|PRIVATE_PERMIT|unexpected/);
await assert.rejects(op({ operation:"upsert",input:review(),apply:true, env:{...env,GITHUB_ACTIONS:"true"} }),/read-only/);
await assert.rejects(op({ operation:"revoke",input:{id:"501",expectedReviewedAt:review().reviewedAt},env:{...env,VK_PUBLIC_OUTPUT:"1"} }),/read-only/);
assert.equal((await op({ operation: "list" })).queue.length, 1);
assert.equal((await op({ operation: "list" })).queue[0].reviewSelector, exactReview);
assert.equal((await op({ operation: "upsert", input: review() })).status, "review-preview");
assert.ok(opCalls.every(c => c.method === "GET"));
assert.equal((await op({ operation: "upsert", input: review(), apply: true })).status, "review-stored");
assert.equal(opCalls.filter(c => c.path === "/rest/v1/rpc/upsert_vk_review").length, 1);
await assert.rejects(op({ operation: "upsert", input: review(coupon, { fingerprint: "0".repeat(64) }), apply: true }), /invalid/);
assert.equal(opCalls.filter(c => c.path === "/rest/v1/rpc/upsert_vk_review").length, 1);
upsertConflict = true;
assert.equal((await op({ operation: "upsert", input: review(), apply: true })).status, "review-not-stored-conflict");
assert.equal((await op({ operation: "revoke", input: { id: "501", expectedReviewedAt: review().reviewedAt } })).status, "revoke-preview");
assert.equal(opCalls.filter(c => c.path === "/rest/v1/rpc/revoke_vk_review").length, 0);
assert.equal((await op({ operation: "revoke", input: { id: "501", expectedReviewedAt: review().reviewedAt }, apply: true })).status, "review-revoked");
assert.ok(opCalls.every(c => c.host !== "api.vk.com" && c.path !== "/rest/v1/rpc/reserve_vk_editorial_delivery"));
assert.ok(opCalls.every(c => c.method === "GET" || ["/rest/v1/rpc/revoke_vk_review", "/rest/v1/rpc/upsert_vk_review"].includes(c.path)));
assert.equal(fs.readFileSync("src/data/vk-reviewed-offers.json","utf8").trim(),"[]");
assert.equal(fs.readFileSync("src/data/vk-reviewed-information.json","utf8").trim(),"[]");

// Legacy generation is incapable of wall writes; source checks guard both old
// TG crosspost call sites and removed API path.
const old = await import("./vk-crossposter.mjs");
assert.deepEqual(await old.postToVk({ code: "UNREVIEWED" }), { ok: false, skipped: true, reason: "legacy-crossposting-disabled" });
assert.doesNotMatch(fs.readFileSync("scripts/pipeline-orchestrator.mjs", "utf8"), /postToVk\(/);
assert.doesNotMatch(fs.readFileSync("src/lib/vk.ts", "utf8"), /wall\.post/);
const route = await import("../src/app/api/vk/post/route.ts");
const prevSecret = process.env.VK_POSTING_SECRET;
try {
  process.env.VK_POSTING_SECRET = "test-dedicated-secret";
  const req = (secret, query = "") => new Request("https://promofact.ru/api/vk/post" + query, {
    method: "POST", headers: { authorization: "Bearer " + secret },
  });
  assert.equal((await route.POST(req("other-secret"))).status, 401);
  assert.equal((await route.POST(req("test-dedicated-secret"))).status, 410);
  const preview = await route.POST(req("test-dedicated-secret", "?dryRun=true"));
  assert.deepEqual(await preview.json(), { dryRun: true, previews: [], status: "use-private-vk-workflow" });
} finally {
  if (prevSecret === undefined) delete process.env.VK_POSTING_SECRET;
  else process.env.VK_POSTING_SECRET = prevSecret;
}
// Exercise the real workflow shell dispatcher with a fake node function.
// The scheduled branch cannot accept a manually supplied permit or store,
// and manual live never uses --publish even when the cron variable is true.
const workflow = fs.readFileSync(".github/workflows/vk-post.yml", "utf8").replace(/\r\n/g, "\n");
const command = workflow.split("        run: |\n").at(-1).split("\n").map(line => line.slice(10)).join("\n");
const dispatch = (event, dry, review = "", store = "") => {
  const result = spawnSync("bash", ["-ec", 'node() { printf "%s\\n" "$@"; };\n' + command], {
    encoding: "utf8", env: { ...process.env, EVENT_NAME: event, DRY_RUN: dry, REVIEW: review, STORE: store,
      VK_AUTOPUBLISH_ENABLED: "true" },
  });
  assert.ifError(result.error);
  return { code: result.status, args: result.stdout.trim().split("\n").filter(x => x.startsWith("--")).slice(1) };
};
assert.deepEqual(dispatch("schedule", "false", exactReview, "fixture-bakery"), { code: 0, args: ["--publish"] });
assert.deepEqual(dispatch("workflow_dispatch", "true", exactReview), { code: 0, args: ["--dry-run", "--review="+exactReview] });
assert.deepEqual(dispatch("workflow_dispatch", "false", exactReview), { code: 0, args: ["--pilot="+exactReview] });
assert.equal(dispatch("workflow_dispatch", "false").code, 1);
assert.equal(dispatch("workflow_dispatch", "false", exactReview, "fixture-bakery").code, 1);
assert.equal(dispatch("untrusted_event", "false", exactReview).code, 1);
const reviewWorkflow=fs.readFileSync(".github/workflows/vk-review.yml","utf8");
assert.doesNotMatch(reviewWorkflow,/inputs\.payload|--apply|--private-preview|^\s*-\s*(upsert|revoke)\s*$/m);
assert.match(reviewWorkflow,/VK_PUBLIC_OUTPUT:\s*'1'/);
assert.match(workflow,/VK_PUBLIC_OUTPUT:\s*'1'/);
const childEnv={PATH:process.env.PATH||"",SystemRoot:process.env.SystemRoot||"",GITHUB_ACTIONS:"true",VK_PUBLIC_OUTPUT:"1"};
const child=(...args)=>spawnSync(process.execPath,["--no-warnings","--loader","./scripts/ts-loader.mjs","scripts/vk-editorial-runner.mjs",...args],{env:childEnv,encoding:"utf8"});
const childPublic=child("--ideas");
assert.equal(childPublic.status,0); assert.doesNotMatch(childPublic.stdout,/https?:|"text"|"url"/);assert.match(childPublic.stdout,/calculator-percent-vs-fixed/);
const childDenied=child("--ideas","--private-preview");
assert.equal(childDenied.status,1);assert.equal(childDenied.stdout,"");assert.match(childDenied.stderr,/run stopped/);assert.doesNotMatch(childDenied.stderr,/https?:|token=/);
console.log("VK editorial: exact destination/permission/fingerprint/expiry/marking, public card proof, read-only ledger preview, isolated exact pilot, duplicate/uncertain delivery, legacy bypass, PASS");
