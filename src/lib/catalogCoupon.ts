import type { Coupon, Promocode, Store, Affiliate } from "@/lib/types";

/**
 * Облегчённый купон для каталога на главной.
 *
 * CouponGrid — клиентский компонент, поэтому весь массив купонов уезжает к
 * посетителю внутри HTML, в RSC-потоке. Замер на проде: этот поток весит
 * 195 КБ из 574 КБ страницы, и это не разметка, а именно данные — двести
 * объектов со всеми вложенными полями.
 *
 * Причём объект магазина повторяется внутри каждого купона: у магазина с
 * десятью купонами описание и условия дублируются десять раз.
 *
 * Здесь отброшены поля, которые каталог не выводит ни разу. Проверено по
 * всем клиентским потребителям купонов, вес измерен на живой выдаче:
 *
 *   store.about            17,1 КБ
 *   store.conditions       10,0 КБ
 *   extraLinks              6,4 КБ
 *   store.activeBloggers    4,3 КБ
 *   promocode.group         4,2 КБ
 *   promocode.barcodeImage  4,1 КБ
 *   promocode.isBarcode     3,7 КБ
 *   affiliate.ordMarker     3,7 КБ
 *
 * Тип — структурное подмножество Coupon, поэтому страницы, которые передают
 * в карточку полный объект, продолжают работать без изменений.
 */
export type CatalogCoupon = Omit<Coupon, "promocode" | "store" | "affiliate" | "extraLinks"> & {
  promocode: Omit<
    Promocode,
    "minimumOrder" | "isUniversal"
  >;
  store: Omit<Store, "about" | "conditions" | "activeBloggers">;
  affiliate: Omit<Affiliate, "ordMarker">;
};

export function normalizeCatalogQuery(query: string): string {
  return query.trim().slice(0, 100).toLowerCase();
}

// One predicate for browser filtering and the scoped public catalog endpoint.
export function matchesCatalogQuery(c: CatalogCoupon | Coupon, normalizedQuery: string): boolean {
  return !normalizedQuery ||
    c.store.name.toLowerCase().includes(normalizedQuery) ||
    c.promocode.code.toLowerCase().includes(normalizedQuery) ||
    (c.promocode.bonusName ?? "").toLowerCase().includes(normalizedQuery);
}

export interface CatalogMeta {
  totalCoupons: number;
  totalStores: number;
  categories: Array<{ slug: string; name: string; count: number }>;
  regions: string[];
}

export function buildCatalogMeta(coupons: readonly Coupon[]): CatalogMeta {
  const storeSlugs = new Set<string>();
  const catMap = new Map<string, { slug: string; name: string; count: number }>();
  const regionSet = new Set<string>();

  for (const c of coupons) {
    storeSlugs.add(c.store.slug);

    const existingCat = catMap.get(c.store.categorySlug);
    if (existingCat) {
      existingCat.count += 1;
    } else {
      catMap.set(c.store.categorySlug, {
        slug: c.store.categorySlug,
        name: c.store.category,
        count: 1,
      });
    }

    const r = c.promocode.region;
    if (r && r !== "RU" && r !== "Россия") {
      for (const item of r.split(",")) {
        const trimmed = item.trim();
        if (trimmed) regionSet.add(trimmed);
      }
    }
  }

  return {
    totalCoupons: coupons.length,
    totalStores: storeSlugs.size,
    categories: [...catMap.values()].sort((a, b) => a.name.localeCompare(b.name, "ru")),
    regions: [...regionSet].sort((a, b) => a.localeCompare(b, "ru")),
  };
}

/**
 * Берёт первые `maxStoreGroups` уникальных магазинов вместе со всеми их купонами,
 * чтобы первый экран /catalog рендерился полностью, не таща весь фид в HTML.
 */
export function selectInitialCatalogSlice(
  coupons: readonly Coupon[],
  maxStoreGroups = 18,
): Coupon[] {
  const includedSlugs = new Set<string>();
  for (const c of coupons) {
    if (includedSlugs.has(c.store.slug)) continue;
    if (includedSlugs.size >= maxStoreGroups) continue;
    includedSlugs.add(c.store.slug);
  }
  return coupons.filter((c) => includedSlugs.has(c.store.slug));
}

export function toCatalogCoupon(c: Coupon): CatalogCoupon {
  const { promocode: p, store: s, affiliate: a } = c;
  return {
    id: c.id,
    promocode: {
      id: p.id,
      code: p.code,
      bonusName: p.bonusName,
      terms: p.terms,
      expires: p.expires,
      isHit: p.isHit,
      isBarcode: Boolean(p.isBarcode),
      barcodeImage: p.barcodeImage ?? null,
      isFirstOrderOnly: p.isFirstOrderOnly,
      customerTypeLabel: p.customerTypeLabel,
      group: p.group,
      region: p.region,
    },
    store: {
      id: s.id,
      name: s.name,
      slug: s.slug,
      logo: s.logo,
      category: s.category,
      categorySlug: s.categorySlug,
      site: s.site,
    },
    affiliate: {
      link: a.link,
      landingLink: a.landingLink,
      ordText: a.ordText,
    },
  };
}
