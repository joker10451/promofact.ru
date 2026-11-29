#!/usr/bin/env node

/**
 * scripts/import-cpa-feed.mjs
 *
 * Универсальный импортёр промокодов и акций из Adv.Cake (JSON/XML) и GetBlogger (JSON)
 * в src/data/supplemental-projects.json.
 *
 * Использование:
 *   node scripts/import-cpa-feed.mjs --source advcake --url "https://..." [--dry-run]
 *   node scripts/import-cpa-feed.mjs --source getblogger --url "https://..." [--dry-run]
 *   node scripts/import-cpa-feed.mjs --file "./advcake.json" [--dry-run]
 */

import fs from "node:fs";
import path from "node:path";

function decodeXml(str) {
  if (!str) return "";
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function getTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? decodeXml(m[1]) : "";
}

function parseDateMs(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const ts = Date.parse(s.replace(" ", "T"));
    return Number.isFinite(ts) ? ts : null;
  }
  const m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (m) {
    const ts = Date.parse(`${m[3]}-${m[2]}-${m[1]}T23:59:59+03:00`);
    return Number.isFinite(ts) ? ts : null;
  }
  const ts = Date.parse(s);
  return Number.isFinite(ts) ? ts : null;
}

function formatDateRu(raw) {
  const ts = parseDateMs(raw);
  if (!ts) return "";
  const d = new Date(ts);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function normalizeHost(u) {
  try {
    return new URL(u).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function stableNumericHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return (h % 900000) + 1;
}

function extractItemsFromJson(json) {
  if (Array.isArray(json)) return json;
  if (json && typeof json === "object") {
    for (const key of ["data", "promocodes", "coupons", "offers", "items", "results"]) {
      if (Array.isArray(json[key])) return json[key];
    }
  }
  return [];
}

export function parseCpaFeed(rawText, options = {}) {
  const { source = "auto", nowMs = Date.now() } = options;
  const trimmed = rawText.trim();
  const rawItems = [];

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const json = JSON.parse(trimmed);
    for (const it of extractItemsFromJson(json)) {
      if (!it || typeof it !== "object") continue;
      const offerObj = it.offer && typeof it.offer === "object" ? it.offer : {};
      const brandObj = it.brand && typeof it.brand === "object" ? it.brand : {};
      const shopObj = it.shop && typeof it.shop === "object" ? it.shop : {};

      const campaignName =
        it.offer_name ||
        offerObj.name ||
        it.brand_name ||
        brandObj.name ||
        it.shop_name ||
        shopObj.name ||
        it.advertiser ||
        it.program_name ||
        "";
      const campaignId = String(
        it.offer_id || offerObj.id || it.brand_id || brandObj.id || it.program_id || stableNumericHash(campaignName || "brand")
      );
      const site = it.site || it.site_url || offerObj.url || offerObj.site || brandObj.url || "";
      const logo = it.logo || offerObj.logo || brandObj.logo || it.image || "";
      const legal = it.legal_info || it.advertiser_legal_info || it.ord_text || offerObj.legal_info || "";

      const title = it.title || it.name || it.description || "";
      const desc = it.description || it.conditions || it.terms || title;
      const rawCode = String(it.promocode || it.code || it.promo_code || "").trim();
      const code = rawCode && !/не\s*требуетс|без\s*промокод|none|null/i.test(rawCode) ? rawCode : "";
      const link = it.gotolink || it.link || it.short_link || it.tracking_url || it.url || "";
      const dateEnd = it.date_end || it.end_date || it.expires_at || it.valid_to || "";
      const erid = String(it.erid || (link.match(/[?&]erid=([A-Za-z0-9_-]+)/i) || [])[1] || "").trim();
      const discount = it.discount || it.benefit || "";
      const repeatRaw = it.customer_type || it.client_type || "";
      const repeatOrder =
        it.for_repeat === true || /existing|repeat|повтор/i.test(String(repeatRaw))
          ? true
          : it.for_new === true || /new|перв/i.test(String(repeatRaw))
            ? false
            : null;

      rawItems.push({
        id: String(it.id || it.coupon_id || stableNumericHash(`${campaignId}:${title}:${code}`)),
        campaignId,
        campaignName,
        site,
        logo,
        legal,
        title,
        desc,
        code,
        link,
        dateEnd,
        erid,
        discount,
        repeatOrder,
        regions: it.regions || it.geo || "",
      });
    }
  } else {
    // XML (<promocode> or <coupon>)
    for (const m of trimmed.matchAll(/<(?:promocode|coupon)\b([^>]*)>([\s\S]*?)<\/(?:promocode|coupon)>/gi)) {
      const attrs = m[1] || "";
      const body = m[2];
      const idAttr = (attrs.match(/\bid=["']([^"']+)["']/i) || [])[1] || getTag(body, "id");
      const campaignName = getTag(body, "offer_name") || getTag(body, "advcampaign_name") || getTag(body, "brand") || getTag(body, "shop");
      const campaignId = getTag(body, "offer_id") || getTag(body, "advcampaign_id") || String(stableNumericHash(campaignName || "brand"));
      const site = getTag(body, "site") || getTag(body, "offer_url") || "";
      const logo = getTag(body, "logo") || getTag(body, "image") || "";
      const legal = getTag(body, "legal_info") || getTag(body, "advertiser_legal_info") || "";
      const title = getTag(body, "name") || getTag(body, "title");
      const desc = getTag(body, "description") || getTag(body, "conditions") || title;
      const rawCode = getTag(body, "code") || getTag(body, "promocode");
      const code = rawCode && !/не\s*требуетс|без\s*промокод|none/i.test(rawCode) ? rawCode : "";
      const link = getTag(body, "link") || getTag(body, "gotolink") || getTag(body, "url");
      const dateEnd = getTag(body, "date_end") || getTag(body, "end_date");
      const erid = getTag(body, "erid") || (link.match(/[?&]erid=([A-Za-z0-9_-]+)/i) || [])[1] || "";
      const discount = getTag(body, "discount") || "";
      const regions = getTag(body, "regions") || getTag(body, "geo");

      rawItems.push({
        id: idAttr || String(stableNumericHash(`${campaignId}:${title}:${code}`)),
        campaignId,
        campaignName,
        site,
        logo,
        legal,
        title,
        desc,
        code,
        link,
        dateEnd,
        erid,
        discount,
        repeatOrder: null,
        regions,
      });
    }
  }

  const buckets = new Map();
  for (const item of rawItems) {
    if (!item.campaignName || !item.title || !item.link) continue;
    const regStr = Array.isArray(item.regions) ? item.regions.join(",") : String(item.regions || "");
    if (regStr && !/\bRU\b|росси/i.test(regStr)) continue;
    const endTs = parseDateMs(item.dateEnd);
    if (endTs !== null && endTs < nowMs) continue;

    const key = `${source}:${item.campaignId}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        source,
        campaignId: item.campaignId,
        campaignName: item.campaignName.trim(),
        site: item.site,
        logo: item.logo,
        legal: item.legal,
        promocodes: [],
        links: [],
      });
    }

    const bucket = buckets.get(key);
    const dateRu = formatDateRu(item.dateEnd);

    if (item.code) {
      if (!bucket.promocodes.some((p) => p.code === item.code)) {
        bucket.promocodes.push({
          project_id: Number(item.campaignId) || stableNumericHash(item.campaignId),
          code: item.code,
          is_barcode: false,
          image: "",
          comment: item.desc,
          date: dateRu,
          group: "",
          is_hit: false,
          is_hiting: false,
          bonus_id: Number(item.id) || stableNumericHash(item.id),
          is_universal: false,
          name: item.title,
          promo_terms: item.desc,
          region_promo: ["RU"],
          repeat_order: item.repeatOrder,
          post_id: Number(item.id) || 0,
          ord_marker: item.erid,
          ord_custom_text: item.legal || "",
          discount: item.discount || null,
          btn_text: null,
          link: item.link,
        });
      }
    } else {
      if (!bucket.links.some((l) => l.link === item.link && l.title === item.title)) {
        bucket.links.push({
          id: Number(item.id) || stableNumericHash(item.id),
          title: item.title,
          link: item.link,
          landing_terms: item.desc,
          date_end: dateRu || undefined,
          erid: item.erid || undefined,
        });
      }
    }
  }

  return Array.from(buckets.values());
}

async function main() {
  const args = process.argv.slice(2);
  const srcIdx = args.indexOf("--source");
  const urlIdx = args.indexOf("--url");
  const fileIdx = args.indexOf("--file");
  const dryRun = args.includes("--dry-run");

  const source = srcIdx >= 0 ? args[srcIdx + 1] : "auto";
  const feedUrl =
    urlIdx >= 0
      ? args[urlIdx + 1]
      : source === "advcake"
        ? process.env.ADVCAKE_FEED_URL
        : source === "getblogger"
          ? process.env.GETBLOGGER_FEED_URL
          : "";
  const feedFile = fileIdx >= 0 ? args[fileIdx + 1] : "";

  if (!feedUrl && !feedFile) {
    console.error("Укажите --url <URL> или --file <PATH>");
    process.exit(1);
  }

  let rawText = "";
  if (feedFile) {
    rawText = fs.readFileSync(path.resolve(feedFile), "utf8");
  } else {
    const res = await fetch(feedUrl, { headers: { "User-Agent": "PromoFact-CPAImporter/1.0" } });
    if (!res.ok) throw new Error(`HTTP ${res.status} при загрузке фида (${source})`);
    rawText = await res.text();
  }

  const parsed = parseCpaFeed(rawText, { source });
  const perfluencePath = path.resolve("src/data/perfluence-feed.json");
  const suppPath = path.resolve("src/data/supplemental-projects.json");

  const perfluenceNames = new Set();
  const perfluenceHosts = new Set();
  if (fs.existsSync(perfluencePath)) {
    const pf = JSON.parse(fs.readFileSync(perfluencePath, "utf8"));
    for (const item of pf?.data || []) {
      const name = item?.project?.name?.toLowerCase().trim();
      if (name) perfluenceNames.add(name);
      const host = normalizeHost(item?.project?.site || "");
      if (host) perfluenceHosts.add(host);
    }
  }

  const existingSupp = fs.existsSync(suppPath) ? JSON.parse(fs.readFileSync(suppPath, "utf8")) : [];
  const suppById = new Map(existingSupp.map((p) => [String(p.project?.id || p.project_id), p]));
  const baseOffset = source === "getblogger" ? 7000000 : 8000000;

  let added = 0;
  let codes = 0;
  let links = 0;

  for (const camp of parsed) {
    const normName = camp.campaignName.toLowerCase().trim();
    const host = normalizeHost(camp.site || "");
    if (perfluenceNames.has(normName) || (host && perfluenceHosts.has(host))) continue;

    const syntheticId = baseOffset + (Number(camp.campaignId) || stableNumericHash(camp.campaignName));
    codes += camp.promocodes.length;
    links += camp.links.length;

    if (!suppById.has(String(syntheticId))) added++;
    suppById.set(String(syntheticId), {
      project: {
        id: syntheticId,
        logo: camp.logo || "",
        name: camp.campaignName,
        category_name: "Магазины и сервисы",
        product_info: camp.legal || "",
        site: camp.site || "",
        regions: ["Россия"],
      },
      groups: [
        {
          links_for_subscribers: camp.links,
          landing: [],
          promocodes: camp.promocodes,
          has_widget_subscribers_promo: false,
          widget_subscribers_codes_count: 0,
          widget_subscriber_codes: [],
        },
      ],
    });
  }

  console.log(`[${source}] Кампаний в фиде: ${parsed.length}, новых: ${added}, кодов: ${codes}, акций: ${links}`);
  if (!dryRun && suppById.size > 0) {
    fs.writeFileSync(suppPath, JSON.stringify(Array.from(suppById.values()), null, 2), "utf8");
    console.log(`Сохранено в ${suppPath}`);
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  main().catch((err) => {
    console.error("Ошибка CPA-импорта:", err);
    process.exit(1);
  });
}
