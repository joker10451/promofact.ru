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
  return restrictionStarted(nowMs) && /(?:сбердевайс(?:ы|ов|ам|ами|ах|а|у|ом|е)?(?![а-яё])|sberdevaysy(?:1)?(?![a-z0-9])|sberdevices(?![a-z0-9])|chernaya-pyatnica-2026-promokody-gde-skidki)/iu.test(String(value ?? ""));
}
