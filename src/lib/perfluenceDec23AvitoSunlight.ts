import type { Coupon } from "@/lib/types";

// Approved website posts 17626795 / 17626751. Only enrich existing rows:
// do not synthesize codes, publish a missing widget offer or replace its ERID.
const sunlightOffers: ReadonlyArray<[readonly string[], number, number, boolean, string]> = [
  [["pfnm26688"], 2000, 5000, true, "23"],
  [["pfny28746"], 1000, 5000, false, "23"],
  [["pfdn87833", "pfdn53615"], 1500, 5000, true, "24"],
  [["pfnd82854", "pfnd92428"], 5000, 30000, true, "24"],
  [["pfd18869", "pfd46400"], 8000, 80000, false, "24"],
  [["pfdc53396", "pfdc64274"], 1500, 15000, false, "24"],
];

const start = Date.parse("2026-12-23T00:00:00+03:00");
const rub = (value: number) => value.toLocaleString("ru-RU").replace(/\s/g, " ") + " ₽";
// Do not lengthen a subsequently shortened feed deadline. A date without a
// time is inclusive through the end of the Moscow day (same as couponExpiry).
const reviewedExpiry = (day: string, feed: string | null): string => {
  const end = `2026-12-${day}T23:59:59.999+03:00`;
  if (!feed) return end;
  const source = /^\d{4}-\d{2}-\d{2}$/.test(feed) ? feed + "T23:59:59.999+03:00" : feed;
  const ts = Date.parse(source);
  return !Number.isFinite(ts) || ts < Date.parse(end) ? source : end;
};
const sunlightTerms = "Суммируется с акциями и бонусными баллами. Можно сочетать с промокодом первого уровня, если его правила не запрещают. Минимальную сумму считают после применения первого промокода сайта. Не действует на товары с пометкой «Хит-цена» и подарочные карты.";

export function reviewedDec23WebsiteCoupon(c: Coupon, now = Date.now()): Coupon[] {
  const { link, landingLink, ordMarker } = c.affiliate;
  const promo = c.promocode;
  if (c.store.id === 3161 && c.id === 17626795 && !promo.code &&
      ordMarker === "2RanynQ1BRW" && link === "https://avito.prfl.me/sites/sh1ilg?erid=2RanynQ1BRW" &&
      (landingLink === link || landingLink === "https://avito.ru/c/Bb254PeKnbbrn8nddqs")) {
    const expires = reviewedExpiry("29", promo.expires);
    if (!(now >= start && now <= Date.parse(expires))) return [];
    return [{ ...c, promocode: { ...promo, expires, minimumOrder: { value: 40000, currency: "RUB" },
      bonusName: "Скидка 5 000 ₽ на бронирование жилья от 40 000 ₽",
      terms: "Для поездок с 23 по 29 декабря 2026 года включительно при стоимости бронирования от 40 000 ₽ на сайте или в приложении Авито. Скидка применяется автоматически и суммируется с другими скидками. Если сумма не изменилась, проверьте чат поддержки Авито. Полные правила: https://www.avito.ru/legal/promo/affmarketing_discount_rules/."
    } }];
  }
  if (landingLink !== link || c.store.id !== 1100 || !String(c.id).startsWith("17626751") ||
      ordMarker !== "2Ranyo7WVqE" || link !== "https://sunlight.prfl.me/sites/0r45r7?erid=2Ranyo7WVqE") return [c];
  const row = sunlightOffers.find(([codes]) => codes.includes(promo.code.trim().toLowerCase()));
  if (!row) return [c];
  const [, discount, minimum, first, day] = row;
  const expires = reviewedExpiry(day, promo.expires);
  if (!(now >= start && now <= Date.parse(expires))) return [];
  const bonusName = `Скидка ${rub(discount)} от ${rub(minimum)}`;
  const audience = first ? "Для новых пользователей" : "Для всех пользователей";
  return [{ ...c, promocode: { ...promo, bonusName, expires, minimumOrder: { value: minimum, currency: "RUB" },
    isFirstOrderOnly: first, isUniversal: !first, customerTypeLabel: first ? "1-й заказ" : audience,
    terms: `${audience}. ${bonusName}. ${sunlightTerms}`
  } }];
}
