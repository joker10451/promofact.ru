/**
 * Indexing rule for store pages, shared by the page's robots meta and the
 * XML sitemap so the two can never disagree.
 *
 * Yandex Webmaster drops pages it calls "low-value", and a store page that is
 * only a brand name, one code and generated text is the typical case. Stores
 * imported automatically from Admitad (slug `admitad-<id>-<name>`) or CPA feeds
 * (Adv.Cake / Getblogger / Admitad XML with synthetic id >= 7_000_000) need at
 * least two live offers to stay indexable.
 * Curated stores (Perfluence, known brands) stay indexable with a single
 * offer: Yandex shows e.g. the Ostrovok page, which has one.
 */
import { isRealPromoCode } from "@/lib/dedupe";
import { STABLE_STORES } from "@/lib/stableStores";

export const MIN_OFFERS_AUTO_IMPORTED_STORE = 2;
export const MIN_OFFERS_CODE_FREE_AUTO_STORE = 4;
export const AUTO_IMPORTED_CPA_MIN_ID = 7_000_000;

const CURATED_AUTO_IMPORT_SLUGS = new Set([
  "patch-and-go",
]);

export function isAutoImportedStore(slug: string): boolean {
  return slug.trim().toLowerCase().startsWith("admitad-");
}

export function isLegacyArchivedStoreSlug(slug: string): boolean {
  return slug.trim().toLowerCase().endsWith("-old");
}

export function isStoreIndexable(slug: string, liveOfferCount: number): boolean {
  if (liveOfferCount <= 0) return false;
  if (isLegacyArchivedStoreSlug(slug)) return false;
  if (isAutoImportedStore(slug)) return liveOfferCount >= MIN_OFFERS_AUTO_IMPORTED_STORE;
  return true;
}

export function isStoreCatalogIndexable(store: {
  id?: number;
  slug: string;
  coupons: Array<{
    promocode?: { code?: string | null; isBarcode?: boolean };
    affiliate?: { ordMarker?: string | null; ordText?: string | null };
  }>;
}): boolean {
  const n = Array.isArray(store.coupons) ? store.coupons.length : 0;
  if (!isStoreIndexable(store.slug, n)) return false;

  const normSlug = store.slug.trim().toLowerCase();
  const isCpaFeedStore = typeof store.id === "number" && store.id >= AUTO_IMPORTED_CPA_MIN_ID;
  if (!isCpaFeedStore) return true;

  // Известные исторические бренды из STABLE_STORES (например askona) при наличии
  // хотя бы одного промаркированного живого оффера возвращаются в индекс.
  if (Object.prototype.hasOwnProperty.call(STABLE_STORES, normSlug)) {
    return store.coupons.some((c) => {
      const code = c?.promocode?.code;
      const hasCode = Boolean(code && isRealPromoCode(code) && !c?.promocode?.isBarcode);
      const hasErid = Boolean(c?.affiliate?.ordMarker || c?.affiliate?.ordText);
      return hasCode || hasErid;
    });
  }

  if (CURATED_AUTO_IMPORT_SLUGS.has(normSlug)) {
    return store.coupons.some((c) => {
      const code = c?.promocode?.code;
      return Boolean(code && isRealPromoCode(code) && !c?.promocode?.isBarcode);
    });
  }

  const hasRealOnlineCode = store.coupons.some((c) => {
    const code = c?.promocode?.code;
    return Boolean(code && isRealPromoCode(code) && !c?.promocode?.isBarcode);
  });

  // Автоимпортированные карточки без единого реального промокода при 2–3 общих акциях
  // Яндекс отбрасывает как «малоценные», поэтому держим в индексе либо магазины с кодами (>=2),
  // либо крупные витрины акций (>=4 офферов).
  return hasRealOnlineCode
    ? n >= MIN_OFFERS_AUTO_IMPORTED_STORE
    : n >= MIN_OFFERS_CODE_FREE_AUTO_STORE;
}
