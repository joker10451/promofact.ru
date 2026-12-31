import { isRealPromoCode } from "@/lib/dedupe";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import type { Coupon } from "@/lib/types";

/** A verified SITE code is shown through the existing reveal-and-copy card, not generic SEO text. */
export function isProtectedStoreCode(coupon: Pick<Coupon, "promocode" | "affiliate">): boolean {
  return !coupon.promocode.isBarcode && isRealPromoCode(coupon.promocode.code, coupon.promocode.group) &&
    perfluencePlacementChannel(coupon.affiliate.link) === "website" && isPublicPerfluenceWidgetCoupon(coupon);
}

export type StoreSeoCode = { code?: string | null; protectedCode?: boolean };

/** Preserve the offer wording without repeating the signed code in public snippets. */
export function withoutProtectedStoreCode(text: string, offer: StoreSeoCode): string {
  const code = offer.code?.trim();
  if (!offer.protectedCode || !code) return text;
  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}_])(?:«${escaped}»|"${escaped}"|${escaped})(?![\\p{L}\\p{N}_])`, "giu"), (_match, offset: number) => {
    const before = text.slice(0, offset);
    if (/(?:^|[^\p{L}\p{N}_])(?:промокод|код)(?:а|у|ом|е)?\s*$/iu.test(before)) return "из карточки";
    if (/(?:^|[^\p{L}\p{N}_])для\s*$/iu.test(before)) return "этого предложения";
    return "код из карточки";
  });
}

export function toStoreSeoOffer(coupon: Coupon) {
  return { ...coupon.promocode, protectedCode: isProtectedStoreCode(coupon) };
}
