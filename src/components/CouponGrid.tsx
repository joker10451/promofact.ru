"use client";

import Icon from "@/components/Icon";

import { useCallback, useMemo, useRef, useState, useEffect } from "react";
import CouponTicket from "@/components/CouponTicket";
import {
  matchesCatalogQuery, normalizeCatalogQuery,
  type CatalogCoupon, type CatalogMeta,
} from "@/lib/catalogCoupon";
import { isCouponActive, expiryTimestamp } from "@/lib/couponExpiry";
import { isRealPromoCode } from "@/lib/dedupe";
import { useCouponClock } from "@/lib/useCouponClock";
import { groupCatalogCoupons } from "@/lib/catalogGrouping";

type SortOrder = "hits" | "discount" | "expiring";

export default function CouponGrid({
  coupons: allCoupons,
  catalogMeta,
  proofsByCode,
  proofsByStore,
  excludeOfferKeys,
  initialQuery = "",
}: {
  coupons: CatalogCoupon[];
  catalogMeta?: CatalogMeta;
  initialQuery?: string;
  proofsByCode?: Record<string, number>;
  proofsByStore?: Record<number, number>;
  excludeOfferKeys?: string[];
}) {
  const [fullCoupons, setFullCoupons] = useState<CatalogCoupon[] | null>(null);
  const [catalogLoadFailed, setCatalogLoadFailed] = useState(false);
  const fetchPromiseRef = useRef<Promise<void> | null>(null);
  const hasMoreOnServer = Boolean(catalogMeta && catalogMeta.totalCoupons > allCoupons.length);
  const [query, setQuery] = useState(initialQuery);
  const [scopedSearch, setScopedSearch] = useState<{ key: string; coupons: CatalogCoupon[] | null } | null>(null);
  const queryKey = normalizeCatalogQuery(query);
  const canSearchScope = Boolean(queryKey && hasMoreOnServer && fullCoupons === null);
  const currentSearch = scopedSearch?.key === queryKey ? scopedSearch : null;
  const needsScopedCatalog = canSearchScope && !currentSearch;
  const scopedSearchFailed = canSearchScope && currentSearch?.coupons === null;
  const sourceCoupons = fullCoupons ?? currentSearch?.coupons ?? allCoupons;

  useEffect(() => {
    if (!needsScopedCatalog) return;
    // Catalog receives submitted query terms, not autocomplete keystrokes.
    // Use AbortController and a timer rather than AbortSignal.any/timeout,
    // which are missing in older Safari. Distinguish timeout (fallback) from
    // disposal (a changed query, or navigation, must not write stale state).
    const controller = new AbortController();
    let disposed = false;
    const timer = setTimeout(() => controller.abort(), 12000);
    fetch(`/api/catalog/search?q=${encodeURIComponent(queryKey)}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json() as { coupons?: CatalogCoupon[] };
        if (!Array.isArray(data.coupons) || controller.signal.aborted) throw new Error("Invalid catalog results");
        if (!disposed) setScopedSearch({ key: queryKey, coupons: data.coupons });
      })
      .catch(() => {
        if (!disposed) setScopedSearch({ key: queryKey, coupons: null });
      })
      .finally(() => clearTimeout(timer));
    return () => {
      disposed = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [needsScopedCatalog, queryKey]);

  const ensureFullCatalog = useCallback(async () => {
    if (!hasMoreOnServer || fullCoupons !== null || fetchPromiseRef.current) return;
    fetchPromiseRef.current = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch("/api/catalog", { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { coupons?: CatalogCoupon[] };
        if (!Array.isArray(data.coupons) || controller.signal.aborted) throw new Error("Invalid catalog results");
        setFullCoupons(data.coupons);
        setCatalogLoadFailed(false);
      } catch {
        setCatalogLoadFailed(true);
      } finally {
        clearTimeout(timer);
        fetchPromiseRef.current = null;
      }
    })();
    return fetchPromiseRef.current;
  }, [hasMoreOnServer, fullCoupons]);

  // Cached SSR can still contain an offer whose deadline elapsed since render.
  // After hydration hide it and refresh both the visible and total counters.
  const clientNow = useCouponClock();
  const currentCoupons = useMemo(
    () => clientNow === null
      ? sourceCoupons
      : sourceCoupons.filter((c) => isCouponActive(c.promocode.expires, clientNow)),
    [sourceCoupons, clientNow],
  );

  // Исключаем купоны из «Спецпредложений дня» — они уже показаны выше, а иначе
  // дублировались бы первыми карточками ленты. Ключ «магазин + код» убирает и
  // дубли того же оффера с другим id. Один раз здесь — и все счётчики,
  // фильтры и группировка ниже работают с уже очищенным списком.
  const coupons = useMemo(() => {
    if (!excludeOfferKeys || excludeOfferKeys.length === 0) return currentCoupons;
    const excluded = new Set(excludeOfferKeys);
    return currentCoupons.filter(
      (c) => !excluded.has(`${c.store.slug}::${(c.promocode.code || "").trim().toUpperCase()}`),
    );
  }, [currentCoupons, excludeOfferKeys]);
  // Featured coupons are not duplicated in the grid, but stay part of the total.
  const featuredCount = currentCoupons.length - coupons.length;
  const totalStoreCount = useMemo(
    () => new Set(currentCoupons.map((coupon) => coupon.store.slug)).size,
    [currentCoupons],
  );
  const [filter, setFilter] = useState<string>("all");
  const [quickFilter, setQuickFilter] = useState<
    "all" | "with-code" | "deals-only" | "hit" | "first" | "repeat" | "discount_20"
  >("all");
  const [sortBy, setSortBy] = useState<SortOrder>("hits");
  const [selectedRegion, setSelectedRegion] = useState<string>("all");

  // Keep /catalog statically prerendered and indexable; URL search is restored
  // after hydration without making the whole route dynamically rendered.
  useEffect(() => {
    const restoreQuery = () => {
      const q = new URLSearchParams(window.location.search).get("q");
      queueMicrotask(() => setQuery(q === null ? initialQuery : q.trim().slice(0, 100)));
    };
    restoreQuery();
    window.addEventListener("popstate", restoreQuery);
    return () => window.removeEventListener("popstate", restoreQuery);
  }, [initialQuery]);
  const [expandedStores, setExpandedStores] = useState<Record<number, boolean>>({});
  const [visibleLimit, setVisibleLimit] = useState(12);
  const [showAllRequested, setShowAllRequested] = useState(false);

  const needsFullCatalog =
    hasMoreOnServer &&
    fullCoupons === null &&
    !catalogLoadFailed &&
    (!queryKey || scopedSearchFailed) &&
    (scopedSearchFailed ||
      filter !== "all" ||
      quickFilter !== "all" ||
      selectedRegion !== "all" ||
      sortBy !== "hits" ||
      visibleLimit > 12 ||
      showAllRequested);

  useEffect(() => {
    if (needsFullCatalog) void ensureFullCatalog();
  }, [needsFullCatalog, ensureFullCatalog]);

  // Сброс лимита при изменении фильтров
  useEffect(() => {
    queueMicrotask(() => {
      setVisibleLimit(12);
      setShowAllRequested(false);
    });
  }, [filter, quickFilter, query, selectedRegion, sortBy]);

  useEffect(() => {
    const savedCity = localStorage.getItem("promofact_selected_city");
    if (!savedCity) return;
    queueMicrotask(() => setSelectedRegion(savedCity));
  }, []);

  const handleCityChange = (city: string) => {
    setSelectedRegion(city);
    try {
      localStorage.setItem("promofact_selected_city", city);
    } catch {}
  };

  // Слушатель поиска из Hero
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === "string") {
        setQuery(detail);
      }
    };
    window.addEventListener("promo:search", handler);
    return () => window.removeEventListener("promo:search", handler);
  }, []);

  const regionsList = useMemo(() => {
    if (fullCoupons === null && catalogMeta) return catalogMeta.regions;
    const set = new Set<string>();
    for (const c of coupons) {
      const r = c.promocode.region;
      if (r && r !== "RU" && r !== "Россия") {
        r.split(",").forEach((item) => {
          const trimmed = item.trim();
          if (trimmed) set.add(trimmed);
        });
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ru"));
  }, [coupons, fullCoupons, catalogMeta]);

  const cats = useMemo(() => {
    if (fullCoupons === null && catalogMeta) {
      return catalogMeta.categories.map(({ slug, name }) => ({ slug, name }));
    }
    const map = new Map<string, string>();
    for (const c of coupons) map.set(c.store.categorySlug, c.store.category);
    return [...map.entries()]
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }, [coupons, fullCoupons, catalogMeta]);

  const metaCatCounts = useMemo(() => {
    if (!catalogMeta) return null;
    return new Map(catalogMeta.categories.map((c) => [c.slug, c.count]));
  }, [catalogMeta]);

  const countByCat = (slug: string) =>
    fullCoupons === null && metaCatCounts
      ? metaCatCounts.get(slug) ?? 0
      : coupons.filter((c) => c.store.categorySlug === slug).length;

  const allCategoryCouponCount =
    fullCoupons === null && catalogMeta ? catalogMeta.totalCoupons : coupons.length;

  const extractDiscountValue = (bonus: string | null): number => {
    if (!bonus) return 0;
    const pct = bonus.match(/(\d+)\s*%/);
    if (pct) return parseInt(pct[1], 10);
    const rub = bonus.match(/(\d+[\s\d]*)\s*₽/);
    if (rub) return parseInt(rub[1].replace(/\s/g, ""), 10) / 50;
    return 0;
  };

  // Фильтрация
  const filteredCoupons = useMemo(() => {
    let res = coupons.filter((c) => {
      if (filter !== "all" && c.store.categorySlug !== filter) return false;

      // Быстрые фильтры
      if (quickFilter === "with-code" && (!isRealPromoCode(c.promocode.code) || c.promocode.isBarcode)) return false;
      if (quickFilter === "deals-only" && isRealPromoCode(c.promocode.code)) return false;
      if (quickFilter === "hit" && !c.promocode.isHit) return false;
      if (quickFilter === "first" && !c.promocode.isFirstOrderOnly) return false;
      if (quickFilter === "repeat" && c.promocode.isFirstOrderOnly) return false;
      if (quickFilter === "discount_20") {
        const bonus = c.promocode.bonusName ?? "";
        const m = bonus.match(/(\d+)\s*%/);
        const rub = bonus.match(/(\d+[\s\d]*)\s*₽/);
        const hasHighPct = m && parseInt(m[1], 10) >= 20;
        const hasHighRub = rub && parseInt(rub[1].replace(/\s/g, ""), 10) >= 500;
        if (!hasHighPct && !hasHighRub) return false;
      }

      // Регион
      if (selectedRegion !== "all") {
        const r = (c.promocode.region || "").toLowerCase();
        const isAllRu = !r || r === "ru" || r === "россия";
        const matchesCity = r.includes(selectedRegion.toLowerCase());
        if (!isAllRu && !matchesCity) return false;
      }

      return matchesCatalogQuery(c, queryKey);
    });

    if (sortBy === "discount") {
      res = [...res].sort((a, b) => extractDiscountValue(b.promocode.bonusName) - extractDiscountValue(a.promocode.bonusName));
    } else if (sortBy === "expiring") {
      res = [...res].sort((a, b) => {
        const d1 = expiryTimestamp(a.promocode.expires);
        const d2 = expiryTimestamp(b.promocode.expires);
        return d1 - d2;
      });
    }

    return res;
  }, [coupons, filter, queryKey, quickFilter, selectedRegion, sortBy]);

  // Keep the server's recommended order, or the visitor's explicit sort order.
  // First occurrence also selects the primary offer; numeric network IDs may differ.
  const groupedStoreList = useMemo(() => groupCatalogCoupons(filteredCoupons), [filteredCoupons]);

  const toggleExpand = (storeId: number) => {
    setExpandedStores((prev) => ({
      ...prev,
      [storeId]: !prev[storeId],
    }));
  };

  const isFiltered = filter !== "all" || quickFilter !== "all" ||
    selectedRegion !== "all" || query.trim().length > 0;
  const isCatalogSyncing = needsScopedCatalog || needsFullCatalog;
  const isShowingSearchPreview = needsScopedCatalog && groupedStoreList.length > 0;
  const scopedAndFullFailed = scopedSearchFailed && catalogLoadFailed && fullCoupons === null;
  const displayTotalCoupons =
    fullCoupons === null && catalogMeta ? catalogMeta.totalCoupons : currentCoupons.length;
  const displayTotalStores =
    fullCoupons === null && catalogMeta ? catalogMeta.totalStores : totalStoreCount;
  const hasCompleteResultSet = fullCoupons !== null || Array.isArray(currentSearch?.coupons);
  const effectiveVisibleLimit = showAllRequested && hasCompleteResultSet
    ? groupedStoreList.length
    : visibleLimit;
  const totalAvailableStoreGroups =
    !queryKey && fullCoupons === null && catalogMeta ? catalogMeta.totalStores : groupedStoreList.length;

  const quickChipCls = (active: boolean) =>
    `rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
      active
        ? "bg-red text-white"
        : "bg-white border border-line text-ink/80 hover:border-ink/40 shadow-2xs"
    }`;

  return (
    <section id="catalog" className="scroll-mt-20">
      {/* Заголовок секции */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-ink">
            Купоны на сегодня
          </h2>
          <p className="mt-1 text-xs font-semibold text-ink/70 sm:text-sm">
            {fullCoupons === null && catalogMeta ? (
              <>Всего в текущем каталоге: {catalogMeta.totalCoupons} предложений от {catalogMeta.totalStores} магазинов</>
            ) : (
              <>Всего в текущем каталоге: {currentCoupons.length} предложений от {totalStoreCount} магазинов</>
            )}
          </p>
          <p className="mt-1 text-xs text-ink/55" aria-live="polite">
            {isCatalogSyncing ? (
              needsScopedCatalog ? "Ищем подходящие предложения…" : "Загружаем весь каталог предложений..."
            ) : (
              <>
                {isFiltered ? "По выбранным фильтрам: " : "В каталоге ниже: "}
                {isFiltered ? filteredCoupons.length : displayTotalCoupons} предложений от{" "}
                {isFiltered ? groupedStoreList.length : displayTotalStores} магазинов
                {featuredCount > 0 && (
                  <> · <a href="#expiring" className="font-semibold text-red hover:underline">
                    ещё {featuredCount} в подборке выше
                  </a></>
                )}
              </>
            )}
          </p>
        </div>

        {/* Сортировка и выбор города */}
        <div className="flex flex-wrap items-center gap-2">
          {regionsList.length > 0 && (
            <div className="relative flex items-center">
              <Icon name="pin" size={13} className="absolute left-3 text-ink/60 pointer-events-none" />
              <select
                value={selectedRegion}
                onChange={(e) => handleCityChange(e.target.value)}
                className="appearance-none rounded-full border border-line bg-white py-1.5 pl-8 pr-8 text-xs font-bold text-ink shadow-2xs outline-none hover:border-ink/40 focus:border-ink transition-colors cursor-pointer"
                aria-label="Фильтр по городу"
              >
                <option value="all">Вся Россия</option>
                {regionsList.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
              <span className="absolute right-2.5 text-[10px] pointer-events-none text-ink/40">▼</span>
            </div>
          )}

          <div className="relative flex items-center">
            <Icon name="sort" size={13} className="absolute left-3 text-ink/60 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOrder)}
              className="appearance-none rounded-full border border-line bg-white py-1.5 pl-8 pr-8 text-xs font-bold text-ink shadow-2xs outline-none hover:border-ink/40 focus:border-ink transition-colors cursor-pointer"
              aria-label="Сортировка промокодов"
            >
              <option value="hits">Рекомендуемые</option>
              <option value="discount">По размеру скидки</option>
              <option value="expiring">Скоро сгорают</option>
            </select>
            <span className="absolute right-2.5 text-[10px] pointer-events-none text-ink/40">▼</span>
          </div>
        </div>
      </div>

      {/* Быстрые интерактивные фильтры */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <button
          type="button"
          onClick={() => setQuickFilter("all")}
          className={quickChipCls(quickFilter === "all")}
        >
          <Icon name="flame" size={14} />
          <span>Все предложения</span>
        </button>
        <button
          type="button"
          onClick={() => setQuickFilter("with-code")}
          className={quickChipCls(quickFilter === "with-code")}
        >
          <Icon name="tag" size={14} />
          <span>С промокодом</span>
        </button>
        <button
          type="button"
          onClick={() => setQuickFilter("deals-only")}
          className={quickChipCls(quickFilter === "deals-only")}
        >
          <Icon name="percent" size={14} />
          <span>Акции без кода</span>
        </button>
        <button
          type="button"
          onClick={() => setQuickFilter("hit")}
          className={quickChipCls(quickFilter === "hit")}
        >
          <Icon name="star" size={14} />
          <span>Хиты</span>
        </button>
        <button
          type="button"
          onClick={() => setQuickFilter("first")}
          className={quickChipCls(quickFilter === "first")}
        >
          <Icon name="gift" size={14} />
          <span>На первый заказ</span>
        </button>
        <button
          type="button"
          onClick={() => setQuickFilter("repeat")}
          className={quickChipCls(quickFilter === "repeat")}
        >
          <Icon name="repeat" size={14} />
          <span>Повторные заказы</span>
        </button>
        <button
          type="button"
          onClick={() => setQuickFilter("discount_20")}
          className={quickChipCls(quickFilter === "discount_20")}
        >
          <Icon name="sparkle" size={14} />
          <span>Скидки от 20% / 500 ₽</span>
        </button>
      </div>

      {/* Мобильная полоса категорий */}
      <div className="lg:hidden mb-4 flex flex-nowrap overflow-x-auto no-scrollbar gap-2 pb-1">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
            filter === "all"
              ? "bg-ink text-white"
              : "bg-white border border-line text-ink/70"
          }`}
        >
          Все · {allCategoryCouponCount}
        </button>
        {cats.map(({ slug, name }) => (
          <button
            key={slug}
            type="button"
            onClick={() => setFilter(slug)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
              filter === slug
                ? "bg-ink text-white"
                : "bg-white border border-line text-ink/70"
            }`}
          >
            <Icon name={slug} size={14} className="shrink-0" />
            <span>{name} · {countByCat(slug)}</span>
          </button>
        ))}
      </div>

      {/* Основной макет: Левый сайдбар категорий + Правая Masonry колоночная сетка */}
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Левая колонка: Категории (Desktop sticky) */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-20 space-y-1.5 bg-white border border-line rounded-2xl p-3 shadow-2xs">
          <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-ink/40">
            Категории
          </div>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filter === "all"
                ? "bg-ink text-white shadow-2xs"
                : "text-ink/70 hover:bg-paper hover:text-ink"
            }`}
          >
            <span className="flex items-center gap-1.5"><Icon name="tag" size={13} />Все направления</span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${filter === "all" ? "bg-white/20 text-white" : "bg-paper text-ink/60"}`}>
              {allCategoryCouponCount}
            </span>
          </button>
          {cats.map(({ slug, name }) => {
            const count = countByCat(slug);
            return (
              <button
                key={slug}
                type="button"
                onClick={() => setFilter(slug)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filter === slug
                    ? "bg-ink text-white shadow-2xs"
                    : "text-ink/70 hover:bg-paper hover:text-ink"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Icon name={slug} size={15} className="shrink-0 text-ink/50" />
                  <span className="truncate">{name}</span>
                </span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${filter === slug ? "bg-white/20 text-white" : "bg-paper text-ink/60"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Правая часть: Фильтры и Masonry сетка купонов */}
        <div className="w-full flex-1 min-w-0">
          {/* Статус поиска */}
          {query && (
            <div className="mb-4 flex items-center justify-between rounded-2xl bg-yellow/25 border border-yellow px-4 py-2.5 text-xs font-bold text-ink">
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5"><Icon name="search" size={13} />Результаты по запросу:</span>
                <span className="font-mono text-sm font-extrabold text-red">«{query}»</span>
              </div>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="rounded-lg bg-ink px-2.5 py-1 text-[11px] text-white hover:bg-ink/80 transition-colors"
              >
                Сбросить <Icon name="close" size={11} />
              </button>
            </div>
          )}

          {/* Бесшовный Masonry-каталог купонов без пустот и перекосов */}
          {isShowingSearchPreview && (
            <p role="status" className="mb-3 text-xs text-ink/65">Ищем среди всех предложений каталога...</p>
          )}
          {scopedAndFullFailed ? (
            <div role="alert" className="rounded-2xl border border-line bg-white px-6 py-14 text-center">
              <p className="font-bold text-ink/70">Не удалось загрузить результаты поиска</p>
              <p className="mt-1 text-sm text-ink/50">Проверьте соединение и повторите поиск.</p>
              <button
                type="button"
                onClick={() => {
                  setScopedSearch(null);
                  setCatalogLoadFailed(false);
                }}
                className="mt-5 rounded-full bg-yellow text-ink px-5 py-2.5 text-sm font-bold transition-all"
              >
                Повторить поиск
              </button>
            </div>
          ) : isCatalogSyncing && !isShowingSearchPreview ? (
            <div className="rounded-2xl border border-line bg-white px-6 py-14 text-center">
              <p className="font-bold text-ink/70">Ищем среди всех предложений каталога...</p>
            </div>
          ) : groupedStoreList.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-line bg-white px-6 py-14 text-center">
              <div className="font-display text-5xl font-extrabold text-ink/15">
                :(
              </div>
              <p className="mt-3 font-bold text-ink/70">Ничего не нашлось</p>
              <p className="mt-1 text-sm text-ink/50">
                Попробуйте другой запрос или сбросьте фильтры.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                  setQuickFilter("all");
                  setSortBy("hits");
                  setSelectedRegion("all");
                }}
                className="mt-5 rounded-full bg-yellow text-ink px-5 py-2.5 text-sm font-bold transition-all"
              >
                Сбросить фильтры
              </button>
            </div>
          ) : (
            <>
              <div className="columns-1 md:columns-2 gap-6">
                {groupedStoreList.slice(0, effectiveVisibleLimit).map(({ store, primaryCoupon, otherCoupons }) => {
                  const isExpanded = !!expandedStores[store.id];

                  return (
                    <div key={store.id} className="break-inside-avoid flex flex-col gap-2.5 mb-6">
                      {/* Главная карточка с лучшим предложением */}
                      <CouponTicket
                        coupon={primaryCoupon}
                        placement="home_catalog"
                        proofCount={proofsByCode?.[primaryCoupon.promocode.code] ?? 0}
                        storeProofCount={proofsByStore?.[store.id] ?? 0}
                      />

                      {/* Дополнительные промокоды магазина аккуратно под карточкой */}
                      {otherCoupons.length > 0 && (
                        <div className="rounded-2xl border border-line/70 bg-paper/60 p-2.5 shadow-2xs">
                          <button
                            type="button"
                            onClick={() => toggleExpand(store.id)}
                            className="w-full flex items-center justify-between py-2 px-3 rounded-xl bg-white border border-line/50 hover:border-ink/20 text-xs font-bold text-ink transition-all cursor-pointer shadow-2xs"
                          >
                            <span className="flex items-center gap-1.5">
                              <Icon name="tag" size={14} className="text-ink/60" />
                              <span>
                                {isExpanded
                                  ? `Скрыть другие промокоды (${otherCoupons.length})`
                                  : `Ещё ${otherCoupons.length} ${
                                      otherCoupons.length === 1 ? "промокод" : "промокода"
                                    } ${store.name}`}
                              </span>
                            </span>
                            <span className="text-red font-black text-xs">
                              <Icon name="chevron" size={13} className={`transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="mt-2.5 space-y-2.5 pt-2 border-t border-line/40">
                              {otherCoupons.map((c) => (
                                <CouponTicket
                                  key={`${c.id}-${c.promocode.code}`}
                                  coupon={c}
                                  placement="home_catalog"
                                  proofCount={proofsByCode?.[c.promocode.code] ?? 0}
                                  storeProofCount={proofsByStore?.[store.id] ?? 0}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Кнопки пагинации / Показать ещё */}
              {!isShowingSearchPreview && totalAvailableStoreGroups > effectiveVisibleLimit && (
                <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasCompleteResultSet) void ensureFullCatalog();
                      setVisibleLimit((prev) => prev + 12);
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-ink px-6 py-3.5 text-xs sm:text-sm font-bold text-white transition-all cursor-pointer"
                  >
                    <span>Показать ещё 12 предложений</span>
                    <span className="text-xs text-white/60 font-normal">
                      (осталось {totalAvailableStoreGroups - effectiveVisibleLimit})
                    </span>
                    <span>↓</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasCompleteResultSet) void ensureFullCatalog();
                      setShowAllRequested(true);
                      setVisibleLimit(totalAvailableStoreGroups);
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center rounded-2xl border border-line bg-white px-5 py-3.5 text-xs sm:text-sm font-bold text-ink/70 hover:text-ink hover:border-ink/40 transition-colors cursor-pointer"
                  >
                    Показать все ({totalAvailableStoreGroups})
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
