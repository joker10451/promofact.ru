#!/usr/bin/env node
/**
 * scripts/sync-product-deals.mjs
 *
 * Fetches live product cards (Web-Shops / "Находки со скидкой") from GdeSlon
 * XML Search API (`api/search.xml`), strictly validates HTTPS affiliate URL,
 * ERID, ORD disclosure, price, and picture, and writes `src/data/product-deals.json`.
 *
 * Never stores partner commission (`charge`) or API token in the output file.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const OUT_PATH = path.resolve("src/data/product-deals.json");
const VALID_ERID_RE = /^[a-z0-9]{8,40}$/i;

const THEMES = [
  { id: "electronics", label: "Электроника и гаджеты", query: "наушники OR колонка OR пылесос", categorySlugs: ["elektronika", "tehnika", "marketpleysy"] },
  { id: "home", label: "Дом и кухня", query: "кофеварка OR чайник OR блендер", categorySlugs: ["vse-dlya-doma", "mebel", "tehnika"] },
  { id: "beauty", label: "Косметика и уход", query: "парфюм OR сыворотка OR крем", categorySlugs: ["kosmetika", "apteka-i-zdorove"] },
  { id: "food", label: "Кофе, чай и продукты", query: "кофе в зернах OR чай", categorySlugs: ["dostavka-produktov", "dostavka-edy", "produkty"] },
  { id: "sport", label: "Спорт и отдых", query: "кроссовки OR рюкзак OR фитнес", categorySlugs: ["sport-i-otdyh", "odezhda-i-obuv"] },
  { id: "kids", label: "Книги и подарки", query: "конструктор OR настольная игра OR книга", categorySlugs: ["detskie-tovary", "knigi", "podarki", "razvlecheniya"] },
];

function loadEnvLocal() {
  for (const name of [".env.local", ".env"]) {
    const p = path.resolve(name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || process.env[m[1]] !== undefined) continue;
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

function decodeXml(str) {
  if (!str) return "";
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function getTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? decodeXml(m[1]) : "";
}

async function fetchSearchXml(query, token, limit = 20) {
  const qs = `q=${encodeURIComponent(query)}&l=${limit}&p=1&order=partner_benefit&_gs_at=${encodeURIComponent(token)}`;
  const urls = [
    `http://api.gdeslon.ru/api/search.xml?${qs}`,
    `https://www.gdeslon.ru/api/search.xml?${qs}`,
  ];
  for (const u of urls) {
    try {
      const res = await fetch(u, {
        headers: { "User-Agent": "PromoFactProductSync/1.0", Accept: "application/xml,text/xml" },
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const text = await res.text();
        if (text.includes("<offer")) return text;
      }
    } catch {
      // Try next mirror
    }
  }
  return "";
}

export function parseGdeSlonOffersXml(xml, themeId) {
  const out = [];
  for (const m of xml.matchAll(/<offer\b([^>]*)>([\s\S]*?)<\/offer>/gi)) {
    const attrs = m[1] || "";
    const body = m[2];
    if (/available=["']false["']/i.test(attrs)) continue;

    const id = (attrs.match(/\bid=["']([^"']+)["']/i) || [])[1] || "";
    const merchantId = (attrs.match(/\bmerchant_id=["']([^"']+)["']/i) || [])[1] || getTag(body, "merchant_id");
    const name = getTag(body, "name");
    const vendor = getTag(body, "vendor");
    const price = Math.round(Number(getTag(body, "price")));
    const rawOldPrice = Math.round(Number(getTag(body, "oldprice")));
    const oldPrice = Number.isFinite(rawOldPrice) && rawOldPrice > price ? rawOldPrice : null;
    const discountPct = oldPrice ? Math.round(((oldPrice - price) / oldPrice) * 100) : null;
    const charge = Number(getTag(body, "charge")) || 0;
    const picture = getTag(body, "picture") || getTag(body, "thumbnail");
    const rawUrl = getTag(body, "url").replace(/^http:\/\//i, "https://");
    const erid = (rawUrl.match(/[?&]erid=([a-z0-9]{8,40})/i) || [])[1] || "";
    const rawOrd = getTag(body, "info") || getTag(body, "tagging_ads");
    const ordText = rawOrd.replace(/\berid\s+([a-z0-9]{8,40})\b/i, "erid: $1");
    const destUrl = getTag(body, "destination-url-do-not-send-traffic");

    if (!id || !name || !Number.isFinite(price) || price <= 0) continue;
    if (!picture || !/^https:\/\//i.test(picture)) continue;
    if (!/^https:\/\/[a-z0-9.-]*gdeslon\.ru\//i.test(rawUrl)) continue;
    if (!VALID_ERID_RE.test(erid) || !/реклама/i.test(ordText)) continue;

    let merchantHost = "";
    try {
      merchantHost = new URL(destUrl).hostname.replace(/^www\./, "");
    } catch {}

    out.push({
      id,
      themeId,
      merchantId: Number(merchantId) || 0,
      merchantHost,
      name: name.slice(0, 120),
      vendor: vendor.slice(0, 60),
      price,
      oldPrice,
      discountPct,
      picture,
      url: rawUrl,
      erid,
      ordText: ordText.slice(0, 220),
      _rankScore: (discountPct ? discountPct * 2 : 0) + Math.min(200, charge),
    });
  }
  return out;
}

async function main() {
  loadEnvLocal();
  const token = String(process.env.GDESLON_API_TOKEN || "").trim();
  if (!token) {
    console.log("ℹ️ GDESLON_API_TOKEN не задан — обновление товарных находок пропущено.");
    return;
  }

  const seenIds = new Set();
  const seenNames = new Set();
  const allItems = [];

  for (const theme of THEMES) {
    const xml = await fetchSearchXml(theme.query, token, 24);
    if (!xml) {
      console.warn(`⚠️ Не удалось загрузить товары для темы ${theme.id}`);
      continue;
    }
    const parsed = parseGdeSlonOffersXml(xml, theme.id)
      .sort((a, b) => b._rankScore - a._rankScore);

    let addedForTheme = 0;
    for (const item of parsed) {
      const normName = item.name.toLowerCase().slice(0, 50);
      if (seenIds.has(item.id) || seenNames.has(normName)) continue;
      seenIds.add(item.id);
      seenNames.add(normName);
      const { _rankScore, ...clean } = item;
      void _rankScore;
      allItems.push(clean);
      addedForTheme++;
      if (addedForTheme >= 12) break;
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  if (allItems.length === 0) {
    console.warn("⚠️ Не получено ни одного валидного товара — предыдущий файл сохранён.");
    return;
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    themes: THEMES.map(({ id, label, categorySlugs }) => ({ id, label, categorySlugs })),
    items: allItems,
  };
  const tmp = `${OUT_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, OUT_PATH);
  console.log(`✓ Товарные находки GdeSlon обновлены: ${allItems.length} товаров в ${THEMES.length} темах -> ${OUT_PATH}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error("Ошибка sync-product-deals:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
