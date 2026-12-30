import type { Coupon } from "@/lib/types";
import { expiryTimestamp } from "@/lib/couponExpiry";

// Exact website placement #17636648, account 3074542, reviewed 24 Dec 2026.
// The original GIF from its official barcode modal is copied byte-for-byte.
export const SOKOLOV_OFFLINE = {
  id: 1763664813190,
  projectId: 3510,
  slug: "sokolov-offline",
  code: "2ACHR8ML",
  title: "Бесплатная подвеска в подарок при предъявлении штрихкода на кассе магазина",
  imageSource: "https://barcode.tec-it.com/barcode.ashx?data=2ACHR8ML&code=Code128",
  imagePath: "/barcodes/sokolov-offline-17636648.gif",
  link: "https://sokolov.prfl.me/sites/ubbxdy?erid=2RanymFPnZa",
  legal: 'Реклама. ООО "СВ Ритейл", ИНН 7716918034. erid: 2RanymFPnZa',
  marker: "2RanymFPnZa",
  label: "Один подарок на человека",
  condition: "При предъявлении штрихкода на кассе магазина SOKOLOV",
  terms: "Бесплатная подвеска при предъявлении штрихкода на кассе розничного магазина SOKOLOV. Один человек может получить только один подарок по этой акции и не более одного подарка в день при одновременном участии в других акциях организатора.",
} as const;

type BarcodeIdentity = {
  id: number;
  store: Pick<Coupon["store"], "id" | "slug">;
  promocode: Pick<Coupon["promocode"], "id" | "code" | "isBarcode" | "barcodeImage" | "bonusName" | "expires">;
  affiliate: Pick<Coupon["affiliate"], "link" | "landingLink" | "ordText">;
};
export function isReviewedSokolovOfflineBarcode(coupon: BarcodeIdentity): boolean {
  const { promocode: p, store, affiliate: a } = coupon;
  const cutoff = expiryTimestamp(p.expires);
  return coupon.id === SOKOLOV_OFFLINE.id && p.id === SOKOLOV_OFFLINE.id &&
    store.id === SOKOLOV_OFFLINE.projectId && store.slug === SOKOLOV_OFFLINE.slug &&
    p.code === SOKOLOV_OFFLINE.code && p.isBarcode &&
    (p.barcodeImage === SOKOLOV_OFFLINE.imageSource || p.barcodeImage === SOKOLOV_OFFLINE.imagePath) &&
    p.bonusName === SOKOLOV_OFFLINE.title &&
    a.link === SOKOLOV_OFFLINE.link && a.landingLink === SOKOLOV_OFFLINE.link &&
    a.ordText === SOKOLOV_OFFLINE.legal &&
    cutoff >= Date.parse("2026-12-31T23:59:00+03:00") && cutoff <= expiryTimestamp("2026-12-31");
}
export function withReviewedSokolovOfflineBarcode(coupon: Coupon): Coupon {
  if (coupon.affiliate.ordMarker !== SOKOLOV_OFFLINE.marker) return coupon;
  // The actual 25 Dec live widget snapshot supplies the exact ORD field
  // separately from the advertiser disclosure. Complete only that exact bare
  // disclosure, then require all existing identity/URL/source/date checks.
  // Never weaken the public CatalogCoupon predicate or rewrite a different
  // marker, link, advertiser, code, title or deadline.
  const bareLegal = 'Реклама. ООО "СВ Ритейл", ИНН 7716918034.';
  const candidate = coupon.affiliate.ordText === bareLegal
    ? { ...coupon, affiliate: { ...coupon.affiliate, ordText: SOKOLOV_OFFLINE.legal } }
    : coupon;
  if (!isReviewedSokolovOfflineBarcode(candidate)) return coupon;
  return { ...candidate, promocode: { ...candidate.promocode,
    terms: SOKOLOV_OFFLINE.terms, isFirstOrderOnly: false, isUniversal: false,
    customerTypeLabel: SOKOLOV_OFFLINE.label, barcodeImage: SOKOLOV_OFFLINE.imagePath,
  }};
}
