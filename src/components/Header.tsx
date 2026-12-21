import Link from "next/link";
import Image from "next/image";

import type { MegaMenuGroup } from "@/components/MegaMenu";
import CatalogMenus from "@/components/CatalogMenus";
import Icon from "@/components/Icon";
import { getCurrentSeasonalPromo } from "@/lib/seasonalEvents";
import HeaderSearchTrigger from "@/components/HeaderSearchTrigger";
import { getCategories, getCoupons, getStores } from "@/lib/perfluence";
import { compactStoreSearchSeed, serializeStoreSearchSeed, STORE_SEARCH_SEED_ID } from "@/lib/searchIndex";
import {
  CATEGORY_GROUPS,
  getCategoryDef,
  canonicalCategorySlug,
} from "@/lib/categoryTaxonomy";

// Прямые ссылки, которым не место в каталоге категорий.
const NAV = [
  { href: "/catalog", label: "Купоны", isHot: false },
  { href: "/collections/finansy-i-karty", label: "Карты и кэшбэк", isHot: false },
  { href: "/promokody", label: "Магазины", isHot: false },
  { href: "/collections", label: "Подборки", isHot: false },
  { href: "/sovety", label: "Советы", isHot: false },
];

/**
 * Счётчики берём из реальной выдачи, а не из справочника: показывать раздел
 * с нулём предложений — обманывать пользователя, поэтому пустые категории
 * и пустые разделы в меню не выводятся вовсе.
 */
function buildGroups(categories: Awaited<ReturnType<typeof getCategories>>): MegaMenuGroup[] {
  const counts = new Map<string, number>();
  for (const c of categories) {
    const slug = canonicalCategorySlug(c.slug);
    counts.set(slug, (counts.get(slug) ?? 0) + c.count);
  }

  return CATEGORY_GROUPS.map((g) => {
    const cats = g.categorySlugs
      .map((slug) => {
        const def = getCategoryDef(slug);
        const count = counts.get(slug) ?? 0;
        return def && count > 0
          ? { slug, label: def.label, blurb: def.blurb, count }
          : null;
      })
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .sort((a, b) => b.count - a.count);

    return {
      id: g.id,
      label: g.label,

      categories: cats,
      total: cats.reduce((s, c) => s + c.count, 0),
    };
  }).filter((g) => g.categories.length > 0);
}

export default async function Header() {
  const coupons = await getCoupons();
  const [categories, stores] = await Promise.all([getCategories(coupons), getStores(coupons)]);
  const groups = buildGroups(categories);
  const searchSeed = compactStoreSearchSeed(stores);
  const seasonal = getCurrentSeasonalPromo();
  const nav = seasonal ? [{ href: seasonal.href, label: seasonal.navLabel, isHot: true }, ...NAV] : NAV;

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-line shadow-xs">
      <script
        id={STORE_SEARCH_SEED_ID}
        type="application/json"
        dangerouslySetInnerHTML={{ __html: serializeStoreSearchSeed(searchSeed) }}
      />
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6">
        {/* Логотип */}
        <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 min-w-0 lg:shrink-0">
          <Link
            href="/"
            className="group flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight sm:text-xl shrink-0 text-ink"
          >
            <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-red via-red-dark to-yellow shadow-[0_4px_12px_-2px_rgba(255,51,85,0.4)] transition-transform group-hover:scale-105">
              <Image
                src="/icon.svg"
                alt=""
                width={20}
                height={20}
                priority
                className="h-5 w-5 brightness-0 invert"
              />
            </span>
            <span className="font-display font-extrabold tracking-tight">
              ПРОМО<span className="text-red">·</span>ФАКТ
            </span>
          </Link>

          {/* Навигация */}
          <CatalogMenus groups={groups} seasonal={seasonal} />

          <nav className="hidden lg:flex items-center gap-2.5 xl:gap-4 text-[13px] xl:text-sm font-bold text-ink/70 shrink-0">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`relative transition-all whitespace-nowrap py-1 ${
                  item.isHot
                    ? "inline-flex items-center gap-1 text-red font-extrabold hover:text-red-dark"
                    : "hover:text-ink after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-0 after:rounded-full after:bg-red after:transition-all hover:after:w-full"
                }`}
              >
                {item.isHot && <Icon name="flame" size={13} />}
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Правая часть: Search + Catalog CTA */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <HeaderSearchTrigger />

          <Link
            href="/catalog#catalog"
            className="hidden sm:flex lg:hidden xl:flex items-center gap-1.5 rounded-lg bg-red px-3.5 xl:px-4 py-2 text-xs xl:text-sm font-bold text-white hover:bg-red-dark transition-colors whitespace-nowrap"
          >
            <span>Все купоны →</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
