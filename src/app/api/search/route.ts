import { NextResponse } from "next/server";
import { getCategories, getCoupons, getStores } from "@/lib/perfluence";
import { isRealPromoCode } from "@/lib/dedupe";
import { matchStoreSearch, normalizeSearchTerm, convertKeyboardLayout } from "@/lib/searchUtils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawQ = (searchParams.get("q") || "").trim();

  // Build once from the same public-catalog snapshot, not once per result type.
  const coupons = await getCoupons();
  const stores = await getStores(coupons);

  if (!rawQ) {
    // Возвращаем популярные магазины по умолчанию
    const popularStores = stores.slice(0, 6).map((s) => ({
      name: s.name,
      slug: s.slug,
      logo: s.logo,
      category: s.category,
      couponCount: s.coupons.length,
    }));
    return NextResponse.json({ stores: popularStores, coupons: [], categories: [] });
  }

  const q = normalizeSearchTerm(rawQ);
  const convertedQ = normalizeSearchTerm(convertKeyboardLayout(rawQ));

  // Only shops approved by the shared public-catalogue gate appear in search.
  const matchingStores = stores
    .filter((s) => matchStoreSearch(s, rawQ))
    .slice(0, 6)
    .map((s) => ({
      name: s.name,
      slug: s.slug,
      logo: s.logo,
      category: s.category,
      couponCount: s.coupons.length,
    }));

  const matchingCategories = (await getCategories(coupons))
    .filter((cat) => {
      const name = normalizeSearchTerm(cat.name);
      const slug = normalizeSearchTerm(cat.slug);
      return (
        name.includes(q) ||
        slug.includes(q) ||
        (convertedQ && (name.includes(convertedQ) || slug.includes(convertedQ)))
      );
    })
    .slice(0, 4)
    .map((cat) => ({
      name: cat.name,
      slug: cat.slug,
      couponCount: cat.count,
    }));

  // Фильтруем купоны и акции (код, описание, условия, категория, имя и slug магазина)
  const matchingCoupons = coupons
    .filter((c) => {
      const code = normalizeSearchTerm(c.promocode.code);
      const bonus = normalizeSearchTerm(c.promocode.bonusName ?? "");
      const terms = normalizeSearchTerm(c.promocode.terms ?? "");
      const storeName = normalizeSearchTerm(c.store.name);
      const storeSlug = normalizeSearchTerm(c.store.slug);
      const category = normalizeSearchTerm(c.store.category ?? "");

      return (
        code.includes(q) ||
        bonus.includes(q) ||
        terms.includes(q) ||
        storeName.includes(q) ||
        storeSlug.includes(q) ||
        category.includes(q) ||
        (convertedQ &&
          (code.includes(convertedQ) ||
            bonus.includes(convertedQ) ||
            terms.includes(convertedQ) ||
            storeName.includes(convertedQ) ||
            category.includes(convertedQ))) ||
        matchStoreSearch(c.store, rawQ)
      );
    })
    .slice(0, 6)
    .map((c) => ({
      id: c.id,
      code: c.promocode.code,
      bonusName: c.promocode.bonusName || `Промокод ${c.promocode.code}`,
      storeName: c.store.name,
      storeSlug: c.store.slug,
      storeLogo: c.store.logo,
      isHit: c.promocode.isHit,
      isNoCode: !isRealPromoCode(c.promocode.code) || Boolean(c.promocode.isBarcode),
    }));

  return NextResponse.json({
    stores: matchingStores,
    coupons: matchingCoupons,
    categories: matchingCategories,
  });
}
