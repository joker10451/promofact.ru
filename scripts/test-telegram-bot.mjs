import assert from "node:assert/strict";
import { telegramBotLink, SITE_URL } from "../src/lib/site.ts";
import { sendCustomPostToTelegram, sendCouponToTelegram } from "../src/lib/telegram.ts";
import { isSberDevicesTelegramRestricted, mentionsRestrictedTelegramSberDevices, SBERDEVICES_TELEGRAM_RESTRICTED_FROM } from "../src/lib/telegramPublicationPolicy.mjs";
import { isProjectAllowed, WEBSITE_ACCOUNT_ID, TELEGRAM_ACCOUNT_ID } from "../src/lib/perfluenceAutopilot.ts";
import { GET as telegramGet, POST as telegramPost } from "../src/app/api/telegram/post/route.ts";
import {
  buildStoreReplyPayload,
  buildRepeatDigestPayload,
  dispatchBotWebhookResult,
  canUseDirectTelegramAffiliateLink,
  findMatchingStoresForBot,
  isBotWebhookAuthorized,
  parseBotStartParam,
  processTelegramBotUpdate,
  resolvePublicBotToken,
} from "../src/lib/telegramBot.ts";
import { POST as botWebhookPost, GET as botWebhookGet } from "../src/app/api/telegram/bot/route.ts";
import {
  buildArticleCandidates,
  buildDigestCandidates,
  canAutoPostNow,
  canPostFinanceNow,
  fitCaption,
  getTgBotLink,
  isFinanceHistoryEntry,
  selectHybridTrack,
  truncateAtWord,
  visibleTelegramLength,
} from "./hybrid-post-sources.mjs";
import { buildBannerHtml } from "./banner-generator.mjs";
import { sendTelegramPost } from "./pipeline-orchestrator.mjs";
import { getProxyUrl } from "./http-client.mjs";

// Historical compatibility cases model pre-global-cutoff behavior; explicit boundary cases override this clock.
Date.now = () => Date.parse("2026-12-25T13:00:00+03:00");

// 1. Deeplink & URL helpers
assert.equal(
  telegramBotLink("repeat_yandeks-lavka").startsWith("https://t.me/"),
  true,
);
assert.equal(
  telegramBotLink("repeat_yandeks-lavka").endsWith("?start=repeat_yandeks-lavka"),
  true,
);
assert.equal(telegramBotLink("bad chars! @#"), `https://t.me/${telegramBotLink().split("t.me/")[1]}?start=bad_chars`);

assert.deepEqual(parseBotStartParam(""), { kind: "welcome", source: "organic" });
assert.deepEqual(parseBotStartParam("repeat_yandeks-lavka"), {
  kind: "repeat_store",
  storeSlug: "yandeks-lavka",
  source: "site_repeat_yandeks-lavka",
});
assert.deepEqual(parseBotStartParam("store_samokat"), {
  kind: "store",
  storeSlug: "samokat",
  source: "site_store_samokat",
});
assert.deepEqual(parseBotStartParam("src_dzen_statya"), {
  kind: "welcome",
  source: "dzen_statya",
});

// 2. Webhook secret authorization & token precedence (VPS shadowing guard)
const oldSecret = process.env.TELEGRAM_BOT_WEBHOOK_SECRET;
const oldPublicTok = process.env.TELEGRAM_PUBLIC_BOT_TOKEN;
const oldDeployedTok = process.env.TELEGRAM_BOT_TOKEN_DEPLOYED;
const oldRawTok = process.env.TELEGRAM_BOT_TOKEN;

delete process.env.TELEGRAM_PUBLIC_BOT_TOKEN;
process.env.TELEGRAM_BOT_TOKEN = "stale-systemd-token";
process.env.TELEGRAM_BOT_TOKEN_DEPLOYED = "fresh-deployed-token";
assert.equal(resolvePublicBotToken(), "fresh-deployed-token");
process.env.TELEGRAM_PUBLIC_BOT_TOKEN = "public-bot-token";
assert.equal(resolvePublicBotToken(), "public-bot-token");

if (oldPublicTok === undefined) delete process.env.TELEGRAM_PUBLIC_BOT_TOKEN; else process.env.TELEGRAM_PUBLIC_BOT_TOKEN = oldPublicTok;
if (oldDeployedTok === undefined) delete process.env.TELEGRAM_BOT_TOKEN_DEPLOYED; else process.env.TELEGRAM_BOT_TOKEN_DEPLOYED = oldDeployedTok;
if (oldRawTok === undefined) delete process.env.TELEGRAM_BOT_TOKEN; else process.env.TELEGRAM_BOT_TOKEN = oldRawTok;

process.env.TELEGRAM_BOT_WEBHOOK_SECRET = "tg-webhook-secret-test";
try {
  assert.equal(isBotWebhookAuthorized(null), false);
  assert.equal(isBotWebhookAuthorized(""), false);
  assert.equal(isBotWebhookAuthorized("wrong-secret"), false);
  assert.equal(isBotWebhookAuthorized("tg-webhook-secret-test"), true);

  const getRes = await botWebhookGet();
  assert.equal(getRes.status, 200);

  const unauthRes = await botWebhookPost(
    new Request(`${SITE_URL}/api/telegram/bot`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ update_id: 1 }),
    }),
  );
  assert.equal(unauthRes.status, 401);

  const okNoopRes = await botWebhookPost(
    new Request(`${SITE_URL}/api/telegram/bot`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-telegram-bot-api-secret-token": "tg-webhook-secret-test",
      },
      body: JSON.stringify({ update_id: 2 }),
    }),
  );
  // 200 if token exists in env or 503 if not configured locally — never 401
  assert.ok(okNoopRes.status === 200 || okNoopRes.status === 503);
} finally {
  if (oldSecret === undefined) delete process.env.TELEGRAM_BOT_WEBHOOK_SECRET;
  else process.env.TELEGRAM_BOT_WEBHOOK_SECRET = oldSecret;
}

// 3. Perfluence attribution compliance & store search
const siteLavkaCoupon = {
  id: 17494255,
  promocode: {
    id: 17494255,
    code: "50SUP424",
    bonusName: "Скидка 50% от 700 ₽ на первый заказ",
    terms: null,
    expires: "2026-12-31T23:59:00+03:00",
    isHit: true,
    isUniversal: false,
    isFirstOrderOnly: true,
    customerTypeLabel: "1-й заказ",
    region: "RU",
    isBarcode: false,
    barcodeImage: null,
    group: null,
  },
  store: {
    id: 354,
    name: "Яндекс Лавка",
    slug: "yandeks-lavka",
    logo: "/media/p/lavka.png",
    category: "Доставка продуктов",
    categorySlug: "dostavka-produktov",
    about: "",
    conditions: "",
    site: "https://lavka.yandex/",
    activeBloggers: 8804,
  },
  affiliate: {
    link: "https://yalavka.prfl.me/sites/iu5spc?erid=2RanyoLYDPJ",
    landingLink: "https://yalavka.prfl.me/sites/iu5spc?erid=2RanyoLYDPJ",
    ordMarker: "2RanyoLYDPJ",
    ordText: "Реклама. ООО Яндекс.Лавка",
  },
  extraLinks: [],
};

const pampaduCoupon = {
  ...siteLavkaCoupon,
  id: 9001,
  promocode: {
    ...siteLavkaCoupon.promocode,
    id: 9001,
    code: "OTP120DAYS",
    bonusName: "Кредитная карта ОТП Банк",
    isFirstOrderOnly: false,
    customerTypeLabel: "Для всех пользователей",
    group: "pampadu",
  },
  store: {
    ...siteLavkaCoupon.store,
    id: 4700,
    name: "ОТП Банк",
    slug: "otp-bank",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  affiliate: {
    link: "https://trk.ppdu.ru/click?uid=263585&erid=2SDnje123",
    landingLink: "https://trk.ppdu.ru/click?uid=263585&erid=2SDnje123",
    ordMarker: "2SDnje123",
    ordText: "Реклама. ОТП Банк",
  },
};

assert.equal(
  canUseDirectTelegramAffiliateLink(siteLavkaCoupon),
  false,
  "Website /sites/ Perfluence links must never be sent directly in Telegram bot",
);
assert.equal(canUseDirectTelegramAffiliateLink(pampaduCoupon), true);

const lavkaStore = {
  ...siteLavkaCoupon.store,
  coupons: [siteLavkaCoupon],
};
const bankStore = {
  ...pampaduCoupon.store,
  coupons: [pampaduCoupon],
};

const card = buildStoreReplyPayload(lavkaStore, { preferRepeat: true });
assert.ok(
  card.buttons.flat().some((b) => b.web_app?.url?.includes("/store/yandeks-lavka")),
  "Store reply must include Mini App web_app button",
);
assert.equal(
  JSON.stringify(card).includes("/sites/"),
  false,
  "Store reply must not leak website /sites/ Perfluence URL into bot buttons/text",
);

assert.equal(findMatchingStoresForBot("повтор лавка", [lavkaStore, bankStore])[0]?.slug, "yandeks-lavka");

// 4. 2-step subscription gate end-to-end
const tracked = [];
const subs = [];
let memberStatus = false;

const deps = {
  getStoresFn: async () => [lavkaStore, bankStore],
  getCouponsFn: async () => [siteLavkaCoupon, pampaduCoupon],
  checkMembershipFn: async () => ({ isMember: memberStatus, checked: true }),
  trackUserFn: async (u, source) => { tracked.push({ id: u.id, source }); },
  subscribeStoreFn: async (uid, slug) => { subs.push({ uid, slug }); return { ok: true, persisted: true }; },
  unsubscribeStoreFn: async () => ({ ok: true, persisted: true }),
  listSubscriptionsFn: async (uid) => subs.filter((s) => s.uid === uid).map((s) => s.slug),
};

const startRes = await processTelegramBotUpdate({
  message: {
    message_id: 1,
    chat: { id: 1001, type: "private" },
    from: { id: 1001, username: "alice", first_name: "Alice" },
    text: "/start repeat_yandeks-lavka",
  },
}, deps);
assert.ok(startRes?.reply?.buttons.flat().some((b) => b.callback_data === "sub:yandeks-lavka"));
assert.equal(tracked[0]?.source, "site_repeat_yandeks-lavka");

const gateBlocked = await processTelegramBotUpdate({
  callback_query: {
    id: "cq1",
    from: { id: 1001, username: "alice" },
    message: { message_id: 2, chat: { id: 1001, type: "private" } },
    data: "sub:yandeks-lavka",
  },
}, deps);
assert.ok(gateBlocked?.reply?.buttons.flat().some((b) => b.callback_data === "verify:sub:yandeks-lavka"));
assert.equal(subs.length, 0, "Non-member must not be subscribed before joining @smart_zakupka");

memberStatus = true;
const gateVerified = await processTelegramBotUpdate({
  callback_query: {
    id: "cq2",
    from: { id: 1001, username: "alice" },
    message: { message_id: 2, chat: { id: 1001, type: "private" } },
    data: "verify:sub:yandeks-lavka",
  },
}, deps);
assert.equal(subs.length, 1);
assert.deepEqual(subs[0], { uid: 1001, slug: "yandeks-lavka" });
assert.ok(gateVerified?.reply?.text.includes("Подписка"));

// 5. Antispam cadence gate & digest track in hybrid-post-sources.mjs
const nowMs = Date.parse("2026-11-25T15:30:00Z"); // 18:30 MSK
const cooldownBlocked = canAutoPostNow(
  [{ date: "2026-11-25T14:00:00Z" }],
  { nowMs },
);
assert.equal(cooldownBlocked.allowed, false, "Must block post within 12h cooldown");

const dailyLimitBlocked = canAutoPostNow(
  [
    { date: "2026-11-25T02:00:00Z" },
  ],
  { nowMs },
);
assert.equal(dailyLimitBlocked.allowed, false, "Must enforce max 1 normal post per MSK day");

const forcedOverride = canAutoPostNow([{ date: "2026-11-25T15:20:00Z" }], { nowMs, force: true });
assert.equal(forcedOverride.allowed, true);

const nightBlocked = canAutoPostNow([], { nowMs: Date.parse("2026-12-04T22:44:00Z") }); // 01:44 MSK
assert.equal(nightBlocked.allowed, false, "Quiet hours must block 01:44 MSK autoposting");
assert.equal(canAutoPostNow([], { nowMs: Date.parse("2026-12-05T05:59:00Z") }).allowed, false, "Quiet hours must block 08:59 MSK");
assert.equal(canAutoPostNow([], { nowMs: Date.parse("2026-12-05T06:00:00Z") }).allowed, true, "09:00 MSK must allow autoposting");
assert.equal(canAutoPostNow([], { nowMs: Date.parse("2026-12-04T19:00:00Z") }).allowed, false, "22:00 MSK must enter quiet hours");
assert.equal(canAutoPostNow([], { nowMs: Date.parse("2026-12-04T22:44:00Z"), force: true }).allowed, true, "--force must bypass quiet hours manually");

assert.equal(
  isFinanceHistoryEntry({
    store: "rko-dlya-ip-i-ooo-besplatnoe-obsluzhivanie-2026",
    url: "https://promofact.ru/sovety/rko-dlya-ip-i-ooo-besplatnoe-obsluzhivanie-2026",
  }),
  true,
  "Finance articles must be recognized as finance theme",
);
assert.equal(
  isFinanceHistoryEntry({ store: "cozy-home", url: "https://promofact.ru/store/cozy-home" }),
  false,
);
assert.equal(
  canPostFinanceNow(
    [
      { date: "2026-12-03T17:30:00Z", store: "tochka", sourceType: "pampadu" },
      { date: "2026-12-04T10:00:00Z", store: "cozy-home", sourceType: "perfluence" },
    ],
    { nowMs: Date.parse("2026-12-05T12:00:00Z") },
  ).allowed,
  false,
  "Finance quota must require at least 3 non-finance posts after a bank post",
);
assert.equal(
  canPostFinanceNow(
    [
      { date: "2026-12-02T12:00:00Z", store: "vtb", sourceType: "pampadu" },
      { date: "2026-12-03T10:00:00Z", store: "cozy-home", sourceType: "perfluence" },
      { date: "2026-12-03T16:00:00Z", store: "farfor", sourceType: "perfluence" },
      { date: "2026-12-04T12:00:00Z", store: "digest-food-basket", sourceType: "digest" },
    ],
    { nowMs: Date.parse("2026-12-05T12:00:00Z") },
  ).allowed,
  true,
  "Finance post allowed once >=3 non-finance posts and >=48h elapsed",
);

const retailOnlyArticles = buildArticleCandidates([], nowMs, { includeFinance: false });
assert.equal(
  retailOnlyArticles.some((a) => isFinanceHistoryEntry({ store: a.storeSlug, url: a.url, storeName: a.storeName })),
  false,
  "includeFinance=false must filter out bank/RKO/card articles",
);

const digests = buildDigestCandidates([], nowMs);
assert.ok(digests.length >= 3 && digests[0].bannerSpec && digests[0].postMode === "photo");
assert.equal(digests[0].bannerSpec.mode, "editorial");
assert.ok(!digests[0].bannerSpec.storeName.includes("ДАЙДЖЕСТ ПРОМОФАКТ"));
const editorialHtml = buildBannerHtml(digests[0].bannerSpec);
assert.ok(!editorialHtml.includes("Ваш промокод"), "Editorial digest banner must not render fake promocode ticket");
assert.ok(!editorialHtml.includes("Нажми на код"), "Editorial digest banner must not ask to copy fake code");
assert.ok(editorialHtml.includes(digests[0].bannerSpec.ctaPill));
const promoHtml = buildBannerHtml({ storeName: "Яндекс Лавка", code: "PROMO15", bonus: "Скидка 15%" });
assert.ok(promoHtml.includes("Ваш промокод:") && promoHtml.includes("PROMO15"));
assert.ok(digests[0].buttons.flat().some((b) => b.url.includes(getTgBotLink().split("?")[0])));
assert.equal(
  selectHybridTrack({
    mode: "auto",
    hasPerfluenceCandidate: false,
    hasUrgentFlashDeal: false,
    hasPampaduCandidate: true,
    hasArticleCandidate: true,
    hasDigestCandidate: true,
    history: [
      { date: "2026-11-24T10:00:00Z", store: "vtb", sourceType: "pampadu" },
      { date: "2026-11-25T10:00:00Z", store: "perfluence-test", url: "https://example.com" },
    ],
    nowDate: new Date(nowMs),
  }),
  "article",
  "Without Perfluence, retail article/digest must take priority over bank Pampadu when finance quota is blocked",
);
assert.equal(
  selectHybridTrack({
    mode: "auto",
    hasPerfluenceCandidate: false,
    hasUrgentFlashDeal: false,
    hasPampaduCandidate: true,
    hasArticleCandidate: false,
    hasDigestCandidate: true,
    history: [{ date: "2026-11-25T10:00:00Z", store: "vtb", sourceType: "pampadu" }],
    nowDate: new Date(nowMs),
  }),
  "digest",
  "Right after a bank post, fallback must prefer retail digest over repeating bank Pampadu",
);

// 6. Guard against bogus "Золотое Яблоко / smart_zakupka/6" admin report when sending alerts directly to TELEGRAM_ADMIN_CHAT_ID
const sentPayloads = [];
const prevFetch = globalThis.fetch;
const prevAdminId = process.env.TELEGRAM_ADMIN_CHAT_ID;
const prevChanId = process.env.TELEGRAM_CHANNEL_ID;
process.env.TELEGRAM_ADMIN_CHAT_ID = "6141363106";
process.env.TELEGRAM_CHANNEL_ID = "@smart_zakupka";
globalThis.fetch = async (_url, init) => {
  if (init?.body) sentPayloads.push(JSON.parse(String(init.body)));
  return new Response(JSON.stringify({ ok: true, result: { message_id: 6 } }), { status: 200 });
};
try {
  await sendCustomPostToTelegram(
    { text: "Radar alert" },
    undefined,
    { botToken: "tok", channelId: "6141363106" },
  );
  assert.equal(
    sentPayloads.length,
    1,
    "Sending alert to TELEGRAM_ADMIN_CHAT_ID must NOT emit a secondary Perfluence channel report",
  );

  sentPayloads.length = 0;
  await sendCustomPostToTelegram(
    { text: "Channel promo post" },
    { storeId: 1707, storeName: "Золотое Яблоко", promoCodes: ["PERF"] },
    { botToken: "tok", channelId: "@smart_zakupka" },
  );
  assert.equal(sentPayloads.length, 2, "Real channel post must still notify admin with link");
  assert.ok(sentPayloads[1].text.includes("https://t.me/smart_zakupka/6"));
} finally {
  globalThis.fetch = prevFetch;
  if (prevAdminId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
  else process.env.TELEGRAM_ADMIN_CHAT_ID = prevAdminId;
  if (prevChanId === undefined) delete process.env.TELEGRAM_CHANNEL_ID;
  else process.env.TELEGRAM_CHANNEL_ID = prevChanId;
}

// 7. Word-boundary truncation and Telegram caption visible-length accounting
const p70 = truncateAtWord(
  "Скидка 500 ₽ на первый заказ от 1200 ₽ в приложении Перекрёсток Доставка",
  70,
);
assert.ok(!p70.includes("Достав…"), `Must not slice mid-word: ${p70}`);
assert.ok(p70.length <= 70 && p70.endsWith("…"));
assert.equal(
  truncateAtWord("Скидка 500 ₽ на первый заказ от 1200 ₽ в приложении Перекрёсток Доставка", 115),
  "Скидка 500 ₽ на первый заказ от 1200 ₽ в приложении Перекрёсток Доставка",
);

const longHtmlFooter = [
  `👉 <a href="https://dash.perfluence.net/some/very/long/affiliate/tracking/url?utm_source=telegram&utm_medium=social&utm_campaign=perekrestok-dostavka&erid=2VtzqwXYZ123456">Активировать в Перекрёсток Доставка →</a>`,
  `🌐 <a href="https://promofact.ru/store/perekrestok-dostavka?utm_source=telegram&utm_medium=social&utm_campaign=perekrestok-dostavka">Все промокоды Перекрёсток Доставка на ПромоФакте</a>`,
  `⚖️ <i>Реклама. ООО "Перекресток" erid: 2VtzqwXYZ</i>`,
].join("\n");
const richBody = [
  `🔥 <b>Перекрёсток Доставка — Скидка 600 ₽ от 1500 ₽</b>`,
  `🎟 Промокод: <code>198N7PARH</code>`,
  `🎁 <b>Ещё коды Перекрёсток Доставка:</b>`,
  `• <code>207NAPFM6</code> — Скидка 500 ₽ на первый заказ от 1200 ₽ в приложении Перекрёсток Доставка (до 27 ноября)`,
  `• <code>196DULY6U</code> — Скидка 300 ₽ на первый заказ от 1200 ₽ в приложении Перекрёсток Доставка (до 30 ноября)`,
  `• <code>1975VWVT7</code> — Скидка 99% на товары из категории готовой еды при заказе от 1000 ₽ (до 30 ноября)`,
].join("\n");
const fittedRich = fitCaption(richBody, longHtmlFooter, 990);
assert.ok(visibleTelegramLength(fittedRich) <= 990);
assert.ok(fittedRich.includes("1975VWVT7"), "Long <a> href HTML tags must not force premature bullet truncation");
assert.ok(fittedRich.includes("готовой еды"), "Third bullet must remain complete without 'катег…' cut");

const overlongBody = [
  `🔥 <b>Тест — Скидка 50%</b>`,
  `🎟 Промокод: <code>CODE1</code>`,
  `🎁 <b>Ещё коды Тест:</b>`,
  `• <code>C1</code> — ${"Очень длинное описание предложения для первого пункта списка ".repeat(7).trim()}`,
  `• <code>C2</code> — ${"Очень длинное описание предложения для второго пункта списка ".repeat(7).trim()}`,
].join("\n");
const droppedCleanly = fitCaption(overlongBody, longHtmlFooter, 990);
assert.ok(visibleTelegramLength(droppedCleanly) <= 990);
assert.ok(!droppedCleanly.includes("<code>C2</code>"), "Excess bullet should drop as a whole line");
assert.ok(droppedCleanly.includes("2VtzqwXYZ"), "Mandatory erid footer must stay intact");

console.log("Telegram bot & channel growth verification PASS");

// 8. Perfluence notice 118792 — Telegram-only SberDevices restriction from midnight MSK.
const cutoff = Date.parse("2026-12-24T21:00:00Z");
assert.equal(SBERDEVICES_TELEGRAM_RESTRICTED_FROM, cutoff);
for (const identity of [{ id: 3716 }, { id: "3716" }, { id: 5067 }, { slug: "sberdevaysy" }, { slug: "SBERDEVICES" }, { name: "СберДевайсы" }]) {
  assert.equal(isSberDevicesTelegramRestricted(identity, cutoff - 1), false);
  assert.equal(isSberDevicesTelegramRestricted(identity, cutoff), true);
  assert.equal(isSberDevicesTelegramRestricted(identity, cutoff + 1), true);
  assert.equal(isSberDevicesTelegramRestricted(identity, NaN), true);
}
assert.equal(isSberDevicesTelegramRestricted({ id: 4815, name: "СберЗдоровье_Умные устройства", slug: "sberzdorovie" }, cutoff), false);
assert.equal(isSberDevicesTelegramRestricted({ id: 2576, name: "СберПрайм", slug: "sberprime" }, cutoff), false);
assert.equal(mentionsRestrictedTelegramSberDevices("Промокоды СберДевайсах", cutoff - 1), false);
assert.equal(mentionsRestrictedTelegramSberDevices("Промокоды СберДевайсах", cutoff), true);
assert.equal(mentionsRestrictedTelegramSberDevices("https://sberdevaysy1.prfl.me/smart_zakupka/abc", cutoff), true);
assert.equal(mentionsRestrictedTelegramSberDevices("https://promofact.ru/store/sberdevaysy", cutoff), true);
assert.equal(mentionsRestrictedTelegramSberDevices("СберЗдоровье_Умные устройства", cutoff), false);

const sberCoupon = {
  ...siteLavkaCoupon,
  promocode: { ...siteLavkaCoupon.promocode, code: "SBER-TEST-ONLY", isFirstOrderOnly: false, isUniversal: true },
  store: { ...siteLavkaCoupon.store, id: 3716, name: "СберДевайсы", slug: "sberdevaysy", categorySlug: "elektronika-i-tehnika" },
  affiliate: { ...siteLavkaCoupon.affiliate, link: "https://sberdevaysy1.prfl.me/smart_zakupka/test-only" },
};
const sberStore = { ...sberCoupon.store, coupons: [sberCoupon] };
const postSecret = process.env.TELEGRAM_POSTING_SECRET;
const realNow = Date.now;
const realFetch = globalThis.fetch;
const mockRequests = [];
let forbiddenSubs = 0;
try {
  Date.now = () => cutoff - 1;
  assert.equal(isProjectAllowed(3716, "СберДевайсы", TELEGRAM_ACCOUNT_ID), true);
  assert.equal(canUseDirectTelegramAffiliateLink(sberCoupon), true);
  const oldReply = buildStoreReplyPayload(sberStore);
  assert.match(JSON.stringify(oldReply), /SBER-TEST-ONLY/);
  assert.match(JSON.stringify(oldReply), /sberdevaysy/);
  const oldArticle = buildArticleCandidates([], cutoff - 1).find((a) => a.storeSlug === "chernaya-pyatnica-2026-promokody-gde-skidki");
  assert.ok(oldArticle?.restrictedSberContent, "Actual article contains SberDevices promotion; before cutoff no hard-coded suppression");
  assert.match(oldArticle.text, /СберДевайс/i);

  Date.now = () => cutoff;
  assert.equal(isProjectAllowed(3716, "СберДевайсы", TELEGRAM_ACCOUNT_ID), false);
  assert.equal(isProjectAllowed(5067, "СберДевайсы", TELEGRAM_ACCOUNT_ID), false);
  assert.equal(isProjectAllowed(3716, "СберДевайсы", WEBSITE_ACCOUNT_ID), true);
  assert.equal(isProjectAllowed(5067, "СберДевайсы", WEBSITE_ACCOUNT_ID), true);
  assert.equal(isProjectAllowed(4815, "Сберздоровье_Умные устройства", TELEGRAM_ACCOUNT_ID), true);
  assert.equal(canUseDirectTelegramAffiliateLink(sberCoupon), false);
  assert.doesNotMatch(JSON.stringify(buildStoreReplyPayload(sberStore)), /SBER-TEST-ONLY|sberdevaysy|СберДевайсы/);
  assert.doesNotMatch(JSON.stringify(buildRepeatDigestPayload([sberCoupon, pampaduCoupon])), /SBER-TEST-ONLY|sberdevaysy|СберДевайсы/);
  assert.equal(buildArticleCandidates([], cutoff).some((a) => a.storeSlug === "chernaya-pyatnica-2026-promokody-gde-skidki"), false);

  const blockedDeps = { ...deps, getStoresFn: async () => [sberStore, lavkaStore], getCouponsFn: async () => [sberCoupon], subscribeStoreFn: async () => { forbiddenSubs++; return { ok: true, persisted: true }; } };
  for (const update of [
    { message: { message_id: 1, chat: { id: 1001, type: "private" }, from: { id: 1001 }, text: "/start store_sberdevaysy" } },
    { message: { message_id: 1, chat: { id: 1001, type: "private" }, from: { id: 1001 }, text: "/top" } },
    { callback_query: { id: "sber-q", from: { id: 1001 }, data: "lookup:sberdevaysy" } },
    { callback_query: { id: "sber-sub", from: { id: 1001 }, data: "verify:sub:sberdevaysy" } },
  ]) {
    const result = await processTelegramBotUpdate(update, blockedDeps);
    assert.doesNotMatch(JSON.stringify(result.reply), /SBER-TEST-ONLY|sberdevaysy|СберДевайсы/);
  }
  assert.equal(forbiddenSubs, 0);

  // No network access: verify no Telegram fetch, no delete, no outgoing click for denied sends.
  globalThis.fetch = async (url, init) => {
    mockRequests.push({ url: String(url), body: init?.body });
    return new Response(JSON.stringify({ ok: true, result: { message_id: 123 } }));
  };
  assert.equal((await sendCouponToTelegram(sberCoupon, { botToken: "fixture", channelId: "@fixture", notifyAdmin: false })).ok, false);
  assert.equal((await sendCustomPostToTelegram({ text: "SberDevices promo" }, { storeId: 3716 }, { botToken: "fixture", channelId: "@fixture", notifyAdmin: false })).ok, false);
  assert.equal((await sendCustomPostToTelegram({ text: "SberDevices promo" }, undefined, { botToken: "fixture", channelId: "@fixture", notifyAdmin: false })).ok, false);
  assert.equal((await sendCustomPostToTelegram({ text: "Обновление", buttons: [[{ text: "Открыть", url: "https://promofact.ru/store/sberdevaysy" }]] }, undefined, { botToken: "fixture", channelId: "@fixture", notifyAdmin: false })).ok, false);
  assert.equal(mockRequests.length, 0, "notifyAdmin:false cannot bypass the public content gate");
  const savedAdmin = process.env.TELEGRAM_ADMIN_CHAT_ID;
  try {
    process.env.TELEGRAM_ADMIN_CHAT_ID = "123456";
    assert.equal((await sendCustomPostToTelegram({ text: "Служебное уведомление: СберДевайсы" }, undefined, { botToken: "fixture", channelId: "123456", notifyAdmin: false })).ok, true);
    assert.equal(mockRequests.length, 1, "Only explicit private admin service notice is exempt");
  } finally {
    if (savedAdmin === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = savedAdmin;
    mockRequests.length = 0;
  }
  process.env.TELEGRAM_POSTING_SECRET = "fixture_secret";
  // The retired HTTP endpoint is permanently gone, independent of the historical
  // clock used by the lower-level publication policy tests.
  const retiredBody = { ok: false, disabled: true, error: "Telegram autoposting is disabled as of 2027-01-01." };
  for (const dryRun of ["true", "false"]) {
    const res = await telegramPost(new Request(`https://promofact.ru/api/telegram/post?store=sberdevaysy&dryRun=${dryRun}&deletePrev=123`, { method: "POST", headers: { Authorization: "Bearer fixture_secret" } }));
    assert.equal(res.status, 410);
    assert.deepEqual(await res.json(), retiredBody);
  }
  for (const [method, handler] of [["GET", telegramGet], ["POST", telegramPost]]) {
    const url = "https://promofact.ru/api/telegram/post?store=yandeks-lavka&dryRun=false&deletePrev=123";
    const unauthorized = await handler(new Request(url, { method }));
    assert.equal(unauthorized.status, 401);
    assert.deepEqual(await unauthorized.json(), { error: "Unauthorized" });
    const retired = await handler(new Request(url, { method, headers: { Authorization: "Bearer fixture_secret" } }));
    assert.equal(retired.status, 410);
    assert.deepEqual(await retired.json(), retiredBody);
  }
  assert.equal(mockRequests.length, 0, "Restricted request must not execute Telegram deletion or send");
  // The widget feed rotates these codes; exercise an actual bundled SberDevices
  // identity at the historical policy boundary, never a removed code.
  const { getCoupons } = await import("../src/lib/perfluence.ts");
  const activeSberCode = (await getCoupons()).find(c => c.store.id === 3716 && c.promocode.code.trim())?.promocode.code;
  assert.ok(activeSberCode, "SberDevices test requires an actual bundled code");
  const codeRes = await telegramPost(new Request(`https://promofact.ru/api/telegram/post?code=${encodeURIComponent(activeSberCode)}&dryRun=false&deletePrev=123`, { method: "POST", headers: { Authorization: "Bearer fixture_secret" } }));
  assert.equal(codeRes.status, 410, "Actual bundled SberDevices code cannot use the retired endpoint even without store slug");
  assert.deepEqual(await codeRes.json(), retiredBody);
  assert.equal(mockRequests.length, 0);
  await dispatchBotWebhookResult("fixture", { chatId: 1001, reply: oldReply });
  assert.equal(mockRequests.length, 1);
  assert.doesNotMatch(String(mockRequests[0].body), /SBER-TEST-ONLY|sberdevaysy|СберДевайсы/);
  mockRequests.length = 0;
  assert.equal((await sendCouponToTelegram(siteLavkaCoupon, { botToken: "fixture", channelId: "@fixture", notifyAdmin: false })).ok, true);
  assert.equal(mockRequests.length, 1, "Unrelated Telegram store unchanged");

  // Simulate 23:59:59.999 MSK -> 00:00 between a rejected photo send and retry.
  const photoCoupon = { ...sberCoupon, store: { ...sberCoupon.store, logo: "https://fixture.invalid/photo.png" } };
  async function failAfterCutoff(url, init) {
    mockRequests.push({ url: String(url), body: init?.body });
    Date.now = () => cutoff;
    return new Response(JSON.stringify({ ok: false, description: "fixture rejection" }));
  }
  Date.now = () => cutoff - 1;
  mockRequests.length = 0;
  globalThis.fetch = failAfterCutoff;
  assert.equal((await sendCouponToTelegram(photoCoupon, { botToken: "fixture", channelId: "@fixture", notifyAdmin: false })).ok, false);
  assert.equal(mockRequests.length, 1);
  assert.match(mockRequests[0].url, /sendPhoto$/);
  Date.now = () => cutoff - 1;
  mockRequests.length = 0;
  assert.equal((await sendCustomPostToTelegram({ text: "SberDevices promo", photoUrl: "https://fixture.invalid/photo.png" }, undefined, { botToken: "fixture", channelId: "@fixture", notifyAdmin: false })).ok, false);
  assert.equal(mockRequests.length, 1);
  assert.match(mockRequests[0].url, /sendPhoto$/);

  // Actual autonomous channel sender, with every request intercepted (remove
  // all proxy settings so requestJson uses the mocked native fetch).
  const proxyKeys = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy"];
  const proxyEnv = new Map(proxyKeys.map(key => [key, process.env[key]]));
  try {
    for (const key of proxyKeys) delete process.env[key];
    assert.equal(getProxyUrl(), "");
    Date.now = () => cutoff - 1;
    mockRequests.length = 0;
    const pipelineResult = await sendTelegramPost("SberDevices promo", [], "https://fixture.invalid/photo.png", { store: sberCoupon.store });
    assert.equal(pipelineResult.ok, false);
    assert.equal(mockRequests.length, 1, "Channel pipeline may not retry or fall back after midnight");
    assert.match(mockRequests[0].url, /sendPhoto$/);
    mockRequests.length = 0;
    assert.equal((await sendTelegramPost("Generic text", [], null, { restrictedSberContent: true })).ok, false);
    assert.equal(mockRequests.length, 0, "An old article candidate with restricted body cannot be announced after cutoff");
  } finally {
    for (const [key,value] of proxyEnv) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
  Date.now = () => cutoff - 1;
  mockRequests.length = 0;
  await dispatchBotWebhookResult("fixture", { chatId: 1001, reply: oldReply, editMessageId: 3 });
  assert.equal(mockRequests.length, 2);
  assert.match(String(mockRequests[0].body), /SBER-TEST-ONLY/);
  assert.doesNotMatch(String(mockRequests[1].body), /SBER-TEST-ONLY|sberdevaysy|СберДевайсы/, "Bot fallback must re-evaluate cutoff after edit response");
} finally {
  Date.now = realNow;
  globalThis.fetch = realFetch;
  if (postSecret === undefined) delete process.env.TELEGRAM_POSTING_SECRET;
  else process.env.TELEGRAM_POSTING_SECRET = postSecret;
}
console.log("SberDevices Telegram-only midnight cutoff, project activation, bot, dry-run/live API and send guard PASS");

// Global Perfluence cutoff, exactly midnight MSK (not process time zone).
const globalPolicy = await import('../src/lib/telegramPublicationPolicy.mjs');
const deadline = Date.parse('2026-12-30T21:00:00Z');
assert.equal(globalPolicy.PERFLUENCE_SOCIAL_RESTRICTED_FROM, deadline);
assert.equal(globalPolicy.perfluenceSocialClosed(deadline - 1), false);
assert.equal(globalPolicy.perfluenceSocialClosed(deadline), true);
assert.equal(globalPolicy.perfluenceSocialClosed(NaN), true);
assert.equal(globalPolicy.isSocialCouponRestricted(siteLavkaCoupon, deadline - 1), false);
assert.equal(globalPolicy.isSocialCouponRestricted(siteLavkaCoupon, deadline), true);
assert.equal(globalPolicy.isSocialCouponRestricted(pampaduCoupon, deadline), false);
assert.equal(globalPolicy.isSocialCouponRestricted({...pampaduCoupon, affiliate: {...pampaduCoupon.affiliate, sourceLink: 'https://mixed.prfl.me/sites/example'}}, deadline), true);
const mixedTermsCoupon={...pampaduCoupon,promocode:{...pampaduCoupon.promocode,terms:"Details https://mixed.prfl.me/sites/example"}};
assert.equal(globalPolicy.couponSocialSource(mixedTermsCoupon),"perfluence");
assert.equal(globalPolicy.isSocialCouponRestricted(mixedTermsCoupon,deadline-1),false);
assert.equal(globalPolicy.isSocialCouponRestricted(mixedTermsCoupon,deadline),true);
assert.equal(globalPolicy.isSocialPublicationRestricted({source:'unknown'}, deadline), true);
assert.equal(globalPolicy.isSocialPublicationRestricted({source:'independent-editorial',content:'Editorial news'}, deadline), false);
assert.equal(globalPolicy.isSocialPublicationRestricted({source:'independent-editorial',content:'https://mixed.prfl.me/sites/example'}, deadline), true);
assert.equal(globalPolicy.isPerfluenceAccountPublicationRestricted(2584, WEBSITE_ACCOUNT_ID, deadline), false);
assert.equal(globalPolicy.isPerfluenceAccountPublicationRestricted(2584, TELEGRAM_ACCOUNT_ID, deadline - 1), false);
assert.equal(globalPolicy.isPerfluenceAccountPublicationRestricted(2584, TELEGRAM_ACCOUNT_ID, deadline), true);
assert.equal(globalPolicy.isPerfluenceAccountPublicationRestricted(2584, 'unknown', deadline), true);
assert.equal(globalPolicy.isPerfluenceAccountPublicationRestricted(3716, 'youtube', cutoff), true);
const globalNow = Date.now, globalFetch = globalThis.fetch;
const globalAdmin = process.env.TELEGRAM_ADMIN_CHAT_ID;
const globalProxy = new Map(['HTTPS_PROXY','https_proxy','HTTP_PROXY','http_proxy','ALL_PROXY','all_proxy'].map(k=>[k,process.env[k]]));
const globalCalls = [];
const fixtureOpts = {botToken:'fixture', channelId:'@fixture', notifyAdmin:false};
try {
  for(const key of globalProxy.keys()) delete process.env[key];
  Date.now = () => deadline - 1;
  const queuedReply = buildStoreReplyPayload(lavkaStore);
  const queuedMixedReply = buildStoreReplyPayload({...bankStore,coupons:[mixedTermsCoupon]});
  assert.equal(queuedMixedReply.requiresPerfluencePermission,true, "Mixed coupon cannot be relabeled as an independent queued reply");
  globalThis.fetch = async (url, init) => { globalCalls.push({url:String(url),body:init?.body}); return new Response(JSON.stringify({ok:true,result:{message_id:123}})); };
  assert.equal((await sendCouponToTelegram(siteLavkaCoupon, fixtureOpts)).ok,true);
  assert.equal(globalCalls.length,1);
  Date.now = () => deadline;
  globalCalls.length = 0;
  assert.equal(isProjectAllowed(2584,'Test',WEBSITE_ACCOUNT_ID),true);
  assert.equal(isProjectAllowed(2584,'Test',TELEGRAM_ACCOUNT_ID),false);
  assert.equal((await sendCouponToTelegram(siteLavkaCoupon,fixtureOpts)).ok,false);
  assert.equal((await sendCouponToTelegram(mixedTermsCoupon,fixtureOpts)).ok,false);
  assert.equal((await sendCustomPostToTelegram({text:'Unknown promotion'},undefined,fixtureOpts)).ok,false);
  assert.equal((await sendTelegramPost('Unknown promotion',[],null,{source:'perfluence'})).ok,false);
  assert.equal(globalCalls.length,0);
  assert.equal((await sendCouponToTelegram(pampaduCoupon,fixtureOpts)).ok,true);
  assert.equal(globalCalls.length,1);
  process.env.TELEGRAM_ADMIN_CHAT_ID='123456';
  assert.equal((await sendCustomPostToTelegram({text:'Admin status'},undefined,{...fixtureOpts,channelId:'123456'})).ok,true);
  assert.equal(globalCalls.length,2);
  await dispatchBotWebhookResult('fixture',{chatId:1001,reply:queuedReply});
  assert.equal(globalCalls.length,3);
  assert.doesNotMatch(String(globalCalls[2].body), /prfl\.me|Промокод:/i);
  // Real final sender positive control, not only the pure policy predicate.
  assert.equal((await sendTelegramPost('Служебная новость',[],null,{source:'independent-editorial'})).ok,true);
  assert.equal(globalCalls.length,4);
  assert.equal((await sendTelegramPost('Mixed promotion',[[{text:'Shop',url:'https://mixed.prfl.me/sites/example'}]],null,{source:'other-network'})).ok,false);
  assert.equal(globalCalls.length,4);
  // The actual authenticated route must not remove or send an older Telegram
  // ad as a side effect of a forbidden replacement.
  const priorRouteSecret = process.env.TELEGRAM_POSTING_SECRET;
  process.env.TELEGRAM_POSTING_SECRET = 'fixture-global-cutoff';
  try {
    const routeRes = await telegramPost(new Request('https://promofact.ru/api/telegram/post?store=zolotoe-yabloko&dryRun=false&deletePrev=123', {method:'POST',headers:{Authorization:'Bearer fixture-global-cutoff'}}));
    assert.equal(routeRes.status, 410, 'Retired route must not post a legacy multi-code advertisement');
    assert.deepEqual(await routeRes.json(), { ok: false, disabled: true, error: "Telegram autoposting is disabled as of 2027-01-01." });
    assert.equal(globalCalls.length,4);
  } finally {
    if (priorRouteSecret === undefined) delete process.env.TELEGRAM_POSTING_SECRET;
    else process.env.TELEGRAM_POSTING_SECRET = priorRouteSecret;
  }
  Date.now=()=>deadline-1;
  globalCalls.length=0;
  globalThis.fetch=async (url,init)=>{globalCalls.push({url:String(url),body:init?.body});Date.now=()=>deadline;return new Response(JSON.stringify({ok:false,description:'fixture'}));};
  assert.equal((await sendCouponToTelegram({...siteLavkaCoupon,store:{...siteLavkaCoupon.store,logo:'https://fixture.invalid/photo.png'}},fixtureOpts)).ok,false);
  assert.equal(globalCalls.length,1);
  assert.match(globalCalls[0].url,/sendPhoto$/);
  Date.now=()=>deadline-1;
  globalCalls.length=0;
  assert.equal((await sendTelegramPost('Perfluence promotion',[],'https://fixture.invalid/photo.png',{source:'perfluence'})).ok,false);
  assert.equal(globalCalls.length,1);
  assert.match(globalCalls[0].url,/sendPhoto$/);
} finally {
  Date.now=globalNow; globalThis.fetch=globalFetch;
  if(globalAdmin===undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID; else process.env.TELEGRAM_ADMIN_CHAT_ID=globalAdmin;
  for(const [k,v] of globalProxy) {if(v===undefined) delete process.env[k]; else process.env[k]=v;}
}
console.log('Perfluence global midnight cutoff: source evidence, account, channel, retry, bot queue, admin and independent network PASS');

// Actual legacy CLI entry points use isolated, fully mocked provider transports.
await import("./test-legacy-social-cutoff.mjs");
