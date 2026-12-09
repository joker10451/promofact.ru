import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BANNERS_DIR = path.join(process.cwd(), "data", "banners");
const BRANDS_DIR = path.join(process.cwd(), "public", "brands");

function escapeBannerHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripLeadingEmoji(str) {
  return String(str || "")
    .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/gu, "")
    .trim();
}

function preventWidowUnits(str) {
  return String(str || "")
    .replace(/(\d)\s+(₽|%|руб\.?|дн(?:я|ей)|мес\.?|г\.)/giu, "$1\u00A0$2")
    .replace(/(^|[^\p{L}])(от|до|на|за|в|и|к|с)\s+(\d)/giu, "$1$2\u00A0$3");
}

const BRAND_PROFILES = [
  { match: /яндекс\s*еда|yandex-eda/i, slug: "yandex-eda", bg: "#FFFDF5", surface: "#FFFFFF", accent: "#FCE000", accentText: "#141414", ink: "#141414", muted: "#57534E", border: "#EFE6C2" },
  { match: /яндекс\s*лавка|lavka/i, slug: "yandeks-lavka", bg: "#FAF8FF", surface: "#FFFFFF", accent: "#6D28D9", accentText: "#FFFFFF", ink: "#18181B", muted: "#52525B", border: "#E9E3F5" },
  { match: /вкусвилл|vkusvill/i, slug: "vkusvill-dostavka", bg: "#F4FAF6", surface: "#FFFFFF", accent: "#1F8E52", accentText: "#FFFFFF", ink: "#14261C", muted: "#4B6356", border: "#D6EBDD" },
  { match: /магнит|magnit/i, slug: "magnit-dostavka", bg: "#FFF7F7", surface: "#FFFFFF", accent: "#E31E24", accentText: "#FFFFFF", ink: "#1F1414", muted: "#665252", border: "#F4D6D7" },
  { match: /перекр[её]сток|perekrestok/i, slug: "perekrestok-dostavka", bg: "#F3FAF5", surface: "#FFFFFF", accent: "#009B4D", accentText: "#FFFFFF", ink: "#14261A", muted: "#4B6353", border: "#D3EBDC" },
  { match: /додо|dodo/i, slug: "dodo-pizza", bg: "#FFF8F3", surface: "#FFFFFF", accent: "#FF6900", accentText: "#FFFFFF", ink: "#1F1712", muted: "#6B574C", border: "#F5DFCE" },
  { match: /золот[оа]е?\s*яблок|zolotoe/i, slug: "zolotoe-yabloko", bg: "#F7FAEC", surface: "#FFFFFF", accent: "#18181B", accentText: "#D4FF2A", ink: "#141414", muted: "#52525B", border: "#DDE7BA" },
  { match: /отелло|otello/i, slug: "otello", bg: "#F5F8FF", surface: "#FFFFFF", accent: "#2563EB", accentText: "#FFFFFF", ink: "#111827", muted: "#4B5563", border: "#D7E3FC" },
  { match: /л[эе]туаль|letual/i, slug: "letual", bg: "#F5F7FC", surface: "#FFFFFF", accent: "#1E3A8A", accentText: "#FFFFFF", ink: "#111827", muted: "#4B5563", border: "#DCE3F3" },
  { match: /мегамаркет|megamarket/i, slug: "megamarket", bg: "#F5F3FF", surface: "#FFFFFF", accent: "#7C3AED", accentText: "#FFFFFF", ink: "#18181B", muted: "#52525B", border: "#E3DCF8" },
  { match: /самокат|samokat/i, slug: "samokat", bg: "#FFF5F7", surface: "#FFFFFF", accent: "#FF335F", accentText: "#FFFFFF", ink: "#1F1216", muted: "#664D53", border: "#FAD4DC" },
  { match: /тануки|tanuki/i, slug: "tanukifamily", bg: "#FFF7F5", surface: "#FFFFFF", accent: "#DC2626", accentText: "#FFFFFF", ink: "#1F1514", muted: "#64514F", border: "#F5D7D4" },
  { match: /сбер|sber/i, slug: "sberprime", bg: "#F2FAF5", surface: "#FFFFFF", accent: "#21A038", accentText: "#FFFFFF", ink: "#132617", muted: "#4A614F", border: "#CFEBD8" },
];

const DEFAULT_PROFILE = {
  slug: "",
  bg: "#F6F7F9",
  surface: "#FFFFFF",
  accent: "#18181B",
  accentText: "#FFFFFF",
  ink: "#18181B",
  muted: "#52525B",
  border: "#E4E4E7",
};

function resolveBrandProfile(storeSlug, storeName) {
  const haystack = `${storeSlug || ""} ${storeName || ""}`;
  return BRAND_PROFILES.find((p) => p.match.test(haystack)) || DEFAULT_PROFILE;
}

function loadBrandLogoDataUrl(slugCandidates = []) {
  for (const slug of slugCandidates) {
    if (!slug) continue;
    for (const ext of ["png", "webp", "jpg", "svg"]) {
      const candidate = path.join(BRANDS_DIR, `${slug}.${ext}`);
      if (fs.existsSync(candidate)) {
        const mime = ext === "svg" ? "image/svg+xml" : ext === "jpg" ? "image/jpeg" : `image/${ext}`;
        const b64 = fs.readFileSync(candidate).toString("base64");
        return `data:${mime};base64,${b64}`;
      }
    }
  }
  return "";
}

/**
 * Генерирует HTML-разметку горизонтальной карточки (`1200×760`) без шаблонного неона:
 * - чистый светлый фон в цветах бренда и реальный логотип из `public/brands/`;
 * - для обычных промокодов (`mode: "promo"`) — аккуратный блок с кодом;
 * - для подборок без кода (`mode: "editorial"`) — редакционная карточка без блока «Ваш промокод».
 */
export function buildBannerHtml({
  storeName,
  storeSlug = "",
  code,
  bonus,
  bgImageUrl = "",
  badgeText = "АКТУАЛЬНО",
  mode,
  ctaLabel = "Все предложения на ПромоФакте",
  ctaHint = "Условия и сроки действия в одном списке",
  ctaPill = "promofact.ru →",
  logoDataUrl = "",
}) {
  const effectiveMode = mode || (code ? "promo" : "editorial");
  const isEditorial = effectiveMode === "editorial";
  const profile = resolveBrandProfile(storeSlug, storeName);
  const resolvedLogo = logoDataUrl || loadBrandLogoDataUrl([storeSlug, profile.slug]);

  const safeStore = escapeBannerHtml(stripLeadingEmoji(storeName || "ПромоФакт"));
  const cleanBadge = stripLeadingEmoji(badgeText || "АКТУАЛЬНО");
  const safeBadge = escapeBannerHtml(cleanBadge || "ПРОМОКОД");
  const safeBonus = escapeBannerHtml(preventWidowUnits(bonus || ""));
  const safeCode = escapeBannerHtml(code || "");
  const safeCtaLabel = escapeBannerHtml(ctaLabel);
  const safeCtaHint = escapeBannerHtml(ctaHint);
  const safeCtaPill = escapeBannerHtml(isEditorial ? (ctaPill || code || "promofact.ru →") : code);

  const logoHtml = resolvedLogo
    ? `<img class="brand-logo" src="${resolvedLogo}" alt="${safeStore}" />`
    : `<div class="brand-monogram">${escapeBannerHtml((stripLeadingEmoji(storeName) || "П").slice(0, 1).toUpperCase())}</div>`;

  const bgOverride = bgImageUrl
    ? `<img class="photo-bg" src="${escapeBannerHtml(bgImageUrl)}" alt="" /><div class="photo-scrim"></div>`
    : "";

  const bottomCardHtml = isEditorial
    ? `
    <div class="ticket-card">
      <div class="ticket-info">
        <span class="ticket-label">${safeCtaLabel}</span>
        <span class="ticket-hint">${safeCtaHint}</span>
      </div>
      <div class="editorial-pill">${safeCtaPill}</div>
    </div>`
    : `
    <div class="ticket-card">
      <div class="ticket-info">
        <span class="ticket-label">Ваш промокод:</span>
        <span class="ticket-hint">Скопируйте из текста поста и укажите в корзине</span>
      </div>
      <div class="ticket-code">${safeCode}</div>
    </div>`;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: "Segoe UI", Inter, Roboto, -apple-system, BlinkMacSystemFont, Arial, sans-serif; }
    body {
      width: 1200px;
      height: 760px;
      position: relative;
      background: ${profile.bg};
      color: ${profile.ink};
      overflow: hidden;
      display: flex;
      padding: 44px 52px;
    }
    .photo-bg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0.14;
    }
    .photo-scrim {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.92) 100%);
    }
    .frame {
      position: relative;
      z-index: 2;
      width: 100%;
      height: 100%;
      background: ${profile.surface};
      border: 2px solid ${profile.border};
      border-radius: 32px;
      overflow: hidden;
      padding: 44px 48px 34px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: 0 18px 48px rgba(15, 23, 42, 0.06);
    }
    .accent-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 8px;
      background: ${profile.accent};
    }
    .header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
      margin-top: 4px;
    }
    .brand-block {
      display: flex;
      align-items: center;
      gap: 18px;
    }
    .brand-logo {
      width: 68px;
      height: 68px;
      border-radius: 18px;
      object-fit: contain;
      background: #ffffff;
      border: 1.5px solid ${profile.border};
      padding: 6px;
    }
    .brand-monogram {
      width: 68px;
      height: 68px;
      border-radius: 18px;
      background: ${profile.accent};
      color: ${profile.accentText};
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 32px;
      font-weight: 800;
    }
    .brand-meta {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .brand-name {
      font-size: 30px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: ${profile.ink};
    }
    .brand-site {
      font-size: 18px;
      font-weight: 600;
      color: ${profile.muted};
    }
    .tag {
      background: ${profile.bg};
      border: 1.5px solid ${profile.border};
      color: ${profile.ink};
      padding: 10px 20px;
      border-radius: 12px;
      font-size: 18px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .headline-wrap {
      margin: 18px 0;
    }
    .kicker {
      font-size: 18px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: ${profile.muted};
      margin-bottom: 12px;
    }
    .headline {
      font-size: ${isEditorial ? "50px" : "54px"};
      font-weight: 800;
      line-height: 1.16;
      letter-spacing: -0.025em;
      color: ${profile.ink};
      max-width: 980px;
    }
    .ticket-card {
      background: ${profile.bg};
      border: 1.5px solid ${profile.border};
      border-radius: 22px;
      padding: 22px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
    }
    .ticket-info {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .ticket-label {
      font-size: 16px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: ${profile.muted};
    }
    .ticket-hint {
      font-size: 22px;
      font-weight: 600;
      color: ${profile.ink};
    }
    .ticket-code {
      background: ${profile.accent};
      color: ${profile.accentText};
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 40px;
      font-weight: 800;
      padding: 14px 30px;
      border-radius: 16px;
      letter-spacing: 2px;
      white-space: nowrap;
    }
    .editorial-pill {
      background: ${profile.accent};
      color: ${profile.accentText};
      font-size: 26px;
      font-weight: 800;
      padding: 16px 28px;
      border-radius: 14px;
      white-space: nowrap;
    }
    .footer-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 18px;
      font-weight: 600;
      color: ${profile.muted};
      padding-top: 8px;
    }
  </style>
</head>
<body>
  ${bgOverride}
  <div class="frame">
    <div class="accent-bar"></div>
    <div class="header-row">
      <div class="brand-block">
        ${logoHtml}
        <div class="brand-meta">
          <div class="brand-name">${safeStore}</div>
          <div class="brand-site">ПромоФакт · проверенные акции</div>
        </div>
      </div>
      <div class="tag">${safeBadge}</div>
    </div>
    <div class="headline-wrap">
      ${isEditorial ? '<div class="kicker">Подборка недели</div>' : ""}
      <div class="headline">${safeBonus}</div>
    </div>
    ${bottomCardHtml}
    <div class="footer-row">
      <span>promofact.ru</span>
      <span>t.me/smart_zakupka</span>
    </div>
  </div>
</body>
</html>
`;
}

/**
 * Создает чистую редакционную карточку (`1200×760`) с логотипом бренда и промокодом.
 */
export async function generatePromoBanner({
  storeName,
  storeSlug,
  code,
  bonus,
  bgImageUrl,
  outputPath,
  badgeText = "ДЕКАБРЬ 2026",
  mode,
  ctaLabel,
  ctaHint,
  ctaPill,
}) {
  if (!fs.existsSync(BANNERS_DIR)) {
    fs.mkdirSync(BANNERS_DIR, { recursive: true });
  }

  const safeFileBase = String(storeName || "promofact").replace(/[^a-zA-Z0-9а-яА-Я_-]/g, "_");
  const safeCodePart = String(code || ctaPill || mode || "banner").replace(/[^a-zA-Z0-9а-яА-Я_-]/g, "_");
  const finalPath = outputPath || path.join(BANNERS_DIR, `${safeFileBase}-${safeCodePart}.png`);

  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 760 } });
    const html = buildBannerHtml({
      storeName,
      storeSlug,
      code,
      bonus,
      bgImageUrl,
      badgeText,
      mode,
      ctaLabel,
      ctaHint,
      ctaPill,
    });
    await page.setContent(html, { waitUntil: "networkidle" });
    await page.screenshot({ path: finalPath, type: "png" });
    return finalPath;
  } finally {
    await browser.close();
  }
}
