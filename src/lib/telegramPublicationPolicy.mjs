// Perfluence notice 118792 (22.12.2026 10:49): СберДевайсы advertising placements in Telegram forbidden
// https://dash.perfluence.net/entries/118792
// from 25 December 2026, MSK. Channel-only; never use as a website/VK pause.
export const SBERDEVICES_TELEGRAM_RESTRICTED_FROM = Date.parse("2026-12-25T00:00:00+03:00");
const IDS = new Set([3716, 5067]); // live Perfluence project, stable store id
const SLUGS = new Set(["sberdevaysy", "sberdevices"]);
const NAMES = new Set(["сбердевайсы", "sberdevices"]);
const normalize = (/** @type {unknown} */ value) => String(value ?? "").trim().toLowerCase();
const restrictionStarted = (/** @type {number} */ nowMs) =>
  !Number.isFinite(nowMs) || nowMs >= SBERDEVICES_TELEGRAM_RESTRICTED_FROM;

/**
 * @param {{ id?: number|string, slug?: string, name?: string }} store
 * @param {number} [nowMs]
 */
export function isSberDevicesTelegramRestricted(store, nowMs = Date.now()) {
  return restrictionStarted(nowMs) && (IDS.has(Number(store.id)) ||
    SLUGS.has(normalize(store.slug)) || NAMES.has(normalize(store.name)));
}

/** Brand-specific promo/article/link guard, including the project’s actual
 * named landing host, and Russian inflections in the November roundup.
 * @param {unknown} value
 * @param {number} [nowMs]
 */
export function mentionsRestrictedTelegramSberDevices(value, nowMs = Date.now()) {
  return restrictionStarted(nowMs) && /(?:сбердевайс(?:ы|ов|ам|ами|ах|а|у|ом|е)?(?![а-яё])|sberdevaysy(?:1)?(?![a-z0-9])|sberdevices(?![a-z0-9]))/iu.test(String(value ?? ""));
}


// Authenticated Perfluence notices 118906 and 118482: publications and their
// registration on Telegram/YouTube end at the START of 31 December, Moscow.
export const PERFLUENCE_SOCIAL_RESTRICTED_FROM = Date.parse("2026-12-31T00:00:00+03:00");
export const PERFLUENCE_SOCIAL_BLOCK_REASON = "Perfluence Telegram/YouTube publication restricted";

/** @param {number} [nowMs] */
export function perfluenceSocialClosed(nowMs = Date.now()) {
  return !Number.isFinite(nowMs) || nowMs >= PERFLUENCE_SOCIAL_RESTRICTED_FROM;
}

/** @param {unknown} content */
export function containsPerfluenceSource(content) {
  // Positive source evidence takes precedence over any claimed other-network group.
  return /(?:^|[^a-z0-9])(?:[a-z0-9-]+\.)*(?:prfl\.me|perfluence\.net)(?![a-z0-9.-])/iu.test(String(content ?? ""));
}

/**
 * For an actual coupon object, trust explicit source labels with consistent
 * affiliate URLs, or the existing external XML/CPA source id+ERID convention.
 * Missing, mixed and unverifiable source attribution is NOT other-network proof.
 * @param {{store?: {id?: number|string}, promocode?: {group?: string|null,code?: string|null,bonusName?: string|null,terms?: string|null,region?: string|null}, affiliate?: {link?: string, landingLink?: string, sourceLink?: string, ordMarker?: string, ordText?: string}}} coupon
 * @returns {"perfluence"|"other-network"|"unknown"}
 */
export function couponSocialSource(coupon) {
  const aff = coupon.affiliate || {};
  const urls = [aff.link, aff.landingLink, aff.sourceLink].filter(Boolean);
  const group = normalize(coupon.promocode?.group);
  if (group === "perfluence" || containsPerfluenceSource(JSON.stringify({
    urls, code: coupon.promocode?.code, bonusName: coupon.promocode?.bonusName,
    terms: coupon.promocode?.terms, region: coupon.promocode?.region,
  }))) return "perfluence";
  if (!aff.link || !aff.landingLink) return "unknown";
  try {
    const links = urls.map(value => new URL(String(value)));
    if (links.some(u => u.protocol !== "https:" || u.username || u.password || u.port)) return "unknown";
    if (group === "pampadu" && links.every(u => u.hostname === "ppdu.ru" || u.hostname.endsWith(".ppdu.ru"))) return "other-network";
    if (group === "getblogger" && links.every(u => u.hostname === "gtblg.ru" || u.hostname.endsWith(".gtblg.ru"))) return "other-network";
    const marker = aff.ordMarker?.trim() || "";
    const consistentErid = /^[a-z0-9]{8,40}$/i.test(marker) &&
      links.every(u => u.searchParams.getAll("erid").length === 1 && u.searchParams.get("erid") === marker);
    if (consistentErid && ["admitad", "advcake", "saleads"].includes(group)) return "other-network";
    // Existing verified external XML/CPA feeds use 7M+ store IDs.
    if (consistentErid && !group && typeof coupon.store?.id === "number" && coupon.store.id >= 7_000_000) return "other-network";
  } catch { /* malformed or unknown source: defer */ }
  return "unknown";
}

/**
 * Source is passed by trusted caller, not from user parameters. General
 * editorial/bot navigation need not use the promotional sender. An ad with no
 * authoritative source or an unreviewed roundup is deferred after the cutoff.
 * SberDevices also removed from YouTube on 25 Dec (notice 118908). Keep its
 * existing earlier Telegram cutoff, conservatively use that day for YouTube.
 * @param {{ store?: {id?: number|string,slug?: string,name?: string}, source?: string, content?: unknown }} evidence
 * @param {number} [nowMs]
 */
export function isSocialPublicationRestricted(evidence, nowMs = Date.now()) {
  if (isSberDevicesTelegramRestricted(evidence.store || {}, nowMs) ||
      mentionsRestrictedTelegramSberDevices(evidence.content, nowMs)) return true;
  if (!perfluenceSocialClosed(nowMs)) return false;
  if (containsPerfluenceSource(evidence.content)) return true;
  return evidence.source !== "other-network" && evidence.source !== "independent-editorial";
}

/** @param {Parameters<typeof couponSocialSource>[0] & {store?: {id?: number|string,slug?: string,name?: string}}} coupon @param {number} [nowMs] */
export function isSocialCouponRestricted(coupon, nowMs = Date.now()) {
  return isSocialPublicationRestricted({
    store: coupon.store, source: couponSocialSource(coupon),
    content: JSON.stringify({
      affiliate: coupon.affiliate || {}, name: coupon.store?.name,
      code: coupon.promocode?.code, bonusName: coupon.promocode?.bonusName,
      terms: coupon.promocode?.terms, region: coupon.promocode?.region,
    }),
  }, nowMs);
}

/**
 * The two account IDs used by this automation are verified; unknown account
 * IDs after the restriction cannot be assumed to be non-social. No changes
 * are made to reading historical records or website placements.
 * @param {number|string} projectId @param {string|number} accountId @param {number} [nowMs]
 */
export function isPerfluenceAccountPublicationRestricted(projectId, accountId, nowMs = Date.now()) {
  if (String(accountId) === "3074542") return false; // website
  return perfluenceSocialClosed(nowMs) || isSberDevicesTelegramRestricted({ id: projectId }, nowMs);
}

/** @param {string} url */
export function socialReportPlatform(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return "unknown";
    const h = u.hostname;
    if (h === "t.me" || h === "telegram.me" || h.endsWith(".telegram.me") || h.endsWith(".t.me")) return "telegram";
    if (h === "youtu.be" || h === "youtube.com" || h.endsWith(".youtube.com")) return "youtube";
    if (h === "promofact.ru") return "website";
  } catch {}
  return "unknown";
}

/**
 * Exact heading from actual approved account report form; a link alone is not
 * proof that the report is for the website. Keep site reporting alive, defer
 * unclassified platforms rather than inventing the account.
 * @param {string} postUrl @param {string} [heading] @param {number} [nowMs]
 */
export function isPerfluenceReportRestricted(postUrl, heading = "", nowMs = Date.now()) {
  const platform = socialReportPlatform(postUrl);
  const siteHeading = /^Пост\s+promofact\.ru\s+для\s+проекта(?:\s|$)/iu.test(heading.trim());
  if (platform !== "website" && mentionsRestrictedTelegramSberDevices(heading, nowMs)) return true;
  if (platform === "website" && heading && !siteHeading &&
      (perfluenceSocialClosed(nowMs) || mentionsRestrictedTelegramSberDevices(heading, nowMs))) return true;
  if (!perfluenceSocialClosed(nowMs)) return false;
  // Empty heading is allowed for early website URL precheck only; final
  // report mutators call reportFormAllowed and require a verified heading.
  return platform !== "website" || Boolean(heading && !siteHeading);
}

/** @param {string} postUrl @param {string} heading @param {number} [nowMs] */
export function reportFormAllowed(postUrl, heading, nowMs = Date.now()) {
  return !isPerfluenceReportRestricted(postUrl, heading, nowMs) &&
    (!perfluenceSocialClosed(nowMs) || /^Пост\s+promofact\.ru\s+для\s+проекта(?:\s|$)/iu.test(heading.trim()));
}

/** @param {string} html */
export function reportFormHeading(html) {
  return (html.match(/<h1(?:\s[^>]*)?>([\s\S]*?)<\/h1>/i)?.[1] || "")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
}

/** @param {string} [source] @param {number} [nowMs] */
export function assertSocialCampaignOpen(source = "perfluence", nowMs = Date.now()) {
  if (isSocialPublicationRestricted({ source }, nowMs)) throw new Error(PERFLUENCE_SOCIAL_BLOCK_REASON);
}
