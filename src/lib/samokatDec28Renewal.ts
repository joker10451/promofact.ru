import { isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPublicPerfluenceWidgetCoupon } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import { STABLE_STORES } from "@/lib/stableStores";
import type { Coupon } from "@/lib/types";

// Website approval #17654997 (project 305, account 3074542) and the four
// exact /api/catalog rows seen on 28 Dec 2026. Preserve the Perfluence
// /sites/ attribution wrapper; the cabinet's go.link is its destination.
// News #118898 explicitly opens the campaign 28–31 Dec and invites publication.
// The separate planned cabinet date (29 Dec) is not an embargo.
export const SAMOKAT_DEC28_START = Date.parse("2026-12-28T00:00:00+03:00");
export const SAMOKAT_DEC28_EXPIRES = "2026-12-31T23:59:59.999+03:00";
export const SAMOKAT_DEC28_LINK = "https://samokat1.prfl.me/sites/32z13u?erid=2RanyoMtBYY";
const marker = "2RanyoMtBYY";
const advertiser = 'Реклама. ООО "Умный Ритейл", ИНН 7811657720.';
const offers = [
  [17621, "DCK6SBHHB", "350 ₽", 1000],
  [17772, "DQDQESU", "35%", 1000],
  [17895, "DCHWQ4JXW", "500 ₽", 1500],
  [17894, "DCJFGLRJ4", "800 ₽", 2500],
] as const;
const currentRows: Coupon[] = offers.map(([bonus, code, discount, minimum]) => {
  const id = 17654997 * 100000 + bonus;
  return {
    id,
    store: { ...STABLE_STORES.samokat, activeBloggers: STABLE_STORES.samokat.activeBloggers ?? 0 },
    promocode: {
      id, code, bonusName: `Скидка ${discount} на первый заказ от ${minimum.toLocaleString("ru-RU").replace(/\s/g, " ")} ₽`,
      terms: null, expires: SAMOKAT_DEC28_EXPIRES, isHit: false, isUniversal: false,
      isFirstOrderOnly: true, customerTypeLabel: "1-й заказ", region: "RU",
      minimumOrder: { value: minimum, currency: "RUB" }, isBarcode: false, barcodeImage: null, group: null,
    },
    affiliate: { link: SAMOKAT_DEC28_LINK, landingLink: SAMOKAT_DEC28_LINK, ordMarker: marker, ordText: `${advertiser} erid: ${marker}` },
    extraLinks: [],
  };
});
const normalizedCode = (c: Coupon) => c.promocode.code.trim().toUpperCase();
const currentCodes = new Set(currentRows.map(c => normalizedCode(c)));
const newFlashCodes = new Set(["DCHWQ4JXW", "DCJFGLRJ4"]);
const withdrawnCodes = new Set(["DCHBBBN52", "GQCWSD2"]);

function rowsAt(now: number): Coupon[] {
  if (!Number.isFinite(now) || now < SAMOKAT_DEC28_START) return [];
  return currentRows.filter(c => isCouponActive(c.promocode.expires, now) &&
    !isPausedPublisherStore("samokat") && !isPausedPublisherProject(305) &&
    !carriesOverduePlacement(c) && !isExhaustedCode(c) && isPublicPerfluenceWidgetCoupon(c));
}

export function reviewedSamokatDec28Offers(now = Date.now()): Coupon[] { return rowsAt(now); }

export function exactSamokatDec28Offer(c: Coupon, now = Date.now()): boolean {
  const r = rowsAt(now).find(x => x.promocode.code === c.promocode.code);
  return !!r && c.store.slug === "samokat" && c.store.id === 305 && c.id === r.id &&
    JSON.stringify(c.promocode) === JSON.stringify(r.promocode) &&
    c.affiliate.link === r.affiliate.link && c.affiliate.landingLink === r.affiliate.landingLink &&
    c.affiliate.ordMarker === r.affiliate.ordMarker && c.affiliate.ordText === r.affiliate.ordText && !c.extraLinks.length;
}

// Scoped to Samokat: the flash notice #118898 expressly rules out the older
// 500 ₽ / 2,000 ₽ offer. Block known withdrawn codes and that exact benefit
// in cached/unreviewed rows, without treating 35% with a 500 ₽ cap as 500/2000.
function withdrawnBenefit(c: Coupon): boolean {
  const text = `${c.promocode.bonusName ?? ""} ${c.promocode.terms ?? ""}`.replace(/[\u00a0\u202f]/g, " ");
  const fixed = [c.promocode.bonusName ?? "", c.promocode.terms ?? ""].some(value =>
    /^\s*(?:скидка\s+|[-−]\s*)?500\s*(?:₽|руб\.?)/iu.test(value));
  return fixed && (c.promocode.minimumOrder?.value === 2000 || /(?:^|[\s:;,])(?:от|мин(?:имум)?\.?)\s*2[ ]?000\s*(?:₽|руб\.?)/iu.test(text));
}

/** Keep one exact row per reviewed code and never let rotated or expired
 * fallback records resurrect. Premature new flash or renewed IDs cannot
 * leak through a fresh runtime widget before the reviewed start. */
export function supersededBySamokatDec28(c: Coupon, now = Date.now()): boolean {
  if (c.store.slug !== "samokat" || !Number.isFinite(now)) return false;
  const code = normalizedCode(c);
  if (now >= SAMOKAT_DEC28_START && (withdrawnCodes.has(code) || (isCouponActive(SAMOKAT_DEC28_EXPIRES, now) && withdrawnBenefit(c)))) return true;
  if (!currentCodes.has(code)) return false;
  return now >= SAMOKAT_DEC28_START || newFlashCodes.has(code) ||
    c.affiliate.ordMarker === marker || c.affiliate.link === SAMOKAT_DEC28_LINK ||
    currentRows.some(r => r.id === c.id);
}
