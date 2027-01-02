import { isCouponActive } from "@/lib/couponExpiry";
import { STABLE_STORES } from "@/lib/stableStores";
import type { Coupon } from "@/lib/types";

// Signed SITE account 3074542, scheduled post #17671019; official Perfluence
// notice #119325 explicitly resumed project 4328 on 1 January 2027.
// Only these four agreed placements are recovered at the scheduled time.
export const PEREKRESTOK_JAN02_START = Date.parse("2027-01-02T12:00:00+03:00");
export const PEREKRESTOK_JAN02_ERID = "2RanykwARLp";
export const PEREKRESTOK_JAN02_LINK = "https://perekrestok.prfl.me/sites/nmpewc?erid=" + PEREKRESTOK_JAN02_ERID;
const ORD = 'Реклама. ООО "ИКС 5 ДИДЖИТАЛ", ИНН 9722010808 erid: ' + PEREKRESTOK_JAN02_ERID;
const RETURNING = "Также действует для пользователей, которые не заказывали в доставке более года.";
const REGION = "Волгоград, Сочи, Екатеринбург, Самара, Нижний Новгород, Тула, Курск";
type Entry = { code: string; title: string; minimum: number; day: string; region?: string; extra?: string };
const entries: Entry[] = [
  { code: "229kjx3au", title: "Скидка 99% на товары из категории «Готовая еда» при первом заказе от 1 000 ₽ в приложении Перекрёсток Доставка", minimum: 1000, day: "2027-01-17", extra: "Скидка только на товары категории «Готовая еда»." },
  { code: "227wwe79a", title: "Скидка 650 ₽ на первый заказ от 1 500 ₽ в приложении Перекрёсток Доставка", minimum: 1500, day: "2027-01-31", region: REGION, extra: "Только в городах: " + REGION + "." },
  { code: "226qubzbd", title: "Скидка 40% на первый заказ от 1 500 ₽ в приложении Перекрёсток Доставка", minimum: 1500, day: "2027-01-31" },
  { code: "2280f5gge", title: "Скидка 300 ₽ на первый заказ от 1 200 ₽ в приложении Перекрёсток Доставка", minimum: 1200, day: "2027-01-31" },
];
// Stable local IDs distinguish the four codes within the verified post.
// No distinct partner bonus IDs were exposed by the signed post.
const rows: Coupon[] = entries.map((entry, index) => {
  const id = 17671019001 + index;
  return {
    id,
    store: { ...STABLE_STORES["perekrestok-dostavka"], id: 4328 },
    promocode: {
      id, code: entry.code, bonusName: entry.title, terms: [entry.extra, RETURNING].filter(Boolean).join(" "),
      expires: entry.day + "T23:59:59.999+03:00", isHit: false, isUniversal: false,
      // Do not call these exclusively first-order or valid for all customers.
      isFirstOrderOnly: false, customerTypeLabel: "Первый заказ или не заказывали более года",
      minimumOrder: { value: entry.minimum, currency: "RUB" }, region: entry.region ?? null,
      isBarcode: false, barcodeImage: null, group: "perfluence",
    },
    affiliate: { link: PEREKRESTOK_JAN02_LINK, landingLink: PEREKRESTOK_JAN02_LINK, ordMarker: PEREKRESTOK_JAN02_ERID, ordText: ORD },
    extraLinks: [],
  };
});

export function getPerekrestokJan02Offers(now = Date.now()): Coupon[] {
  return Number.isFinite(now) && now >= PEREKRESTOK_JAN02_START
    ? rows.filter(c => isCouponActive(c.promocode.expires, now)).map(c => structuredClone(c))
    : [];
}

type PauseCandidate = Pick<Coupon, "store" | "affiliate"> & Partial<Pick<Coupon, "id" | "promocode" | "extraLinks">>;
export function isExactPerekrestokJan02Offer(c: PauseCandidate, now = Date.now()): boolean {
  if (c.store.id !== 4328 || c.store.slug !== "perekrestok-dostavka") return false;
  const r = getPerekrestokJan02Offers(now).find(x => x.id === c.id);
  return !!r && JSON.stringify(c.promocode) === JSON.stringify(r.promocode) &&
    c.affiliate.link === r.affiliate.link && c.affiliate.landingLink === r.affiliate.landingLink &&
    c.affiliate.ordMarker === r.affiliate.ordMarker && c.affiliate.ordText === r.affiliate.ordText &&
    Array.isArray(c.extraLinks) && c.extraLinks.length === 0;
}

// Suppress duplicate raw/cached copies of new codes and malformed attribution.
// The old project pause separately excludes all other Perfluence placements.
export function isPerekrestokJan02Candidate(c: Coupon): boolean {
  return c.store.id === 4328 && c.store.slug === "perekrestok-dostavka" &&
    (c.affiliate.ordMarker === PEREKRESTOK_JAN02_ERID ||
      rows.some(r => r.id === c.id || r.promocode.code.toUpperCase() === c.promocode.code.trim().toUpperCase()));
}
