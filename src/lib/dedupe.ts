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

/** Маркеры отсутствия реального промокода (скидка по ссылке, акции, условия перехода) */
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
]);

/** Проверяет, является ли значение реальным промокодом или плейсхолдером отсутствия кода */
export function isRealPromoCode(code: string | null | undefined): boolean {
  if (!code) return false;
  const normalized = normalizeCode(code);
  return normalized !== "" && !NO_CODE_MARKERS.has(normalized);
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

  return {
    coupons,
    stats: {
      total,
      kept: coupons.length,
      dropped: total - coupons.length,
      droppedBySource,
    },
  };
}
