import type { Coupon } from "@/lib/types";

/**
 * Слияние купонов из нескольких источников с устранением дублей.
 *
 * Раньше дедуп был только между ручными купонами и Perfluence — по коду.
 * Между сетями (Perfluence / Admitad / Saleads) дедупа не было вовсе: один и
 * тот же оффер из двух сетей давал две карточки с разными партнёрскими
 * ссылками, и по какой из них идёт комиссия — неизвестно.
 */

export type CouponSource =
  | "custom"
  | "supabase"
  | "perfluence"
  | "admitad";

/**
 * Приоритет при коллизии — от старшего к младшему.
 * Ручные купоны выше всех (в них выверенные ссылки и erid), Perfluence выше
 * сетей: там наша история заказов и статистика подтверждений.
 */
export const SOURCE_PRIORITY: readonly CouponSource[] = [
  "custom",
  "supabase",
  "perfluence",
  "admitad",
];

export interface SourceBucket {
  source: CouponSource;
  coupons: Coupon[];
}

export interface DedupeStats {
  total: number;
  kept: number;
  dropped: number;
  droppedBySource: Partial<Record<CouponSource, number>>;
}

/** Коды промокодов регистронезависимы — сравниваем в верхнем регистре. */
export function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * Маркеры отсутствия реального промокода: значение совпадает с маркером целиком.
 * Сюда идут фразы, которые сами по себе однозначно означают «кода нет».
 */
const NO_CODE_MARKERS = new Set([
  "",
  "НЕ НУЖЕН",
  "НЕ_НУЖЕН",
  "НЕ ТРЕБУЕТСЯ",
  "НЕ_ТРЕБУЕТСЯ",
  "БЕЗ ПРОМОКОДА",
  "БЕЗ_ПРОМОКОДА",
  "БЕЗ КОДА",
  "БЕЗ_КОДА",
  "NO_CODE",
  "NOCODE",
  "NO CODE",
  "NOT REQUIRED",
  "NOT_REQUIRED",
  "NOT REQUIRE",
  "NOT_REQUIRE",
  "NOT NEEDED",
  "NOT_NEEDED",
  "НЕТ",
  "АКЦИЯ",
  // Слова-заглушки, которые рекламодатели пишут вместо кода.
  "SKIDKA",
  "СКИДКА",
  "COUPONS",
  "КУПОНЫ",
  "AFFILIATES",
  "ПАРТНЕР",
  "PARTNER",
  "BONUS",
  "БОНУС",
  "FREE",
  "БЕСПЛАТНО",
  "SALE",
  "PROMOKOD",
  "ПРОМОКОД",
  "TEST",
  "GIFTVOUCHER",
  "ПОДАРОК",
]);

/**
 * Названия партнёрских сетей и их сокращения.
 *
 * Рекламодатели в фидах CPA-сетей оставляют название сети в поле `code`,
 * когда реального промокода нет и скидка применяется по партнёрской ссылке.
 * Показывать такое значение нельзя: покупатель вводит его на сайте магазина
 * и получает отказ — это хуже, чем честное «скидка по ссылке».
 *
 * Проверка идёт по вхождению, а не по точному совпадению, потому что в фидах
 * встречаются составные значения: `admitad2024Lacoste`, `DEC-Admitad-F7T`,
 * `Befree.ru` с кодами `*admitadTRD`, `advcake3%`, кириллическое `адмитад10`.
 * Точное сравнение все эти варианты пропускало.
 *
 * Внимание: маркеры короткие и могут встретиться внутри настоящего кода,
 * поэтому дополнительно требуется, чтобы значение НЕ походило на нормальный
 * промокод (см. looksLikeGeneratedCode).
 */
const NETWORK_MARKERS = [
  "ADVCAKE",
  "ADV.CAKE",
  "ADMITAD",
  "PERFLUENCE",
  "PAMPADU",
  "SALESDOUBLER",
  "GETBLOGGER",
  "CITYADS",
  "AD1.RU",
  // Кириллические написания: `адмитад10`, `адвкейк`.
  "АДМИТАД",
  "АДВКЕЙК",
  "АДВКАЙК",
  "ПЕРФЛЮЕНС",
  "ПАМПАДУ",
] as const;

/** Кириллица в коде допустима, но вместе с названием сети — уже заглушка. */
function hasNetworkMarker(normalized: string): boolean {
  return NETWORK_MARKERS.some((marker) => normalized.includes(marker));
}

/**
 * Похоже ли значение на нормально сгенерированный промокод.
 *
 * Настоящие коды выглядят как `NEWTRD`, `U15IWQ`, `TEACH2024`, `1000R` —
 * короткие, без служебных слов. Если после вычитания названия сети остаётся
 * такой остаток, значит рекламодатель вписал в поле код, а сеть добавил
 * для внутренней аналитики. Такие значения трогать нельзя.
 */
function looksLikeGeneratedCode(rest: string): boolean {
  const cleaned = rest.replace(/[^A-Z0-9А-Я]/g, "");
  // Остаток из 1–2 символов — это маркер с номером (`admitad10`, `advcake26`),
  // а не код.
  if (cleaned.length < 3) return false;
  // Словарные слова, приклеенные к названию сети: `TEACH2024ADMITAD`.
  if (WORD_LIKE_TAILS.some((tail) => cleaned.includes(tail))) return false;
  return true;
}

/** Осмысленные части, которые остаются после вычитания названия сети. */
const WORD_LIKE_TAILS = [
  "LACOSTE",
  "SUPER",
  "FASHION",
  "TRD",
  "BF",
  "KZ",
  "RB",
  "VYGODA",
  "SKIDKA",
  "PROMO",
  "SALE",
] as const;

/**
 * Значение — это только название сети, без приставок и цифр: `Admitad`, `advcake`.
 *
 * Такой оффер точно без промокода. Сеть подставляет имя программы в поле `code`,
 * и отличить его от настоящего кода по контексту нельзя: в условиях почти всегда
 * есть фраза «промокод Admitad», хотя вводить на кассе нечего.
 * `15admitadTRD` и `SEP-Admitad-N1M` под это правило не попадают.
 */
export function isNetworkOnlyCode(code: string | null | undefined): boolean {
  if (!code) return false;
  const normalized = normalizeCode(code).replace(/[^A-Z0-9А-Я]/g, "");
  if (normalized === "") return false;
  return NETWORK_MARKERS.some((marker) => {
    const clean = marker.replace(/[^A-Z0-9А-Я]/g, "");
    return clean !== "" && normalized === clean;
  });
}

/**
 * Рекламодатель прямо назвал код в тексте оффера.
 *
 * Самый надёжный признак настоящего кода — когда сеть сама пишет его в условиях:
 * «8. Промокод ADMITAD300», «введите PRF1 в корзине». Такие коды могут выглядеть
 * как заглушка (`ADMITAD3`, `ADMITAD`), но они рабочие, и терять их нельзя.
 *
 * Ищем код целым словом: `ADMITAD` не должен подтверждаться текстом
 * «промокод ADMITAD300», и наоборот.
 */
function isCodeNamedInContext(normalized: string, context: string | null | undefined): boolean {
  if (!context) return false;
  const upper = context.toUpperCase();
  if (!upper.includes(normalized)) return false;
  let from = 0;
  for (;;) {
    const at = upper.indexOf(normalized, from);
    if (at === -1) return false;
    const before = at === 0 ? "" : upper[at - 1];
    const after = upper[at + normalized.length] ?? "";
    if (!/[A-Z0-9А-Я]/.test(before) && !/[A-Z0-9А-Я]/.test(after)) return true;
    from = at + 1;
  }
}

/**
 * Проверяет, является ли значение реальным промокодом или плейсхолдером отсутствия кода.
 *
 * `context` — текст оффера (условия, название, комментарий). Если код в нём
 * назван явно, значение считается настоящим даже при названии сети внутри.
 */
export function isRealPromoCode(code: string | null | undefined, context?: string | null): boolean {
  if (!code) return false;
  const normalized = normalizeCode(code);
  if (normalized === "") return false;
  if (NO_CODE_MARKERS.has(normalized)) return false;
  if (!hasNetworkMarker(normalized)) return true;
  if (isCodeNamedInContext(normalized, context)) return true;

  // Название сети найдено — смотрим, не является ли это настоящим кодом
  // с названием сети внутри. Вычитаем все маркеры и оцениваем остаток.
  let rest = normalized;
  for (const marker of NETWORK_MARKERS) {
    rest = rest.split(marker).join("");
  }
  return looksLikeGeneratedCode(rest);
}

/**
 * Ключ купона. Для купонов с реальным промокодом — «магазин + код».
 * Для самостоятельных акций без кода (скидка по ссылке, промокод не требуется) —
 * уникальная идентичность формируется из магазина, ссылки/лендинга, erid и ID оффера,
 * чтобы разные акции одного рекламодателя (например, 3 разных предложения Яндекс Путешествий)
 * не схлопывались в одну карточку.
 */
function couponKey(c: Coupon): string {
  const rawCode = c.promocode?.code;
  if (isRealPromoCode(rawCode)) {
    return `${c.store.slug}::code::${normalizeCode(rawCode)}`;
  }
  const link = (c.affiliate?.link || c.affiliate?.landingLink || c.store?.site || "").trim();
  const erid = (c.affiliate?.ordMarker || "").trim();
  const offerId = c.promocode?.id || c.id || "";
  const bonus = (c.promocode?.bonusName || "").trim().toLowerCase();
  return `${c.store.slug}::deal::${link}::${erid}::${offerId}::${bonus}`;
}

function isTelegramChannelLink(c: Coupon): boolean {
  const link = `${c.affiliate?.link || ""} ${c.affiliate?.landingLink || ""}`;
  return /\/smart_zakupka\//i.test(link);
}

function isSitePlacementLink(c: Coupon): boolean {
  const link = `${c.affiliate?.link || ""} ${c.affiliate?.landingLink || ""}`;
  return /\/sites\//i.test(link);
}

function channelPlacementRank(c: Coupon): number {
  if (isSitePlacementLink(c)) return 0;
  if (isTelegramChannelLink(c)) return 2;
  return 1;
}

/**
 * Ключ для отсечения дублей, когда Perfluence выдаёт два разных промокода
 * с идентичными условиями: один под /sites/... и второй под /smart_zakupka/...
 */
function sameConditionChannelKey(c: Coupon): string | null {
  if (!isRealPromoCode(c.promocode?.code)) return null;
  if (!isSitePlacementLink(c) && !isTelegramChannelLink(c)) return null;
  // Two independently issued Poizon website codes have identical repeat-order terms.
  // Keep both approved site codes; the normal final channel filter still excludes Telegram.
  // This Published SUNLIGHT post lists two valid personal codes for each
  // benefit. Preserve the earlier and new code; the exact-code key still dedupes.
  if (c.store.id === 1100 && c.store.slug === "sunlight-ru" &&
      ["PFND92428", "PFDC64274", "PFD46400", "PFDN53615"].includes(normalizeCode(c.promocode.code)) &&
      c.affiliate.link === "https://sunlight.prfl.me/sites/0r45r7?erid=2Ranyo7WVqE" &&
      c.affiliate.ordMarker === "2Ranyo7WVqE") return null;
  if (c.store.slug === "poizon" &&
      ["ENCER8XKX", "ENCEKY55M"].includes(normalizeCode(c.promocode.code)) &&
      c.affiliate.link === "https://poizon.prfl.me/sites/m58lru?erid=2RanykwDmFA" &&
      c.affiliate.ordMarker === "2RanykwDmFA") return null;
  // Signed website post #17666255 contains two real Geltek codes with one
  // benefit. Preserve both exact codes; the normal exact-code key remains.
  if (c.store.id === 4338 && c.store.slug === "geltek" &&
      ["WOW-L6DH", "WOW-YVVL"].includes(normalizeCode(c.promocode.code)) &&
      c.affiliate.link === "https://geltek.prfl.me/sites/g0pa97?erid=2RanymehkQt" &&
      c.affiliate.ordMarker === "2RanymehkQt") return null;
  // Signed Dec 31 Advent SITE publication #17669111 issued two specific codes
  // with identical terms. Preserve both; ordinary exact-code dedupe still applies.
  if (c.store.id === 2332 && c.store.slug === "sberzdorovie" &&
      ["SH40284BF", "SH40351A7"].includes(normalizeCode(c.promocode.code)) &&
      c.affiliate.link === "https://sberanalizy.prfl.me/sites/9lro3f?erid=2RanymAWygx" &&
      c.affiliate.ordMarker === "2RanymAWygx") return null;
  // Signed January SITE post #17672575 issued two valid codes with the same benefit.
  if (c.store.id === 2332 && c.store.slug === "sberzdorovie" &&
      ["SH405EC542", "SH40AD3338"].includes(normalizeCode(c.promocode.code)) &&
      c.affiliate.link === "https://sberanalizy.prfl.me/sites/c4cti2?erid=2RanykUvAsN" &&
      c.affiliate.ordMarker === "2RanykUvAsN") return null;
  const bonus = (c.promocode?.bonusName || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!bonus) return null;
  const firstOnly = c.promocode?.isFirstOrderOnly ? "1" : "0";
  const expiresDay = (c.promocode?.expires || "").trim().slice(0, 10).toLowerCase();
  return `${c.store.slug}::${bonus}::${firstOnly}::${expiresDay}`;
}

/**
 * Возвращает купоны без дублей: при коллизии остаётся версия из источника
 * с более высоким приоритетом. Порядок внутри источника сохраняется.
 */
export function dedupeCoupons(buckets: SourceBucket[]): {
  coupons: Coupon[];
  stats: DedupeStats;
} {
  const bySource = new Map<CouponSource, Coupon[]>();
  let total = 0;
  for (const bucket of buckets) {
    const acc = bySource.get(bucket.source) ?? [];
    acc.push(...bucket.coupons);
    bySource.set(bucket.source, acc);
    total += bucket.coupons.length;
  }

  // Важно: один и тот же промокод (например SALE10) может быть выдан разным
  // магазинам. Нельзя подавлять его глобально из-за наличия ручной публикации.
  // couponKey уже содержит store.slug; приоритет источников сохраняется
  // обходом SOURCE_PRIORITY, поэтому внутри магазина побеждает custom/supabase.

  const seen = new Set<string>();
  const seenSameCondition = new Set<string>();
  const coupons: Coupon[] = [];
  const droppedBySource: Partial<Record<CouponSource, number>> = {};

  for (const source of SOURCE_PRIORITY) {
    const list = [...(bySource.get(source) ?? [])].sort(
      (a, b) => channelPlacementRank(a) - channelPlacementRank(b),
    );
    for (const c of list) {
      const key = couponKey(c);
      const condKey = sameConditionChannelKey(c);

      if (seen.has(key) || (condKey && seenSameCondition.has(condKey))) {
        droppedBySource[source] = (droppedBySource[source] ?? 0) + 1;
        continue;
      }

      seen.add(key);
      if (condKey) seenSameCondition.add(condKey);
      coupons.push(c);
    }
  }

  // Если у магазина есть хотя бы одно размещение под сайт (/sites/),
  // убираем все Telegram-размещения (/smart_zakupka/) этого магазина.
  const storesWithSitePlacement = new Set(
    coupons.filter(isSitePlacementLink).map((c) => c.store.slug),
  );
  const filteredCoupons = coupons.filter(
    (c) => !(storesWithSitePlacement.has(c.store.slug) && isTelegramChannelLink(c)),
  );

  return {
    coupons: filteredCoupons,
    stats: {
      total,
      kept: filteredCoupons.length,
      dropped: total - filteredCoupons.length,
      droppedBySource,
    },
  };
}
