// Run against an isolated, built Next production server, never the live site.
// HEADER_QA_ORIGIN=http://127.0.0.1:3457 HEADER_QA_CHROMIUM=/path/to/chrome node scripts/test-header-navigation.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.env.HEADER_QA_ORIGIN || "http://127.0.0.1:3457");
assert(["127.0.0.1", "localhost"].includes(base.hostname), "QA must use a local server");
const expected = [
  ["/catalog", /Каталог купонов и промокодов/],
  ["/collections/finansy-i-karty", /Банковские карты/],
  ["/promokody", /Промокоды всех магазинов/],
  ["/collections", /Тематические подборки промокодов/],
  ["/sovety", /Советы по экономии и шопингу/],
];
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.HEADER_QA_CHROMIUM || undefined,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
try {
  const page = await context.newPage();
  const observed = [];
  page.on("request", req => {
    const url = new URL(req.url());
    if (url.origin === base.origin && req.headers().rsc === "1") {
      observed.push({ path: url.pathname, from: new URL(page.url()).pathname, prefetch: req.headers()["next-router-prefetch"] === "1", at: Date.now() });
    }
  });
  // Hold just this destination's actual RSC response. No external analytics,
  // advertising, affiliate travel or writes; the local fixture UI is real.
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== base.origin || req.method() !== "GET") return route.abort();
    if (url.pathname === "/catalog" && req.headers().rsc === "1") await hold;
    await route.continue().catch(() => {});
  });
  const prefetch = page.waitForRequest(req => new URL(req.url()).pathname === "/catalog" && req.headers().rsc === "1", { timeout: 15000 });
  await page.goto(base.href, { waitUntil: "domcontentloaded", timeout: 30000 });
  const tabs = page.locator("header nav a");
  for (const [path] of expected) assert.equal(await page.locator(`header nav a[href="${path}"]`).count(), 1);
  const seasonalPath = await tabs.first().getAttribute("href");
  await prefetch;
  const start = Date.now();
  try {
    await page.locator('header nav a[href="/catalog"]').click({ noWaitAfter: true });
    await page.getByRole("status").filter({ hasText: "Открываем раздел…" }).waitFor({ state: "visible", timeout: 3000 });
    assert.equal(new URL(page.url()).pathname, "/", "While waiting, keep the current page visible");
    console.log(`Pending feedback: ${Date.now() - start}ms while the real route is held`);
  } finally { release(); }
  await page.waitForURL(url => url.pathname === "/catalog", { timeout: 20000 });
  await page.locator("h1").filter({ hasText: expected[0][1] }).waitFor({ state: "visible" });
  assert.equal(await page.getByRole("status").filter({ hasText: "Открываем раздел…" }).count(), 0);
  assert.ok(await page.locator("#catalog").count(), "catalog and filters preserved");
  console.log("/catalog after release", Date.now() - start, "ms");

  for (const [path, title] of expected.slice(1)) {
    const before = Date.now();
    await page.locator(`header nav a[href="${path}"]`).click();
    await page.waitForURL(url => url.pathname === path, { timeout: 20000 });
    await page.locator("h1").filter({ hasText: title }).waitFor({ state: "visible" });
    assert.equal(await page.locator("header nav").count(), 1, `${path} must retain top navigation`);
    assert.match(await page.locator('link[rel="canonical"]').getAttribute("href"), new RegExp(path.replaceAll("/", "\\/") + "$"));
    const elapsed = Date.now() - before;
    // Leave the page a short observation window so speculative requests would
    // be seen, then assert no unnecessary dense listing prefetches.
    if (path === "/promokody" || path === "/sovety" || path === "/collections/finansy-i-karty") {
      await page.waitForTimeout(1200);
      const unwanted = observed.filter(x => x.at >= before && x.from === path && x.prefetch && x.path.startsWith(path === "/sovety" ? "/sovety/" : "/store/"));
      assert.deepEqual(unwanted, [], `${path} must not prefetch every visible card`);
    }
    console.log(path, elapsed, "ms, H1 and canonical OK", "RSC from current tab:", observed.filter(x => x.at >= before && x.from === path).map(x => x.path));
  }
  if (seasonalPath?.startsWith("/akcii/")) {
    await page.locator(`header nav a[href="${seasonalPath}"]`).click();
    await page.waitForURL(url=>url.pathname === seasonalPath,{timeout:20000});
    await page.locator("h1").waitFor({ state:"visible" });
  }
  await page.goBack();
  assert.equal(await page.locator("header nav").count(), 1);
  console.log("PASS: main navigation, accurate pending feedback, route continuity, canonical URLs, bounded prefetch and back navigation");
} finally { await context.close(); await browser.close(); }
