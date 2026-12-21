import type { Coupon, Store } from "@/lib/types";

/**
 * Лёгкий индекс для поиска в шапке.
 *
 * Поиск живёт в клиентском компоненте, поэтому всё, что в него передаётся,
 * сериализуется в RSC-поток и уезжает к пользователю внутри HTML. Раньше туда
 * отправлялись полные объекты: у купона это вложенные promocode, store,
 * affiliate и extraLinks, у магазина — десять полей вместе с описанием и
 * условиями. При двух сотнях купонов это сотни килобайт, которые и робот, и
 * браузер вынуждены скачать и разобрать.
 *
 * Между тем поиску нужно немногое: он фильтрует по названию, коду и описанию
 * бонуса, а показывает название магазина и одну строку про скидку. Здесь
 * собирается ровно это — по четыре коротких поля на запись вместо вложенной
 * структуры.
 */

export interface SearchStore {
  id: number;
  name: string;
  slug: string;
  logo: string | null;
  /** Участвует в поиске: люди ищут «доставка еды», а не название магазина. */
  category: string;
}

export interface SearchCoupon {
  id: number;
  /** Название магазина: и для поиска, и для показа в подсказке. */
  store: string;
  storeSlug?: string;
  code: string;
  bonus: string | null;
}

export interface SearchIndex {
  stores: SearchStore[];
  coupons: SearchCoupon[];
}

export const HERO_PREFERRED_SLUGS = [
  "pyaterochka",
  "randewoo",
  "letual",
  "sunlight-ru",
  "yandeks-afisha",
  "dodo-pizza",
];

/**
 * Минимальный срез для первого экрана главной: только до 6 быстрых кнопок
 * популярных магазинов (~500 байт вместо сотен КБ полного каталога в HTML).
 * Список магазинов загружается отдельно; купоны ищет /api/search.
 */
export function buildHeroQuickIndex(
  stores: Array<Store & { coupons?: Coupon[] }>,
): SearchIndex {
  const preferred = HERO_PREFERRED_SLUGS
    .map((slug) => stores.find((store) => store.slug === slug))
    .filter((store): store is (typeof stores)[number] => Boolean(store));
  const fallback = stores.filter(
    (store) => !preferred.some((item) => item.slug === store.slug),
  );
  const quickStores = [...preferred, ...fallback].slice(0, 6);

  return {
    stores: quickStores.map((s) => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      logo: s.logo,
      category: s.category,
    })),
    coupons: [],
  };
}

export function buildSearchIndex(
  stores: Array<Store & { coupons?: Coupon[] }>,
  coupons: Coupon[],
): SearchIndex {
  return {
    stores: stores.map((s) => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      logo: s.logo,
      category: s.category,
    })),
    coupons: coupons.map((c) => ({
      id: c.id,
      store: c.store.name,
      storeSlug: c.store.slug,
      code: c.promocode.code,
      bonus: c.promocode.bonusName,
    })),
  };
}

export type StoreSuggestion = Pick<SearchStore, "name" | "slug" | "logo" | "category">;

export function projectSearchStores(stores: readonly StoreSuggestion[]): StoreSuggestion[] {
  return stores.map(({ name, slug, logo, category }) => ({ name, slug, logo, category }));
}

// Names/categories only: keep the initial catalogue index small and do not
// serialize any coupons, amounts or outbound links into the shared header.
export const STORE_SEARCH_SEED_ID = "promofact-store-search-seed";
export type StoreSearchSeed = readonly [slug: string, name: string, category: string][];

export function compactStoreSearchSeed(stores: readonly StoreSuggestion[]): StoreSearchSeed {
  return stores.map(({ slug, name, category }) => [slug, name, category]);
}

export function serializeStoreSearchSeed(seed: StoreSearchSeed): string {
  return JSON.stringify(seed).replace(/</g, "\\u003c");
}
