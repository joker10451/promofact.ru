#!/usr/bin/env node

/**
 * scripts/import-admitad-xml.mjs
 *
 * Универсальный импортёр купонов и акций из XML-фида Admitad / Adv.Cake
 * (URL из кабинета вебмастера или локальный XML-файл) в src/data/supplemental-projects.json.
 *
 * Использование:
 *   node scripts/import-admitad-xml.mjs --url "https://export.admitad.com/..." [--dry-run]
 *   node scripts/import-admitad-xml.mjs --file "./deals.xml" [--dry-run]
 */

import fs from "node:fs";
import path from "node:path";
import retiredAdmitadXmlProjects from "../src/data/retired-admitad-xml-projects.json" with { type: "json" };

function decodeXmlEntities(str) {
  if (!str) return "";
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

function getTag(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : "";
}

function getAttr(block, tag, attr) {
  const re = new RegExp(`<${tag}[^>]*\\b${attr}=["']([^"']+)["']`, "i");
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : "";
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

export function parseAdmitadXmlFeed(xmlText, nowMs = Date.now()) {
  const couponsMap = new Map();
  const campaignsMap = new Map();

  // 1. Собираем справочник кампаний/офферов (<advcampaign id="..."> или <offer id="...">)
  for (const m of xmlText.matchAll(/<(?:advcampaign|campaign)\b[^>]*\bid=["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:advcampaign|campaign)>/gi)) {
    const id = m[1].trim();
    const body = m[2];
    const name = getTag(body, "name") || getTag(body, "title");
    const site = getTag(body, "site") || getTag(body, "site_url") || getTag(body, "url");
    const logo = getTag(body, "logo") || getTag(body, "image");
    const legal = getTag(body, "advertiser_legal_info") || getTag(body, "legal_info");
    if (id && name) {
      campaignsMap.set(id, { id, name, site, logo, legal });
    }
  }

  // 2. Собираем купоны (<coupon id="...">...</coupon>)
  for (const m of xmlText.matchAll(/<coupon\b([^>]*)>([\s\S]*?)<\/coupon>/gi)) {
    const attrs = m[1] || "";
    const body = m[2];
    const idAttr = (attrs.match(/\bid=["']([^"']+)["']/i) || [])[1] || getTag(body, "id");
    const campId = getTag(body, "advcampaign_id") || getTag(body, "campaign_id") || getAttr(body, "advcampaign", "id");
    const campInfo = campaignsMap.get(String(campId)) || {};

    const title = getTag(body, "name") || getTag(body, "short_name") || getTag(body, "title");
    const desc = getTag(body, "description") || title;
    const rawCode = getTag(body, "promocode") || getTag(body, "code");
    const code = rawCode && !/не\s*требуетс|без\s*промокод|not\s*required|none/i.test(rawCode) ? rawCode : "";
    const gotolink = getTag(body, "gotolink") || getTag(body, "url") || getTag(body, "link");
    const dateEndRaw = getTag(body, "date_end") || getTag(body, "end_date");
    const discount = getTag(body, "discount") || "";
    const customerType = getTag(body, "customer_type").toLowerCase();
    const regionsRaw = getTag(body, "regions");
    const erid = getTag(body, "erid") || (gotolink.match(/[?&]erid=([A-Za-z0-9_-]+)/i) || [])[1] || "";

    if (!title || !gotolink || !campId) continue;
    // Если в купоне явно указаны регионы (и среди них нет RU/Россия), пропускаем
    if (regionsRaw && !/\bRU\b|росси/i.test(regionsRaw)) continue;
    const endTs = parseDateMs(dateEndRaw);
    if (endTs !== null && endTs < nowMs) continue; // фильтр просроченных

    const key = String(campId);
    if (!couponsMap.has(key)) {
      couponsMap.set(key, {
        campaignId: key,
        campaignName: campInfo.name || getTag(body, "advcampaign_name") || `Магазин #${key}`,
        site: campInfo.site || "",
        logo: campInfo.logo || getTag(body, "logo") || "",
        legal: campInfo.legal || "",
        promocodes: [],
        links: [],
      });
    }

    const bucket = couponsMap.get(key);
    const dateRu = formatDateRu(dateEndRaw);

    if (code) {
      if (!bucket.promocodes.some((p) => p.code === code)) {
        bucket.promocodes.push({
          project_id: Number(key) || key,
          code,
          is_barcode: false,
          image: "",
          comment: desc,
          date: dateRu,
          group: "",
          is_hit: false,
          is_hiting: false,
          bonus_id: Number(idAttr) || Math.floor(Math.random() * 1e7),
          is_universal: false,
          name: title,
          promo_terms: desc,
          region_promo: ["RU"],
          repeat_order: customerType === "existing" ? true : customerType === "new" ? false : null,
          post_id: Number(idAttr) || 0,
          ord_marker: erid,
          ord_custom_text: campInfo.legal || "",
          discount: discount || null,
          btn_text: null,
          link: gotolink,
        });
      }
    } else {
      if (!bucket.links.some((l) => l.link === gotolink && l.title === title)) {
        bucket.links.push({
          id: Number(idAttr) || Math.floor(Math.random() * 1e7),
          title,
          link: gotolink,
          landing_terms: desc,
          date_end: dateRu || undefined,
          erid: erid || undefined,
        });
      }
    }
  }

  return Array.from(couponsMap.values());
}

async function main() {
  const args = process.argv.slice(2);
  const urlIdx = args.indexOf("--url");
  const fileIdx = args.indexOf("--file");
  const dryRun = args.includes("--dry-run");

  const feedUrl = urlIdx >= 0 ? args[urlIdx + 1] : process.env.ADMITAD_XML_FEED_URL;
  const feedFile = fileIdx >= 0 ? args[fileIdx + 1] : "";

  if (!feedUrl && !feedFile) {
    console.error("Укажите --url <XML_URL> или --file <PATH_TO_XML>");
    process.exit(1);
  }

  let xmlText = "";
  if (feedFile) {
    xmlText = fs.readFileSync(path.resolve(feedFile), "utf8");
  } else {
    const res = await fetch(feedUrl, { headers: { "User-Agent": "PromoFact-FeedImporter/1.0" } });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} при загрузке фида`);
    }
    xmlText = await res.text();
  }

  const parsed = parseAdmitadXmlFeed(xmlText);
  const perfluencePath = path.resolve("src/data/perfluence-feed.json");
  const suppPath = path.resolve("src/data/supplemental-projects.json");

  const perfluenceNames = new Set();
  const perfluenceHosts = new Set();
  const perfluenceCodes = new Set(["REP50", "FOXFORD5", "НОЧЬ", "СМОГУ", "ХАЛВА"]); // Reserved / reviewed codes handled separately by Admitad batch
  const normalizeHost = (u) => {
    try {
      return new URL(u).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      return "";
    }
  };
  if (fs.existsSync(perfluencePath)) {
    const pf = JSON.parse(fs.readFileSync(perfluencePath, "utf8"));
    for (const item of pf?.data || []) {
      if ((item?.project?.id || 0) >= 7000000) continue; // не считаем собственные импорты дублями Perfluence
      const name = item?.project?.name?.toLowerCase().trim();
      if (name) perfluenceNames.add(name);
      const host = normalizeHost(item?.project?.site || "");
      if (host) perfluenceHosts.add(host);
    }
  }

  const existingSupp = fs.existsSync(suppPath) ? JSON.parse(fs.readFileSync(suppPath, "utf8")) : [];
  const retainedSupp = existingSupp.filter((p) =>
    !retiredAdmitadXmlProjects.includes(Number(p.project?.id ?? p.project_id)),
  );
  const suppById = new Map(retainedSupp.map((p) => [String(p.project?.id || p.project_id), p]));

  let addedProjects = 0;
  let totalCodes = 0;
  let totalLinks = 0;

  for (const camp of parsed) {
    const normName = camp.campaignName.toLowerCase().trim();
    const campHost = normalizeHost(camp.site || "");
    if (perfluenceNames.has(normName) || (campHost && perfluenceHosts.has(campHost))) continue; // не дублируем живой Perfluence

    const filteredPromos = camp.promocodes.filter((p) => !perfluenceCodes.has(String(p.code || "").toUpperCase()));
    if (filteredPromos.length === 0 && camp.links.length === 0) continue;
    camp.promocodes = filteredPromos;

    const syntheticId = 9000000 + (Number(camp.campaignId) || Math.floor(Math.random() * 100000));
    if (retiredAdmitadXmlProjects.includes(syntheticId)) continue;
    totalCodes += camp.promocodes.length;
    totalLinks += camp.links.length;

    const groups = [
      ...camp.promocodes.map((p) => ({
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
      ...camp.links.map((l) => ({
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
            ord_custom_text: camp.legal || "",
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

    const entry = {
      project: {
        id: syntheticId,
        logo: camp.logo || "",
        name: camp.campaignName,
        category_name: "Магазины и сервисы",
        product_info: camp.legal || "",
        site: camp.site || "",
        regions: ["Россия"],
      },
      groups,
    };

    if (!suppById.has(String(syntheticId))) {
      addedProjects++;
    }
    suppById.set(String(syntheticId), entry);
  }

  console.log(`Разобрано кампаний из XML: ${parsed.length}`);
  console.log(`Новых кампаний (без дублей с Perfluence): ${addedProjects}, кодов: ${totalCodes}, акций: ${totalLinks}`);

  if (!dryRun && (suppById.size > 0 || retainedSupp.length !== existingSupp.length)) {
    const out = Array.from(suppById.values());
    fs.writeFileSync(suppPath, JSON.stringify(out, null, 2), "utf8");
    console.log(`Сохранено в ${suppPath}`);
  } else if (dryRun) {
    console.log("DRY RUN: файл не изменён.");
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  main().catch((err) => {
    console.error("Ошибка импорта XML:", err);
    process.exit(1);
  });
}
