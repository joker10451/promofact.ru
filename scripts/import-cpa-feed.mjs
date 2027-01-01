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

function parseDateMs(raw, dateBoundary = "end") {
  if (!raw) return null;
  const s = String(raw).trim();
  // Date-only partner fields are Moscow calendar dates, not UTC midnight.
  // Start dates are inclusive from 00:00; expiry dates include the entire day.
  // Strictly recognize date-only values so explicit timestamps retain their time.
  const isoDate = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const ruDate = s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const date = isoDate ? s : ruDate ? `${ruDate[3]}-${ruDate[2]}-${ruDate[1]}` : null;
  if (date) {
    const calendarCheck = Date.parse(`${date}T00:00:00Z`);
    // Distinguish invalid explicit calendar dates from an absent/unknown date.
    if (!Number.isFinite(calendarCheck) || new Date(calendarCheck).toISOString().slice(0, 10) !== date) return NaN;
    return Date.parse(`${date}T${dateBoundary === "start" ? "00:00:00.000" : "23:59:59.999"}+03:00`);
  }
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

function rootHost(u) {
  const host = normalizeHost(u);
  if (!host) return "";
  const parts = host.split(".");
  return parts.length >= 2 ? parts.slice(-2).join(".") : host;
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

const VALID_ERID_RE = /^[a-z0-9]{8,40}$/i;

function inferAdvCakeCategory(rawCat, offerDesc = "") {
  const base = String(rawCat || "").trim();
  if (base && !/интернет-магазин/i.test(base)) return base;
  const text = String(offerDesc || "").toLowerCase();
  if (/косметик|парфюм|уход\s+за|волос|макияж|крем|бьюти/i.test(text)) return "Косметика и парфюмерия";
  if (/аптек|витамин|лекарств|здоров|ортопед|оптик|линз|медиц/i.test(text)) return "Аптека и здоровье";
  if (/электроник|бытов\w*\s+техник|смартфон|ноутбук|инструмент|принтер|гаджет/i.test(text)) return "Электроника и техника";
  if (/книг|издательств|литератур|аудиокниг/i.test(text)) return "Книги";
  if (/одежд|обув|бель[её]|гардероб|плать|кроссовк|трикотаж/i.test(text)) return "Одежда и обувь";
  if (/мебел|посуд|кухн|текстил|интерьер|для\s+дом|ремонт|освещен/i.test(text)) return "Всё для дома";
  if (/детск|игрушк|малыш|подгузник/i.test(text)) return "Детские товары";
  if (/суши|ролл|пицц|ресторан|доставк\w*\s+ед/i.test(text)) return "Доставка из ресторанов";
  if (/продукт|супермаркет|бакале|зоотовар|корм/i.test(text)) return "Доставка продуктов";
  if (/спорт|фитнес|тренировк|велосипед|туризм/i.test(text)) return "Спорт и отдых";
  if (/автомобил|шин[аы]|диск[и]?|запчаст/i.test(text)) return "Автотовары";
  return base || "Магазины и сервисы";
}

function buildAdvCakeLegal(explicitMarking, offerMeta, erid) {
  const marked = String(explicitMarking || "").trim();
  if (marked) {
    if (!erid || /\berid\b/i.test(marked)) return marked;
    return `${marked.replace(/[.\s,]+$/, "")}, erid: ${erid}`;
  }
  const adv = offerMeta?.advertiser;
  if (adv?.entity_name) {
    const tin = adv.entity_tin ? `, ИНН ${String(adv.entity_tin).trim()}` : "";
    return `Реклама. ${String(adv.entity_name).trim()}${tin}${erid ? `, erid: ${erid}` : ""}`;
  }
  return erid ? `Реклама. erid: ${erid}` : "";
}

function isRussianOfferAllowed(offerMeta) {
  if (!offerMeta) return true;
  if (offerMeta.active === false || offerMeta.available === false) return false;
  if (offerMeta.country && String(offerMeta.country).toUpperCase() !== "RU") return false;
  if (offerMeta.currency && String(offerMeta.currency).toUpperCase() !== "RUB") return false;
  if (Array.isArray(offerMeta.geos) && offerMeta.geos.length > 0) {
    const geos = offerMeta.geos.map((g) => String(typeof g === "string" ? g : g?.name || "").toUpperCase());
    if (!geos.includes("RU")) return false;
  }
  return true;
}

export function parseCpaFeed(rawText, options = {}) {
  const { source = "auto", nowMs = Date.now(), offers = [], promotions = [] } = options;
  const offerMetaById = offers instanceof Map
    ? offers
    : new Map((Array.isArray(offers) ? offers : []).map((o) => [String(o.id), o]));
  const trimmed = rawText.trim();
  const rawItems = [];
  const seenPromotionIds = new Set();

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const json = JSON.parse(trimmed);
    for (const it of extractItemsFromJson(json)) {
      if (!it || typeof it !== "object") continue;
      if (it.active === false || (it.status && String(it.status).toLowerCase() !== "active")) continue;
      const startTs = parseDateMs(it.date_start || it.start_date, "start");
      if (Number.isNaN(startTs) || (startTs !== null && startTs > nowMs)) continue;

      const offerObj = it.offer && typeof it.offer === "object" ? it.offer : {};
      const brandObj = it.brand && typeof it.brand === "object" ? it.brand : {};
      const shopObj = it.shop && typeof it.shop === "object" ? it.shop : {};

      const campaignId = String(
        it.offer_id || offerObj.id || it.brand_id || brandObj.id || it.program_id || stableNumericHash(it.offer_name || "brand")
      );
      const offerMeta = offerMetaById.get(campaignId);
      if (!isRussianOfferAllowed(offerMeta)) continue;

      const campaignName =
        it.offer_name ||
        offerMeta?.name ||
        offerObj.name ||
        it.brand_name ||
        brandObj.name ||
        it.shop_name ||
        shopObj.name ||
        it.advertiser ||
        it.program_name ||
        "";
      const site =
        offerMeta?.website_url ||
        it.offer_url ||
        it.site ||
        it.site_url ||
        offerObj.url ||
        offerObj.site ||
        brandObj.url ||
        "";
      const logo = offerMeta?.thumbnail || it.logo || offerObj.logo || brandObj.logo || it.image || "";
      const category = inferAdvCakeCategory(offerMeta?.category?.name || it.category || offerObj.category, offerMeta?.description);
      const about = offerMeta?.description ? String(offerMeta.description).trim() : "";

      // In Adv.Cake v2 /promocodes, `it.name` stores the promo code and `it.short_name` stores the headline.
      const isAdvCakeV2 = Boolean(source === "advcake" && (it.referral_link || it.short_name !== undefined || it.ad_marking !== undefined));
      const rawCode = String(
        it.promocode || it.code || it.promo_code || (isAdvCakeV2 ? it.name : "") || ""
      ).trim();
      const code = rawCode && !/не\s*требуетс|без\s*промокод|none|null/i.test(rawCode) ? rawCode : "";
      const title = it.title || it.short_name || it.promotion?.title || it.description || (!isAdvCakeV2 ? it.name : "") || "";
      const desc = it.description || it.conditions || it.terms || title;

      const link = it.referral_link || it.gotolink || it.link || it.short_link || it.tracking_url || it.url || it.landing?.link || "";
      const dateEnd = it.date_end || it.end_date || it.expires_at || it.valid_to || "";
      const erid = String(it.erid || (link.match(/[?&]erid=([A-Za-z0-9_-]+)/i) || [])[1] || "").trim();
      const legal = buildAdvCakeLegal(
        it.ad_marking || it.legal_info || it.advertiser_legal_info || it.ord_text || offerObj.legal_info,
        offerMeta,
        erid,
      );
      const discount = it.discount || it.benefit || "";
      const repeatRaw = it.customer_type || it.client_type || "";
      const repeatOrder =
        it.for_repeat === true || /existing|repeat|повтор/i.test(String(repeatRaw))
          ? true
          : it.for_new === true || /new|перв/i.test(String(repeatRaw))
            ? false
            : null;

      if (it.promotion?.id) seenPromotionIds.add(String(it.promotion.id));
      rawItems.push({
        id: String(it.id || it.coupon_id || stableNumericHash(`${campaignId}:${title}:${code}`)),
        campaignId,
        campaignName,
        site,
        logo,
        category,
        about,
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
        requireStrictErid: isAdvCakeV2,
      });
    }

    // Optional Adv.Cake /promotions list: code-free offers not already represented in /promocodes
    for (const p of Array.isArray(promotions) ? promotions : []) {
      if (!p || typeof p !== "object") continue;
      if (p.active !== true || String(p.status || "").toLowerCase() !== "active") continue;
      if (seenPromotionIds.has(String(p.id))) continue;
      if (p.has_disposable_promocodes || (Array.isArray(p.promocodes) && p.promocodes.length > 0)) continue;

      const startTs = parseDateMs(p.date_start || p.start_date, "start");
      if (Number.isNaN(startTs) || (startTs !== null && startTs > nowMs)) continue;

      const campaignId = String(p.offer_id || "");
      const offerMeta = offerMetaById.get(campaignId);
      if (!isRussianOfferAllowed(offerMeta)) continue;

      const campaignName = p.offer_name || offerMeta?.name || "";
      const title = p.title || "";
      const desc = p.description || title;
      if (!campaignName || !title) continue;
      if (/(?:по\s+промокоду|введите\s+промокод|примените\s+промокод|с\s+промокодом)/iu.test(`${title} ${desc}`)) continue;

      const validLanding = (Array.isArray(p.landings) ? p.landings : []).find((l) => {
        const href = String(l?.link || "").trim();
        const m = href.match(/[?&]erid=([^&]+)/i)?.[1] || "";
        return /^https:\/\//i.test(href) && VALID_ERID_RE.test(m);
      });
      if (!validLanding) continue;

      const link = String(validLanding.link).trim();
      const erid = (link.match(/[?&]erid=([^&]+)/i) || [])[1] || "";
      rawItems.push({
        id: String(p.id || stableNumericHash(`${campaignId}:${title}`)),
        campaignId,
        campaignName,
        site: offerMeta?.website_url || "",
        logo: offerMeta?.thumbnail || "",
        category: inferAdvCakeCategory(offerMeta?.category?.name, offerMeta?.description),
        about: offerMeta?.description ? String(offerMeta.description).trim() : "",
        legal: buildAdvCakeLegal(p.ad_marking, offerMeta, erid),
        title,
        desc,
        code: "",
        link,
        dateEnd: p.date_end || "",
        erid,
        discount: "",
        repeatOrder: null,
        regions: "",
        requireStrictErid: true,
      });
    }
  } else if (/<gdeslon-coupons\b/i.test(trimmed)) {
    const categoryById = new Map();
    const catsBlock = trimmed.match(/<coupon-categories>([\s\S]*?)<\/coupon-categories>/i)?.[1] || "";
    for (const cm of catsBlock.matchAll(/<coupon-category>([\s\S]*?)<\/coupon-category>/gi)) {
      const cid = getTag(cm[1], "id");
      const cname = getTag(cm[1], "name");
      if (cid && cname) categoryById.set(cid, cname);
    }

    const merchantById = new Map();
    for (const mm of trimmed.matchAll(/<merchant>([\s\S]*?)<\/merchant>/gi)) {
      const mbody = mm[1];
      const mbodyNoCats = mbody.replace(/<categories>[\s\S]*?<\/categories>/gi, "");
      const mid = getTag(mbodyNoCats, "id");
      if (!mid) continue;
      const murl = getTag(mbodyNoCats, "url");
      const mname = getTag(mbodyNoCats, "name") || normalizeHost(murl);
      const rawLogo = getTag(mbody, "big") || getTag(mbody, "regular") || getTag(mbody, "small");
      const logo = rawLogo
        ? rawLogo.startsWith("http")
          ? rawLogo
          : `https://www.gdeslon.ru${rawLogo.startsWith("/") ? "" : "/"}${rawLogo}`
        : "";
      merchantById.set(mid, { id: mid, name: mname, site: murl, logo });
    }

    for (const m of trimmed.matchAll(/<coupon>([\s\S]*?)<\/coupon>/gi)) {
      const body = m[1];
      const bodyNoCats = body.replace(/<coupon-categories>[\s\S]*?<\/coupon-categories>/gi, "");
      const id = getTag(bodyNoCats, "id");
      const merchantId = getTag(bodyNoCats, "merchant-id");
      const merchant = merchantById.get(merchantId);
      if (!merchant) continue;
      const rawCode = getTag(body, "code");
      const code = rawCode && !/не\s*требуетс|без\s*промокод|none/i.test(rawCode) ? rawCode.trim() : "";
      const rawLink = (code ? getTag(body, "url-with-code") : "") || getTag(body, "url");
      const link = rawLink.replace(/^http:\/\//i, "https://");
      const erid = (link.match(/[?&]erid=([A-Za-z0-9_-]+)/i) || [])[1] || "";
      const rawLegal = getTag(body, "tagging_ads");
      const legal = rawLegal.replace(/\berid\s+([a-z0-9]{8,40})\b/i, "erid: $1");
      const title = getTag(body, "name") || getTag(body, "description");
      const desc = getTag(body, "instruction") || getTag(body, "description") || title;
      const dateEnd = getTag(body, "finish-at");
      const catId = getTag(body, "coupon-categories").match(/<id>(\d+)<\/id>/i)?.[1] || "";
      const rawCat = categoryById.get(catId) || "";

      rawItems.push({
        id: id || String(stableNumericHash(`${merchantId}:${title}:${code}`)),
        campaignId: merchantId,
        campaignName: merchant.name,
        site: merchant.site,
        logo: merchant.logo,
        category: inferAdvCakeCategory(rawCat, `${title} ${desc}`),
        about: "",
        legal,
        title,
        desc,
        code,
        link,
        dateEnd,
        erid,
        discount: "",
        repeatOrder: null,
        regions: "",
        requireStrictErid: true,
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
        category: "",
        about: "",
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
        requireStrictErid: false,
      });
    }
  }

  const buckets = new Map();
  for (const item of rawItems) {
    if (!item.campaignName || !item.title || !item.link) continue;
    if (item.requireStrictErid) {
      if (!/^https:\/\//i.test(item.link) || !VALID_ERID_RE.test(item.erid)) continue;
      const legalToken = String(item.legal || "").match(/\berid\s*[:=]\s*([a-z0-9]{8,40})\b/i)?.[1];
      if (legalToken && legalToken !== item.erid) continue;
    }
    const regStr = Array.isArray(item.regions) ? item.regions.join(",") : String(item.regions || "");
    if (regStr && !/\bRU\b|росси/i.test(regStr)) continue;
    const endTs = parseDateMs(item.dateEnd);
    if (Number.isNaN(endTs) || (endTs !== null && endTs < nowMs)) continue;

    const key = `${source}:${item.campaignId}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        source,
        campaignId: item.campaignId,
        campaignName: item.campaignName.trim(),
        site: item.site,
        logo: item.logo,
        category: item.category || "Магазины и сервисы",
        about: item.about || "",
        legal: item.legal,
        promocodes: [],
        links: [],
      });
    }

    const bucket = buckets.get(key);
    const dateRu = formatDateRu(item.dateEnd);

    if (item.code) {
      if (!bucket.promocodes.some((p) => p.code.toLowerCase() === item.code.toLowerCase())) {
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
          ord_custom_text: item.legal || undefined,
        });
      }
    }
  }

  return Array.from(buckets.values());
}

async function fetchWithRetry(url) {
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    "Accept-Language": "ru-RU,ru;q=0.9",
  };
  let lastError = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(25000) });
      if ([429, 502, 503, 504].includes(res.status) && attempt < 5) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < 5) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function fetchAndParseGetbloggerPromoSite(baseUrl) {
  const res = await fetchWithRetry(baseUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status} при загрузке promo.getblogger.ru`);
  const indexHtml = await res.text();

  const brandIds = Array.from(new Set([...indexHtml.matchAll(/\?brands=(\d+)/g)].map((m) => m[1])));
  const buckets = [];
  const baseObj = new URL(baseUrl);

  for (const bid of brandIds) {
    const brandUrl = `${baseObj.origin}${baseObj.pathname}?brands=${bid}`;
    const bRes = await fetchWithRetry(brandUrl);
    if (!bRes.ok) continue;
    const html = await bRes.text();

    // Извлекаем имя бренда из <title> или заголовка секции
    const hTitle = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "";
    const brandNameRaw = decodeXml(hTitle.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());

    const promocodes = [];
    const links = [];

    for (const blockMatch of html.matchAll(/<div class="actions-grid-item">([\s\S]*?)(?=<div class="actions-grid-item">|<\/main>|<footer|$)/gi)) {
      const block = blockMatch[1];
      const titleRaw = (block.match(/<h4[^>]*actions-grid-item__title[^>]*>([\s\S]*?)<\/h4>/i) || [])[1] || "";
      const title = decodeXml(titleRaw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      const code = (block.match(/data-clipboard-text="([^"]+)"/i) || [])[1] || "";
      const link = (block.match(/href="(https?:\/\/gtblg\.ru\/[^"]+)"/i) || [])[1] || "";
      const offerId = (block.match(/data-ym-offer-id="(\d+)"/i) || [])[1] || String(stableNumericHash(`${bid}:${title}:${code}`));

      if (!title || !link) continue;
      const cleanBrand = brandNameRaw || title.split(/[—–-]/)[0].trim() || `Brand #${bid}`;

      if (code) {
        promocodes.push({
          project_id: Number(bid),
          code: code.trim(),
          is_barcode: false,
          image: "",
          comment: title,
          date: "",
          group: "",
          is_hit: false,
          is_hiting: false,
          bonus_id: Number(offerId),
          is_universal: false,
          name: title,
          promo_terms: title,
          region_promo: ["RU"],
          repeat_order: null,
          post_id: Number(offerId),
          ord_marker: "",
          ord_custom_text: "",
          discount: null,
          btn_text: null,
          link,
        });
      } else {
        links.push({
          id: Number(offerId),
          title,
          link,
          landing_terms: title,
        });
      }

      if (!buckets.some((b) => b.campaignId === bid)) {
        buckets.push({
          source: "getblogger",
          campaignId: bid,
          campaignName: cleanBrand,
          site: "",
          logo: "",
          legal: "",
          promocodes,
          links,
        });
      }
    }
  }
  return buckets;
}

const EXCLUDED_CPA_HOSTS = new Set([
  "flor2u.ru", "winlab.ru", "winelab.ru", "amwine.ru", "ast.wine", "delimobil.ru", "ulybatl.ru",
]);
const EXCLUDED_CPA_NAMES = new Set([
  "flor2u", "flor2u.ru", "winlab", "winelab", "amwine", "amwine.ru", "ast.wine", "ast-wine", "delimobil", "ulybatl",
]);

/** Returns true when a CPA store is legally or editorially banned from catalog publication. */
export function isExcludedCpaCampaign(name, site = "") {
  const normName = String(name || "").toLowerCase().trim();
  const host = normalizeHost(site);
  const root = rootHost(site);
  return EXCLUDED_CPA_NAMES.has(normName) || EXCLUDED_CPA_HOSTS.has(host) || EXCLUDED_CPA_HOSTS.has(root);
}
const CANONICAL_HOST_DISPLAY_NAMES = {
  "tutu.ru": "Туту",
};

function collectActiveExistingRoots(perfluencePath, suppPath, currentBaseOffset) {
  const names = new Set();
  const hosts = new Set();
  const rootHosts = new Set();
  const existingByName = new Map();
  const existingByRootHost = new Map();
  const hasOffers = (item) =>
    (item?.groups || []).some((g) => (g.promocodes?.length || 0) > 0 || (g.links_for_subscribers?.length || 0) > 0);

  const registerItem = (item, includeInPrimary) => {
    const p = item?.project || {};
    const name = String(p.name || "").trim();
    const normName = name.toLowerCase();
    const host = normalizeHost(p.site || "");
    const root = rootHost(p.site || "");
    const codes = new Set(
      (item?.groups || [])
        .flatMap((g) => g.promocodes || [])
        .map((c) => String(c?.code || "").trim().toUpperCase())
        .filter(Boolean),
    );
    if (includeInPrimary) {
      if (normName) names.add(normName);
      if (host) hosts.add(host);
    }
    if (root) rootHosts.add(root);

    const mergeRecord = (map, key) => {
      if (!key) return;
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { name, site: p.site || "", category: p.category_name || "", codes: new Set(codes) });
      } else {
        for (const c of codes) prev.codes.add(c);
        if (!prev.name && name) prev.name = name;
      }
    };
    mergeRecord(existingByName, normName);
    mergeRecord(existingByRootHost, root);
  };

  if (fs.existsSync(perfluencePath)) {
    const pf = JSON.parse(fs.readFileSync(perfluencePath, "utf8"));
    for (const item of pf?.data || []) {
      const id = item?.project?.id || 0;
      if (!hasOffers(item)) continue;
      if (id >= currentBaseOffset && id < currentBaseOffset + 1_000_000) continue;
      registerItem(item, id < 7_000_000);
    }
  }

  if (fs.existsSync(suppPath)) {
    const supp = JSON.parse(fs.readFileSync(suppPath, "utf8"));
    for (const item of Array.isArray(supp) ? supp : []) {
      const id = item?.project?.id || item?.project_id || 0;
      if (!hasOffers(item)) continue;
      if (id >= currentBaseOffset && id < currentBaseOffset + 1_000_000) continue;
      registerItem(item, false);
    }
  }

  const customPath = path.resolve("src/lib/customCoupons.ts");
  if (fs.existsSync(customPath)) {
    const customSrc = fs.readFileSync(customPath, "utf8");
    for (const m of customSrc.matchAll(/site:\s*["'](https?:\/\/[^"']+)["']/g)) {
      const root = rootHost(m[1]);
      if (root) rootHosts.add(root);
    }
  }

  return { names, hosts, rootHosts, existingByName, existingByRootHost };
}

async function main() {
  const args = process.argv.slice(2);
  const srcIdx = args.indexOf("--source");
  const urlIdx = args.indexOf("--url");
  const fileIdx = args.indexOf("--file");
  const dryRun = args.includes("--dry-run");

  const source = srcIdx >= 0 ? args[srcIdx + 1] : "auto";
  const rawFeedUrl =
    urlIdx >= 0
      ? args[urlIdx + 1]
      : source === "advcake"
        ? process.env.ADVCAKE_FEED_URL
        : source === "getblogger"
          ? process.env.GETBLOGGER_FEED_URL
          : source === "gdeslon"
            ? process.env.GDESLON_FEED_URL ||
              (process.env.GDESLON_API_TOKEN
                ? `https://www.gdeslon.ru/api/coupons.xml?api_token=${process.env.GDESLON_API_TOKEN.trim()}`
                : "")
            : "";
  const feedUrl = String(rawFeedUrl || "")
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/[\r\n]+/g, "");
  const feedFile = fileIdx >= 0 ? args[fileIdx + 1] : "";

  if (!feedUrl && !feedFile) {
    console.error("Укажите --url <URL> или --file <PATH>");
    process.exit(1);
  }

  let parsed = [];
  if (!feedFile && feedUrl.includes("promo.getblogger.ru")) {
    parsed = await fetchAndParseGetbloggerPromoSite(feedUrl);
  } else if (!feedFile && source === "advcake" && /api\.advcake\.ru/i.test(feedUrl)) {
    const urlObj = new URL(feedUrl);
    const pass = urlObj.searchParams.get("pass") || "";
    const offersUrl = `${urlObj.origin}/offers?pass=${encodeURIComponent(pass)}&limit=3000`;
    const promosUrl = `${urlObj.origin}/promotions?pass=${encodeURIComponent(pass)}&limit=3000`;

    const offersRes = await fetchWithRetry(offersUrl);
    const offersJson = offersRes.ok ? await offersRes.json() : { data: [] };
    await new Promise((r) => setTimeout(r, 700));

    const pcRes = await fetchWithRetry(feedUrl);
    if (!pcRes.ok) throw new Error(`HTTP ${pcRes.status} при загрузке фида (${source})`);
    const rawText = await pcRes.text();
    await new Promise((r) => setTimeout(r, 700));

    const prRes = await fetchWithRetry(promosUrl);
    const prJson = prRes.ok ? await prRes.json() : { data: [] };

    parsed = parseCpaFeed(rawText, {
      source,
      offers: offersJson.data || [],
      promotions: prJson.data || [],
    });
  } else {
    let rawText = "";
    if (feedFile) {
      rawText = fs.readFileSync(path.resolve(feedFile), "utf8");
    } else {
      const res = await fetchWithRetry(feedUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status} при загрузке фида (${source})`);
      rawText = await res.text();
    }
    parsed = parseCpaFeed(rawText, { source });
  }
  const perfluencePath = path.resolve("src/data/perfluence-feed.json");
  const suppPath = path.resolve("src/data/supplemental-projects.json");
  const baseOffset = source === "getblogger" ? 7000000 : source === "gdeslon" ? 10000000 : 8000000;
  const { names: perfluenceNames, hosts: perfluenceHosts, rootHosts: existingRootHosts, existingByName, existingByRootHost } =
    collectActiveExistingRoots(perfluencePath, suppPath, baseOffset);

  const existingSupp = fs.existsSync(suppPath) ? JSON.parse(fs.readFileSync(suppPath, "utf8")) : [];
  const suppById = new Map();
  for (const p of existingSupp) {
    const pid = Number(p.project?.id || p.project_id || 0);
    // Prune stale entries for the source being refreshed once new items are parsed
    if (source !== "auto" && parsed.length > 0 && pid >= baseOffset && pid < baseOffset + 1_000_000) {
      continue;
    }
    suppById.set(String(pid), p);
  }

  let added = 0;
  let skippedExisting = 0;
  let skippedBlocked = 0;
  let codes = 0;
  let links = 0;

  for (const camp of parsed) {
    const normName = camp.campaignName.toLowerCase().trim();
    const host = normalizeHost(camp.site || "");
    const root = rootHost(camp.site || "");
    if (isExcludedCpaCampaign(camp.campaignName, camp.site)) {
      skippedBlocked++;
      continue;
    }
    const isExistingStore =
      perfluenceNames.has(normName) ||
      (host && perfluenceHosts.has(host)) ||
      ((source === "advcake" || source === "gdeslon") && root && existingRootHosts.has(root));

    let effectivePromocodes = camp.promocodes;
    let effectiveLinks = camp.links;
    let matchedExisting = null;

    if (isExistingStore) {
      matchedExisting = existingByName.get(normName) || (root ? existingByRootHost.get(root) : null);
      if ((source === "gdeslon" || source === "advcake") && matchedExisting && matchedExisting.name) {
        // Supplement existing store ONLY with unique real promo codes not yet in catalog.
        effectivePromocodes = camp.promocodes.filter((p) => {
          const normCode = String(p.code || "").trim().toUpperCase();
          return normCode.length >= 3 && !matchedExisting.codes.has(normCode);
        });
        effectiveLinks = [];
        if (effectivePromocodes.length === 0) {
          skippedExisting++;
          continue;
        }
      } else {
        skippedExisting++;
        continue;
      }
    }

    const displayName =
      matchedExisting?.name || (root && CANONICAL_HOST_DISPLAY_NAMES[root]) || camp.campaignName;
    const syntheticId = baseOffset + (Number(camp.campaignId) || stableNumericHash(camp.campaignName));
    codes += effectivePromocodes.length;
    links += effectiveLinks.length;

    if (!suppById.has(String(syntheticId))) added++;
    const groups = [
      ...effectivePromocodes.map((p) => ({
        links_for_subscribers: [
          {
            id: p.bonus_id,
            title: p.name,
            link: p.link,
            landing_terms: p.promo_terms,
          },
        ],
        landing: [],
        promocodes: [p],
        has_widget_subscribers_promo: false,
        widget_subscribers_codes_count: 0,
        widget_subscriber_codes: [],
      })),
      ...effectiveLinks.map((l) => ({
        links_for_subscribers: [l],
        landing: [],
        promocodes: [
          {
            project_id: syntheticId,
            code: "",
            is_barcode: false,
            image: "",
            comment: l.landing_terms || l.title,
            date: l.date_end || "",
            group: "",
            is_hit: false,
            is_hiting: false,
            bonus_id: l.id,
            is_universal: true,
            name: l.title,
            promo_terms: l.landing_terms || l.title,
            region_promo: ["RU"],
            repeat_order: null,
            post_id: l.id,
            ord_marker: l.erid || "",
            ord_custom_text: l.ord_custom_text || camp.legal || "",
            discount: null,
            btn_text: null,
            link: l.link,
          },
        ],
        has_widget_subscribers_promo: false,
        widget_subscribers_codes_count: 0,
        widget_subscriber_codes: [],
      })),
    ];

    suppById.set(String(syntheticId), {
      project: {
        id: syntheticId,
        logo: camp.logo || "",
        name: displayName,
        category_name: matchedExisting?.category || camp.category || "Магазины и сервисы",
        product_info: camp.about || camp.legal || "",
        site: matchedExisting?.site || camp.site || "",
        regions: ["Россия"],
      },
      groups,
    });
  }

  console.log(
    `[${source}] Кампаний в фиде: ${parsed.length}, добавлено/обновлено: ${added}, пропущено дублей: ${skippedExisting}, заблокировано: ${skippedBlocked}, кодов: ${codes}, акций: ${links}`,
  );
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
