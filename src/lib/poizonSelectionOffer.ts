import type { Coupon } from "@/lib/types";
import { perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";

// Website post 17625713. Enrich these two existing widget rows only; a rotation,
// withdrawal or changed source date must not resurrect/extend an old offer.
export function isPoizonSelection(c: Coupon): boolean {
  const href = "https://poizon.prfl.me/sites/d5p6i7?erid=2Ranymxi1vk";
  return c.store.id === 4176 && c.store.slug === "poizon" &&
    c.affiliate.link === href && c.affiliate.landingLink === href &&
    c.affiliate.ordMarker === "2Ranymxi1vk" &&
    ["STDECGEOW37", "STDEC2LGQ6D"].includes(c.promocode.code);
}

export function withPoizonSelectionTerms(c: Coupon): Coupon {
  const p = c.promocode;
  if (!isPoizonSelection(c) || !p.expires) return c;
  // Raw HTML supplied a day; the bundled feed supplies the exact Moscow instant.
  // Never lengthen an explicit timestamp or override a newly shortened deadline.
  const approvedExpiry = "2027-01-31T23:59:00+03:00";
  if (p.expires !== "2027-01-31" && Date.parse(p.expires) !== Date.parse(approvedExpiry)) return c;
  const first = p.code === "STDECGEOW37";
  const order = first ? "первый заказ" : "каждый повторный заказ";
  const discount = first ? 17 : 12;
  const title = `Скидка ${discount}% на ${order} товаров из подборки (максимум 2 000 ₽)`;
  return { ...c, promocode: { ...p,
    bonusName: title,
    terms: `${title}. На сайте и в приложении. Промокод применяется к самому дорогому товару в корзине. Без минимальной суммы заказа. Суммируется со скидками. До 31 января 2027, 23:59 МСК.`,
    expires: approvedExpiry,
    minimumOrder: null, isUniversal: false, isFirstOrderOnly: first,
    customerTypeLabel: first ? "1-й заказ" : "На повторный заказ",
  } };
}

// Reviewed website publication owns these two codes. Never resurrect its old
// URL or the Telegram duplicate after the confirmed deadline, even if a stale
// bundled widget has a later date. A genuinely different website placement
// still follows the normal public validation rules.
export function supersededByReviewedPoizonSelection(c: Coupon, now = Date.now()): boolean {
  if (!Number.isFinite(now) || now < Date.parse("2026-12-22T21:55:05+03:00") ||
      c.store.id !== 4176 || c.store.slug !== "poizon" ||
      !["STDECGEOW37", "STDEC2LGQ6D"].includes(c.promocode.code.trim().toUpperCase())) return false;
  return perfluencePlacementChannel(c.affiliate.link) === "telegram" ||
    /^https:\/\/poizon\.prfl\.me\/sites\/d5p6i7(?:[/?#]|$)/i.test(c.affiliate.link);
}
