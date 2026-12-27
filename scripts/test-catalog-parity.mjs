import assert from "node:assert/strict";
import { createServer } from "node:http";
import fs from "node:fs";
import { buildCatalogSnapshot, catalogSnapshotAttributes } from "../src/lib/catalogSnapshot.ts";
import { inspectCatalogParity } from "./catalog-parity-core.mjs";

const coupon = (id, slug, code, terms = "valid") => ({
  id, store: { slug, name: "Test" }, promocode: { id, code, expires: "2027-01-31", terms },
  affiliate: { link: "https://example.com/", ordText: "Реклама" },
});
const before = [coupon(1, "shop-one", "A"), coupon(2, "shop-two", "B")];
const after = [coupon(1, "shop-one", "A"), coupon(3, "shop-two", "C")];
const snapshot = buildCatalogSnapshot(before);
const next = buildCatalogSnapshot(after);
assert.equal(snapshot.totalCoupons, 2);
assert.equal(snapshot.totalStores, 2);
assert.equal(snapshot.version, buildCatalogSnapshot([...before].reverse()).version,
  "Different ranking must not count as a snapshot change");
assert.equal(snapshot.version, buildCatalogSnapshot(before.map((c) => ({
  store: c.store, id: c.id, affiliate: c.affiliate, promocode: c.promocode,
}))).version, "Object property order must not count as a snapshot change");
assert.notEqual(snapshot.version, next.version, "Equal counts with one changed offer must be detected");
assert.notEqual(snapshot.version, buildCatalogSnapshot([coupon(1, "shop-one", "A", "changed terms"), before[1]]).version);
assert.notEqual(snapshot.version, buildCatalogSnapshot([ ...before, before[0] ]).version, "Duplicates must be preserved");
assert.notEqual(snapshot.version, buildCatalogSnapshot([
  { ...before[0], affiliate: { ...before[0].affiliate, ordText: "changed" } }, before[1],
]).version, "Attribution change must be detected");

const html = (snap) => "<!doctype html><main " + Object.entries(catalogSnapshotAttributes(snap))
  .map(([key, value]) => `${key}="${value}"`).join(" ") + ">Test SSR page</main>";
let state = "match", perRoute = {};
let requests = [];
const app = createServer((request, response) => {
  const url = request.url;
  requests.push({ url, method: request.method, cacheControl: request.headers["cache-control"] });
  perRoute[url] = (perRoute[url] ?? 0) + 1;
  response.setHeader("Cache-Control", "public, max-age=0, s-maxage=0, must-revalidate");
  response.setHeader("CF-Cache-Status", "DYNAMIC");
  if (state === "unavailable" && url === "/catalog") {
    response.writeHead(503).end("maintenance"); return;
  }
  if (url === "/api/catalog") {
    response.setHeader("Content-Type", "application/json");
    if (state === "empty") return response.end(JSON.stringify({ coupons: [], snapshot: buildCatalogSnapshot([]) }));
    return response.end(JSON.stringify({
      coupons: state === "tampered-api" ? before : after,
      snapshot: next,
    }));
  }
  response.setHeader("Content-Type", "text/html");
  if (state === "missing" && url === "/catalog")
    return response.end('<main>Legacy</main><script>window.marker="data-catalog-version"</script>');
  const stale = url === "/" && (state === "stale" || (state === "transient" && perRoute[url] === 1));
  response.end(html(stale ? snapshot : next));
});
await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
try {
  const base = "http://127.0.0.1:" + app.address().port;
  const run = async (target) => {
    state = target;
    perRoute = {};
    requests = [];
    const result = await inspectCatalogParity(base, { retryDelayMs: 0 });
    assert(requests.every((r) => ["/", "/catalog", "/api/catalog"].includes(r.url) &&
      r.method === "GET" && r.cacheControl === undefined), "Visitor URL, read-only GET, no bypass");
    return result;
  };
  let report = await run("match");
  assert.equal(report.status, "ok");
  assert.equal(report.attempts.length, 1);
  assert.equal(report.results[0].headers["cf-cache-status"], "DYNAMIC");
  report = await run("stale");
  assert.equal(report.status, "mismatch");
  assert.equal(report.attempts.length, 2);
  assert.equal(report.results[0].snapshot.totalCoupons, report.results[2].snapshot.totalCoupons);
  report = await run("missing");
  assert.equal(report.status, "not-instrumented", "Legacy HTML cannot pass");
  report = await run("unavailable");
  assert.equal(report.status, "unavailable");
  assert.equal(report.results[1].httpStatus, 503);
  report = await run("tampered-api");
  assert.equal(report.status, "mismatch", "API metadata must match its actual public payload");
  report = await run("empty");
  assert.equal(report.status, "unavailable", "Empty source cannot be claimed healthy");
  report = await run("transient");
  assert.equal(report.status, "recovered", "Retry must retain first observed discrepancy");
  assert.equal(report.attempts[0].status, "mismatch");
} finally {
  await new Promise((resolve) => app.close(resolve));
}
const read = (file) => fs.readFileSync(file, "utf8");
assert.match(read("src/app/page.tsx"), /buildCatalogSnapshot\(coupons\.map\(toCatalogCoupon\)\)/);
assert.match(read("src/app/catalog/page.tsx"), /buildCatalogSnapshot\(allCoupons\.map\(toCatalogCoupon\)\)/);
assert.match(read("src/app/api/catalog/route.ts"), /snapshot: buildCatalogSnapshot\(coupons\)/);
assert.match(read("scripts/daily-coupon-watch.mjs"), /await inspectCatalogParity\(SITE_URL\)[\s\S]*await inspectSource\("manual"/);
assert.match(read("scripts/daily-coupon-watch.mjs"), /if \(parityBlocked \|\| totalCriticalFindings/);
for (const file of ["refresh", "autopilot"]) {
  const route = read("src/app/api/perfluence-live/" + file + "/route.ts");
  assert(route.includes('revalidatePath("/", "layout")'));
  assert(route.includes('revalidatePath("/catalog")'));
  assert(route.includes('revalidatePath("/api/catalog")'));
  assert(route.includes('revalidateTag("perfluence-catalog", { expire: 0 })'));
}
console.log("PASS: real HTTP GET parity, equal-count changes, exact payload verification, missing tags, outage, empty source, bounded retry and audit wiring");
