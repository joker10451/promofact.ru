import assert from "node:assert";
import fs from "node:fs";
import ts from "typescript";
import { runInNewContext } from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

console.log("=== Проверка P1.1: Revenue Attribution Tracking ===");

// 1. Проверка CouponTicket.tsx
const couponTicketSource = fs.readFileSync(
  path.join(rootDir, "src/components/CouponTicket.tsx"),
  "utf8"
);

// 1.1 Типизация placement
const expectedPlacements = [
  "home_catalog",
  "home_hot_deals",
  "store_coupon",
  "article_coupon",
  "category_coupon",
  "collection_coupon",
  "geo_city_coupon",
  "geo_category_coupon",
  "coupon_detail",
  "unknown",
];

for (const p of expectedPlacements) {
  assert.ok(
    couponTicketSource.includes(`"${p}"`),
    `В CouponTicket.tsx отсутствует значение placement "${p}"`
  );
}
console.log("✓ Все 10 значений placement объявлены в CouponTicket.tsx");

// 1.2 Проверка формирования единого analytics context
assert.ok(
  couponTicketSource.includes("const getAnalyticsContext = () =>"),
  "В CouponTicket.tsx отсутствует helper getAnalyticsContext"
);
assert.ok(
  couponTicketSource.includes("store: store.slug"),
  "В контексте отсутствует store.slug"
);
assert.ok(
  couponTicketSource.includes("coupon_id: coupon.id"),
  "В контексте отсутствует coupon_id"
);
assert.ok(
  couponTicketSource.includes("placement,"),
  "В контексте отсутствует placement"
);
assert.ok(
  couponTicketSource.includes("page_path:"),
  "В контексте отсутствует page_path"
);
assert.ok(
  couponTicketSource.includes("page_type:"),
  "В контексте отсутствует page_type"
);
assert.ok(
  couponTicketSource.includes("offer_type:"),
  "В контексте отсутствует offer_type"
);
assert.ok(
  couponTicketSource.includes("source_component: \"coupon_ticket\""),
  "В контексте отсутствует source_component"
);
console.log("✓ Helper getAnalyticsContext содержит все требуемые поля (store, coupon_id, placement, page_path, page_type, offer_type, source_component)");

// 1.3 Проверка обогащения всех вороночных событий
const eventsToCheck = [
  { event: "affiliate_click", pattern: /ymReachGoal\("affiliate_click",\s*getAnalyticsContext\(\),\s*couponAffiliateNetwork\(coupon\)\)/ },
  { event: "copy_code", pattern: /ymReachGoal\("copy_code",\s*ctx\)/ },
  { event: "promo_show", pattern: /ymReachGoal\("promo_show",\s*ctx\)/ },
  { event: "copy_and_open", pattern: /ymReachGoal\("copy_and_open",\s*getAnalyticsContext\(\)\)/ },
  { event: "coupon_terms_open", pattern: /ymReachGoal\("coupon_terms_open",\s*getAnalyticsContext\(\)\)/ },
];

for (const { event, pattern } of eventsToCheck) {
  assert.ok(
    pattern.test(couponTicketSource),
    `Событие ${event} не передаёт полный контекст getAnalyticsContext()`
  );
}
console.log("✓ Все ключевые события воронки (affiliate_click, copy_code, promo_show, copy_and_open, coupon_terms_open) обогащены единым контекстом");

// 1.4 Проверка отсутствия сырого промокода в контексте
assert.ok(
  !couponTicketSource.includes("code: promocode.code") &&
  !couponTicketSource.includes("promocode: promocode.code") &&
  !couponTicketSource.includes("code: offer.code"),
  "Обнаружена прямая передача сырого промокода в analytics context!"
);
console.log("✓ Сырой промокод не передаётся в аналитику (используется coupon_id)");

// 1.5 Проверка отсутствия line-clamp на маркировке рекламы (ОРД / erid)
assert.ok(
  !couponTicketSource.includes("text-[9px] text-ink/30 line-clamp-1"),
  "В CouponTicket.tsx остался line-clamp-1 на ОРД маркировке, скрывающий erid токен!"
);
console.log("✓ ОРД/erid маркировка не обрезается через line-clamp-1");

// Store guide must not bypass coupon tracking with a raw merchant URL.
// Link back to approved offer cards: they own the tracked outbound CTAs.
const merchantPageSource = fs.readFileSync(
  path.join(rootDir, "src/app/store/[slug]/page.tsx"), "utf8"
);
assert.match(merchantPageSource, /href="#offers"/,
  "Store guide must send visitors to approved coupon cards");
assert.doesNotMatch(merchantPageSource, /Открыть официальный сайт \{store\.name\} можно/,
  "Store guide must not advertise an untracked merchant-site link");
console.log("✓ Store guide does not bypass tracked affiliate coupon CTAs");

// 2. Проверка защиты чувствительных ключей в YandexMetrika.tsx
const metrikaSource = fs.readFileSync(
  path.join(rootDir, "src/components/YandexMetrika.tsx"),
  "utf8"
);
for (const key of ["code", "promocode", "promoCode", "query", "token", "secret"]) {
  assert.ok(
    metrikaSource.includes(`"${key}"`),
    `В YandexMetrika.tsx в sensitiveKeys отсутствует ключ "${key}"`
  );
}
console.log("✓ YandexMetrika.tsx сохраняет фильтрацию sensitiveKeys (code, promocode, promoCode и др.)");

// 3. Проверка явной передачи placement на всех call sites
const callSites = [
  { file: "src/components/CouponGrid.tsx", count: 2, placement: "home_catalog" },
  { file: "src/components/StoreCouponBrowser.tsx", count: 1, placement: "store_coupon" },
  { file: "src/app/sovety/[slug]/page.tsx", count: 2, placement: "article_coupon" },
  { file: "src/components/CategoryCouponBrowser.tsx", count: 1, placement: "category_coupon" },
  { file: "src/app/collections/[slug]/page.tsx", count: 1, placement: "collection_coupon" },
  { file: "src/app/gorod/[slug]/page.tsx", count: 1, placement: "geo_city_coupon" },
  { file: "src/app/gorod/[slug]/[category]/page.tsx", count: 1, placement: "geo_category_coupon" },
  { file: "src/app/store/[slug]/[code]/page.tsx", count: 1, placement: "coupon_detail" },
  { file: "src/components/HotDeals.tsx", count: 1, placement: "home_hot_deals" },
];

let totalCallSitesFound = 0;
for (const { file, count, placement } of callSites) {
  const content = fs.readFileSync(path.join(rootDir, file), "utf8");
  const matches = [...content.matchAll(/placement="([^"]+)"/g)].filter(
    (m) => m[1] === placement
  );
  assert.strictEqual(
    matches.length,
    count,
    `В ${file} ожидалось ${count} вхождений placement="${placement}", найдено ${matches.length}`
  );
  totalCallSitesFound += matches.length;
}
assert.strictEqual(totalCallSitesFound, 11, `Ожидалось ровно 11 вызовов CouponTicket, найдено ${totalCallSitesFound}`);
console.log(`✓ Все 11 вызовов CouponTicket передают явный placement`);


const homeContext = fs.readFileSync(
  path.join(rootDir, "src/lib/homeCouponAnalyticsContext.ts"), "utf8"
);
const homepageUrgent = fs.readFileSync(
  path.join(rootDir, "src/components/ExpiringDeals.tsx"), "utf8"
);
const homepagePreview = fs.readFileSync(
  path.join(rootDir, "src/components/HomeOffersPreview.tsx"), "utf8"
);
assert.match(homeContext, /coupon_id: coupon.id/);
assert.match(homeContext, /store: coupon.store.slug/);
assert.match(homeContext, /placement: surface === "expiring_deals" \? "home_hot_deals" : "home_preview"/);
assert.match(homeContext, /page_type: "home"/);
assert.match(homeContext, /source_component: surface/);
assert.doesNotMatch(homeContext, /code: coupon.promocode.code|promocode: coupon.promocode.code/);
assert.match(homepageUrgent, /ymReachGoal\("copy_code", homeCouponAnalyticsContext\(coupon, "expiring_deals"\)\)/);
assert.match(homepageUrgent, /ymReachGoal\("affiliate_click", homeCouponAnalyticsContext\(coupon, "expiring_deals"\), couponAffiliateNetwork\(coupon\)\)/);
assert.match(homepageUrgent, /prepareAttributedCouponClick\(event.currentTarget, coupon, "expiring_deal", "home"\)/);
assert.match(homepageUrgent, /ymReachGoal\("expiring_deal_copy"/);
assert.match(homepagePreview, /ymReachGoal\("home_offer_open", homeCouponAnalyticsContext\(coupon, "home_offers_preview"\)\)/);
assert.doesNotMatch(homepagePreview, /ymReachGoal\("affiliate_click"/);
assert.match(homepagePreview, /event.preventDefault\(\)/);
assert(homepagePreview.includes('<a href={`/store/${coupon.store.slug}#coupon-${coupon.id}`}'),
  "Homepage quick CTA must navigate natively to its exact store coupon");
assert(!homepagePreview.includes('<Link href={`/store/${coupon.store.slug}#coupon-${coupon.id}`}'),
  "Do not reintroduce the slow RSC navigation for this specific CTA");
console.log("PASS: homepage copy, affiliate clicks, and internal navigation use distinct funnel goals");

console.log("🎉 Все проверки Revenue Attribution P1.1 успешно пройдены!");

// Exercise the real compiled classifier and goal dispatcher without rendering
// the component, contacting a partner, or invoking the actual Metrika counter.
let consent = null;
const ymCalls = [];
function loadTypeScript(file, dependencies = {}) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(rootDir, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    fileName: file,
  });
  const exports = {};
  runInNewContext(outputText, {
    exports,
    process: { env: {} },
    window: { ym: (...args) => ymCalls.push(args) },
    require: (id) => dependencies[id] ?? {},
  });
  return exports;
}
const { couponAffiliateNetwork } = loadTypeScript("src/lib/affiliateNetwork.ts");
const { ymReachGoal } = loadTypeScript("src/components/YandexMetrika.tsx", {
  "@/lib/cookieConsent": { getConsent: () => consent },
});
const classify = (id, group = "") => couponAffiliateNetwork({ store: { id }, promocode: { group } });
assert.equal(classify(8_000_753), "advcake");
assert.equal(classify(9_017_220), "admitad");
assert.equal(classify(1, "admitad"), "admitad");
assert.equal(classify(-100_033, "pampadu"), "pampadu");
assert.equal(classify(7_000_753), "getblogger"); // Dedicated external feed band, not AdvCake.
assert.equal(classify(10_000_753), "gdeslon");
assert.equal(classify(1, "getblogger"), "getblogger");
assert.equal(classify(1, "gdeslon"), "gdeslon");
assert.equal(classify(7_000_000), undefined); // Offset, not a campaign.
assert.equal(classify(10_000_000), undefined);
assert.equal(classify(11_000_000), undefined);
assert.equal(classify(2333), undefined); // Unknown to this attribution rollout.
assert.equal(classify(8_000_000), undefined); // Offset, not a campaign.
const context = { coupon_id: 123, placement: "store_coupon", code: "never-send", affiliate_network: "forged" };
ymReachGoal("affiliate_click", context, "advcake");
assert.equal(ymCalls.at(-1)[3].affiliate_network, undefined);
assert.equal(ymCalls.at(-1)[3].coupon_id, 123); // Preserve historical unknown-consent event.
consent = "declined";
const prior = ymCalls.length;
ymReachGoal("affiliate_click", context, "advcake");
assert.equal(ymCalls.length, prior);
consent = "accepted";
for (const network of ["advcake", "admitad", "pampadu", "getblogger", "gdeslon", undefined, "invalid"]) {
  ymReachGoal("affiliate_click", context, network);
  const [, method, goal, params] = ymCalls.at(-1);
  assert.equal(method, "reachGoal");
  assert.equal(goal, "affiliate_click");
  // Only the three explicitly rolled-out network labels are dispatched today,
  // even when a new catalog provenance classifier identifies another network.
  assert.equal(params.affiliate_network, ["advcake", "admitad", "pampadu"].includes(network) ? network : undefined);
  assert.equal(params.coupon_id, 123);
  assert.equal(params.placement, "store_coupon");
  assert.equal(params.code, undefined);
}
ymReachGoal("copy_code", { coupon_id: 123 }, "pampadu");
assert.equal(ymCalls.at(-1)[3].affiliate_network, undefined);
assert.equal(context.affiliate_network, "forged"); // No mutation of callers' context.
console.log("PASS: verified network sources, consent gate, existing context, and no new fields on other goals");
