/** Read-only, visitor-path check. Never add cache-busting query parameters or
 * no-cache headers: that would hide the very stale response we need to detect. */
import { buildCatalogSnapshot } from "../src/lib/catalogSnapshot.ts";

const routes = ["/", "/catalog", "/api/catalog"];
const headerNames = ["date", "age", "cache-control", "cf-cache-status", "x-nextjs-cache", "last-modified"];

function parseHtmlSnapshot(html) {
  // Read only attributes on the real server-rendered main element. Searching
  // the entire RSC payload could mistake a serialized string for rendered HTML.
  const markers = (html.match(/<main\b[^>]*>/gi) ?? [])
    .filter((tag) => /\bdata-catalog-version=/.test(tag));
  if (markers.length !== 1) return null;
  const get = (name) => markers[0].match(new RegExp(`\\b${name}="([^"]+)"`))?.[1];
  return parseSnapshot({
    version: get("data-catalog-version"),
    totalCoupons: get("data-catalog-coupons"),
    totalStores: get("data-catalog-stores"),
  }, true);
}

function parseSnapshot(snapshot, html = false) {
  if (!snapshot || typeof snapshot.version !== "string" || !/^v1-[0-9a-f]{64}$/.test(snapshot.version))
    return null;
  const number = (value) => html && typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  const totalCoupons = number(snapshot.totalCoupons);
  const totalStores = number(snapshot.totalStores);
  if (!Number.isSafeInteger(totalCoupons) || !Number.isSafeInteger(totalStores) ||
      totalCoupons <= 0 || totalStores <= 0 || totalStores > totalCoupons) return null;
  return { version: snapshot.version, totalCoupons, totalStores };
}

function matches(a, b) {
  return a.version === b.version && a.totalCoupons === b.totalCoupons && a.totalStores === b.totalStores;
}

export async function inspectCatalogParity(baseUrl, { fetchImpl = fetch, retryDelayMs = 2500 } = {}) {
  async function check(route) {
    const started = Date.now();
    const result = { route };
    try {
      const response = await fetchImpl(new URL(route, baseUrl), {
        headers: { Accept: route === "/api/catalog" ? "application/json" : "text/html" },
        signal: AbortSignal.timeout(20_000),
        redirect: "error",
      });
      result.httpStatus = response.status;
      result.headers = Object.fromEntries(headerNames.flatMap((name) =>
        response.headers.has(name) ? [[name, response.headers.get(name)]] : []));
      if (!response.ok) throw new Error("HTTP " + response.status);
      if (route !== "/api/catalog") {
        result.snapshot = parseHtmlSnapshot(await response.text());
        result.status = result.snapshot ? "ok" : "not-instrumented";
      } else {
        const data = await response.json();
        if (!Array.isArray(data?.coupons) || !data.coupons.length ||
            !data.coupons.every((coupon) => Number.isSafeInteger(coupon?.id) &&
              typeof coupon?.store?.slug === "string" && coupon.store.slug.length > 0 &&
              coupon.promocode && coupon.affiliate)) throw new Error("Некорректный/пустой публичный каталог");
        const actual = buildCatalogSnapshot(data.coupons);
        result.snapshot = parseSnapshot(data.snapshot);
        result.actual = actual;
        result.status = !result.snapshot ? "not-instrumented" : matches(result.snapshot, actual) ? "ok" : "mismatch";
      }
    } catch (error) {
      result.status = "unavailable";
      result.message = (error instanceof Error ? error.message : "Ошибка запроса").slice(0, 120);
    }
    result.durationMs = Date.now() - started;
    return result;
  }

  async function attempt() {
    const results = await Promise.all(routes.map(check));
    const api = results[2];
    let status;
    if (results.some((r) => r.status === "unavailable")) status = "unavailable";
    else if (results.some((r) => r.status === "mismatch")) status = "mismatch";
    else if (results.some((r) => r.status !== "ok")) status = "not-instrumented";
    else status = results.every((r) => matches(r.snapshot, api.snapshot)) ? "ok" : "mismatch";
    return { status, results };
  }
  const first = await attempt();
  if (first.status === "ok") return { ...first, attempts: [first] };
  await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
  const second = await attempt();
  return { ...second, status: second.status === "ok" ? "recovered" : second.status, attempts: [first, second] };
}

export function catalogParitySummary(parity) {
  const labels = {
    ok: "Единая версия каталога подтверждена.",
    recovered: "Первый проход расходился; повторная проверка совпала.",
    mismatch: "Версии/счётчики каталога расходятся; цифры нельзя считать согласованными.",
    unavailable: "Сайт или API недоступен/некорректен; сверка не подтверждена.",
    "not-instrumented": "Нет достоверных меток версии на одном из маршрутов; сверка не подтверждена.",
  };
  return labels[parity.status] + " " + parity.results.map((r) => {
    const s = r.snapshot ?? r.actual;
    return r.route + ": " + (s ? s.totalCoupons + "/" + s.totalStores +
      " (" + s.version.slice(0, 15) + "…)" : r.httpStatus ?? r.status);
  }).join("; ");
}
