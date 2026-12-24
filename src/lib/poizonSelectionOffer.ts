import type { Coupon } from "@/lib/types";
import { perfluencePlacementChannel, isPublicPerfluenceWidgetCoupon } from "@/lib/perfluenceAffiliateSafety";
import { isCouponActive } from "@/lib/couponExpiry";
import { getCouponAudience } from "@/lib/storeCouponAudience";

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

/** Numeric examples appear only while both exact reviewed site offers are active.
 * Evergreen store guide text remains free of rotating prices and percentages. */
export function getPoizonSelectionExamples(coupons: readonly Coupon[], now = Date.now()) {
  if (!Number.isFinite(now) || now < Date.parse("2026-12-22T21:55:05+03:00") ||
      now > Date.parse("2027-01-31T23:59:00+03:00")) return [];
  const pairs = [
    { audience: "first-order", selection: "STDECGEOW37", comparison: ["PERF79WJXX5E"], prices: [10000, 20000], title: "Пример: первый заказ" },
    { audience: "repeat-order", selection: "STDEC2LGQ6D", comparison: ["ENCER8XKX", "ENCEKY55M"], prices: [10000, 30000], title: "Пример: повторный заказ" },
  ] as const;
  const valid = (c: Coupon, audience: string) => c.store.id === 4176 && c.store.slug === "poizon" &&
    c.promocode.expires && isCouponActive(c.promocode.expires, now) &&
    getCouponAudience(c.promocode) === audience && isPublicPerfluenceWidgetCoupon(c) &&
    c.affiliate.landingLink === c.affiliate.link;
  const terms = (c: Coupon | undefined) => {
    const m = c?.promocode.bonusName?.match(/(\d+)\s*%.*(?:максимум|не более)\s*([\d\s]+)\s*₽/u);
    if (!m) return null;
    const pct = Number(m[1]), cap = Number(m[2].replace(/\s/g, ""));
    return pct > 0 && pct <= 100 && Number.isSafeInteger(cap) && cap > 0 ? {pct, cap} : null;
  };
  const rubles = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;
  return pairs.flatMap(pair => {
    const a = coupons.find(c => valid(c, pair.audience) && c.promocode.code === pair.selection && isPoizonSelection(c));
    const b = coupons.find(c => valid(c, pair.audience) && pair.comparison.some(code => c.promocode.code === code) &&
      c.affiliate.link === "https://poizon.prfl.me/sites/m58lru?erid=2RanykwDmFA" && c.affiliate.ordMarker === "2RanykwDmFA");
    const left = terms(a), right = terms(b);
    if (!left || !right) return [];
    const save = (price: number, x: {pct: number; cap: number}) => rubles(Math.min(price * x.pct / 100, x.cap));
    const rows = pair.prices.map(price => `При цене ${rubles(price)} — ${save(price, left)} по первому из сравниваемых предложений и ${save(price, right)} по второму.`);
    return [{title: pair.title, explanation: `Сравним предложения из карточек выше: ${left.pct}% (лимит ${rubles(left.cap)}) на товар из подборки и ${right.pct}% (лимит ${rubles(right.cap)}). ${rows.join(" ")} Расчёт для одного товара, который подходит под оба предложения; точную скидку проверьте в корзине.`}];
  });
}
