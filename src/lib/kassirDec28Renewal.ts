import type { Coupon } from "@/lib/types";

// Verified planned website posts in account 3074542 on 28 Dec 2026 15:10 MSK.
// The previous 16 Dec post has a 15 Jan removal cutoff (30 calendar days).
// Conservatively end the renewed general coupons at 27 Jan Moscow midnight.
// Recheck the actual tracking/removal dates after submission and publication.
export const KASSIR_DEC28_REVIEW_FROM = Date.parse("2026-12-28T15:10:00+03:00");
export const KASSIR_DEC28_EXPIRES = "2027-01-26T23:59:59.999+03:00";
const legal = "Реклама. ООО «Кассир.Ру-Национальный Билетный Оператор», ИНН 7841075409.";
export const KASSIR_DEC28_PLACEMENTS = {
  NSP529: { id: 17655006 * 100000 + 9724, link: "https://kssr.prfl.me/sites/36bg6q", erid: "2RanynuCjxG", expires: KASSIR_DEC28_EXPIRES },
  NPP1580: { id: 17655006 * 100000 + 17790, link: "https://kssr.prfl.me/sites/36bg6q", erid: "2RanynuCjxG", expires: KASSIR_DEC28_EXPIRES },
  SHP108: { id: 17655008, link: "https://kassir.prfl.me/sites/85jr4y", erid: "2RanynyehoJ", expires: "2027-01-04T17:59:59.999+03:00" },
  LPP101: { id: 17655010, link: "https://kassiroz.prfl.me/sites/7e4sjp", erid: "2Ranyo2cgMz", expires: "2027-01-08T17:59:59.999+03:00" },
} as const;

export function isKassirDec28Code(c: Coupon): boolean {
  return c.store.id === 2533 && c.store.slug === "kassir-ru" &&
    Object.hasOwn(KASSIR_DEC28_PLACEMENTS, c.promocode.code.trim().toUpperCase());
}

export function renewKassirDec28Offer(c: Coupon, now: number): Coupon {
  if (now < KASSIR_DEC28_REVIEW_FROM || !isKassirDec28Code(c)) return c;
  const p = KASSIR_DEC28_PLACEMENTS[c.promocode.code as keyof typeof KASSIR_DEC28_PLACEMENTS];
  if (!p) return c;
  const link = p.link + "?erid=" + p.erid;
  return { ...c, id: p.id, promocode: { ...c.promocode, id: p.id, expires: p.expires },
    affiliate: { link, landingLink: link, ordMarker: p.erid, ordText: legal + " erid: " + p.erid }, extraLinks: [] };
}
