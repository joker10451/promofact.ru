import { createHash } from "node:crypto";
import type { CatalogCoupon } from "./catalogCoupon";
import { expiryTimestamp } from "./couponExpiry";
import { isRealPromoCode } from "./dedupe";
import { isMedicalAdvertiser, isRegulatedAdvertiser } from "./regulatedAds";

export type VkReview = {
  couponId: number;
  ownerId: string; // negative VK community id, verified against the actual destination
  fingerprint: string; // exact current public site offer
  permissionSource: string; // independent public-sharing evidence OR approved VK ad placement
  permissionKind: "public-shareable-code" | "vk-ad-placement";
  reviewedAt: string;
  validUntil: string;
  // The text is deliberately editorial and reviewed against the underlying offer.
  // A review includes all material restrictions (audience, threshold/cap, exclusions, region).
  summary: string;
  classification: "editorial" | "advertisement";
  // A separate VK placement must explicitly authorize the text/ERID marking method.
  // Never reuse a website, Telegram, or other platform's marker.
  vkErid?: string;
  vkLegalText?: string;
  vkTextMarkingApproved?: boolean;
  format: "offer" | "deadline" | "conditions";
};

export type VkCandidate = {
  coupon: CatalogCoupon;
  review: VkReview;
  text: string;
  url: string;
  deliveryKey: string;
};

const DAY = 24 * 60 * 60 * 1000;
const MIN_REMAINING = 24 * 60 * 60 * 1000;
const RESTRICTED_STORES = new Set([
  "winlab", "vinlab", "amwine-ru", "ast-wine", "winline", "fonbet", "betboom",
]);
const RESTRICTED_CATEGORY = /(?:финанс|банк|кредит|займ|страхован|здоров|аптек|медицин|алкогол|табак|вейп|букмекер|казино|ставки|gambling|betting|alcohol|finance|bank|pharma|health)/iu;
const RESTRICTED_NAME = /(?:винлаб|winline|вин[оа]тека|алкогол|букмекер|казино|табак|вейп)/iu;

export function vkFingerprint(c: CatalogCoupon): string {
  const { store: s, promocode: p, affiliate: a } = c;
  return createHash("sha256").update(JSON.stringify([
    c.id, p.id, s.id, s.slug, s.name, s.categorySlug, s.category,
    p.code, p.bonusName ?? null, p.terms ?? null, p.expires ?? null,
    p.region ?? null, p.isFirstOrderOnly, p.customerTypeLabel ?? null,
    p.isBarcode, p.barcodeImage ?? null, p.group ?? null,
    a.link, a.landingLink, a.ordText,
  ])).digest("hex");
}

export function vkDeliveryKey(c: CatalogCoupon): string {
  // Compatible with the previous posting_delivery_ledger VK key.
  return createHash("sha256").update(JSON.stringify([
    "vk", c.store.slug, c.promocode.code.trim().toUpperCase(),
  ])).digest("hex");
}

function safeText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim() === value && value.length > 0 &&
    value.length <= max && !/[\u0000-\u001f\u007f<>]/u.test(value) &&
    !/(?:https?:|www\.|[a-z0-9][a-z0-9-]*\.(?:ru|com|net|org|io|me|рф)\b|erid\s*[:=])/iu.test(value);
}

function safeEvidence(value: unknown): value is string {
  try {
    if (typeof value !== "string" || value.length > 512) return false;
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

function sitePlacement(c: CatalogCoupon): boolean {
  // Never promote a Telegram-channel Perfluence placement from our wall, even
  // if it accidentally leaked into the public catalogue.
  try {
    for (const raw of [c.affiliate.link, c.affiliate.landingLink, !c.affiliate.link && !c.affiliate.landingLink ? c.store.site : ""]) {
      if (!raw) continue;
      const link = new URL(raw);
      if (link.protocol !== "https:" || link.username || link.password) return false;
      if (/(?:^|\.)prfl\.me$/i.test(link.hostname) &&
          !/^\/sites\/[^/]+\/?$/.test(link.pathname)) return false;
      if (/(?:^|\/)smart_zakupka(?:\/|$)/i.test(link.pathname)) return false;
    }
  } catch { return false; }
  return Boolean(c.affiliate.link || c.affiliate.landingLink || c.store.site);
}

function validExpiry(raw: string | null): number {
  const match = raw?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/);
  if (!match) return NaN;
  const [year, month, day] = match.slice(1).map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return NaN;
  return expiryTimestamp(raw);
}

function formatDeadline(ms: number): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow", day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(ms)) + " МСК";
}

export function buildVkCandidate(
  coupon: CatalogCoupon, review: VkReview, ownerId: string, now = Date.now(),
): VkCandidate | null {
  if (!coupon?.store || !coupon?.promocode || !coupon?.affiliate || !review ||
      !/^-[1-9]\d{0,14}$/.test(ownerId) || review.ownerId !== ownerId ||
      !Number.isSafeInteger(coupon.id) || coupon.id <= 0 ||
      review.couponId !== coupon.id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(coupon.store.slug) ||
      !safeEvidence(review.permissionSource) ||
      typeof coupon.store.name !== "string" || typeof coupon.store.category !== "string" ||
      typeof coupon.store.categorySlug !== "string" || typeof coupon.affiliate.link !== "string" ||
      typeof coupon.affiliate.landingLink !== "string" || typeof coupon.affiliate.ordText !== "string" ||
      typeof coupon.promocode.terms !== "string" || typeof coupon.promocode.isFirstOrderOnly !== "boolean" ||
      typeof coupon.promocode.isBarcode !== "boolean") return null;
  const { store: s, promocode: p, affiliate: a } = coupon;
  if (isRegulatedAdvertiser(s.slug) || isMedicalAdvertiser(s.slug) ||
      RESTRICTED_STORES.has(s.slug) || RESTRICTED_NAME.test(s.name) ||
      RESTRICTED_CATEGORY.test(s.category + " " + s.categorySlug) ||
      /(?:pampadu|finance|credit|bank)/i.test(p.group ?? "")) return null;

  if (!sitePlacement(coupon) || !safeText(s.name, 80) ||
      !safeText(p.code, 64) || !/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(p.code) ||
      !isRealPromoCode(p.code, [p.bonusName, p.terms].join(" ")) ||
      p.isBarcode || !safeText(p.bonusName, 160) || !p.terms?.trim() ||
      !safeText(review.summary, 330) || !["offer", "deadline", "conditions"].includes(review.format)) return null;
  if (review.fingerprint !== vkFingerprint(coupon)) return null;

  const reviewAt = Date.parse(review.reviewedAt);
  const reviewUntil = Date.parse(review.validUntil);
  const expiry = validExpiry(p.expires);
  if (!Number.isFinite(reviewAt) || !Number.isFinite(reviewUntil) || !Number.isFinite(expiry) ||
      reviewAt > now || now - reviewAt > DAY || reviewUntil > reviewAt + DAY ||
      reviewUntil <= now || reviewUntil > expiry || expiry - now < MIN_REMAINING) return null;

  const deadline = formatDeadline(expiry);
  const title = s.name + ": " + p.bonusName;
  const codeLine = "Промокод: " + p.code;
  const conditions = "Условия: " + review.summary;
  const first = p.isFirstOrderOnly ? "Только первый заказ." : "";
  const region = p.region && p.region !== "RU" && p.region !== "Россия" ? p.region : "";
  if (region && !safeText(region, 120)) return null;
  const dateLine = "До " + deadline + ".";
  const blocks = review.format === "deadline" ? [dateLine, title, codeLine, conditions]
    : review.format === "conditions" ? [title, conditions, codeLine, dateLine]
    : [title, codeLine, conditions, dateLine];
  if (first && !/перв[а-яё]*\s+заказ/iu.test(review.summary)) blocks.push(first);
  if (region && !review.summary.toLocaleLowerCase("ru-RU").includes(region.toLocaleLowerCase("ru-RU"))) blocks.push("Регион: " + region);

  const url = new URL("https://promofact.ru/store/" + s.slug);
  url.search = new URLSearchParams({
    utm_source: "vk", utm_medium: "social", utm_campaign: "editorial-autopost",
    utm_content: String(coupon.id),
  }).toString();
  url.hash = "coupon-" + coupon.id;
  blocks.push("Подробности: " + url.href);

  // The presence of an own-site link is NOT an advertising exemption.
  // Require reviewed legal treatment for this exact asset and destination.
  if (review.classification === "advertisement") {
    const marker = review.vkErid;
    const legal = review.vkLegalText;
    const websiteMarkers = [...a.ordText.matchAll(/erid\s*[:=]\s*([\w-]+)/gi)].map(m => m[1]);
    for (const raw of [a.link, a.landingLink]) {
      try { const token = new URL(raw).searchParams.get("erid"); if (token) websiteMarkers.push(token); }
      catch { /* malformed URL was rejected above */ }
    }
    if (review.permissionKind !== "vk-ad-placement" || review.vkTextMarkingApproved !== true || typeof marker !== "string" ||
        !/^[A-Za-z0-9]{6,40}$/.test(marker) || websiteMarkers.includes(marker) ||
        !safeText(legal, 300) ||
        !/^Реклама\./u.test(legal) || !/ИНН\s*\d{10,12}\b/u.test(legal) ||
        /erid\s*[:=]/iu.test(legal)) return null;
    blocks.push(legal + " erid: " + marker);
  } else if (review.classification !== "editorial" || review.permissionKind !== "public-shareable-code" || review.vkErid || review.vkLegalText ||
             review.vkTextMarkingApproved) return null;

  const text = blocks.join("\n\n");
  if (text.length > 1200) return null;
  return { coupon, review, text, url: url.href, deliveryKey: vkDeliveryKey(coupon) };
}

export function selectVkCandidates(
  coupons: readonly CatalogCoupon[], reviews: readonly VkReview[], ownerId: string,
  now = Date.now(), store?: string,
): VkCandidate[] {
  const result: VkCandidate[] = [];
  for (const review of reviews) {
    // Ambiguous duplicate evidence is rejected rather than using "first wins".
    if (!review || reviews.filter(r => r?.couponId === review.couponId).length !== 1) continue;
    const matching = coupons.filter(c => c?.id === review.couponId);
    if (matching.length !== 1 || (store && matching[0].store.slug !== store)) continue;
    const candidate = buildVkCandidate(matching[0], review, ownerId, now);
    if (candidate) result.push(candidate);
  }
  // Highest-priority curated review order is intentional, with urgent-but-not-
  // expiring offers first. Database gates enforce hard store and global cooldowns.
  return result.filter(c => result.filter(r => r.deliveryKey === c.deliveryKey).length === 1).sort((a, b) => expiryTimestamp(a.coupon.promocode.expires) - expiryTimestamp(b.coupon.promocode.expires));
}
