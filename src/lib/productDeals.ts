import rawDeals from "@/data/product-deals.json";

export interface ProductDeal {
  id: string;
  themeId: string;
  merchantId: number;
  merchantHost: string;
  name: string;
  vendor: string;
  price: number;
  oldPrice: number | null;
  discountPct: number | null;
  picture: string;
  url: string;
  erid: string;
  ordText: string;
}

export interface ProductTheme {
  id: string;
  label: string;
  categorySlugs: string[];
}

interface ProductDealsFile {
  updatedAt: string;
  themes: ProductTheme[];
  items: ProductDeal[];
}

const data = rawDeals as ProductDealsFile;

export function getProductDealsUpdatedAt(): string {
  return data.updatedAt || "";
}

export function getProductThemes(): ProductTheme[] {
  return Array.isArray(data.themes) ? data.themes : [];
}

export function getProductDeals(limit?: number): ProductDeal[] {
  const items = Array.isArray(data.items) ? data.items : [];
  return typeof limit === "number" ? items.slice(0, limit) : items;
}

export function getProductDealsByTheme(themeId: string, limit?: number): ProductDeal[] {
  const items = getProductDeals().filter((item) => item.themeId === themeId);
  return typeof limit === "number" ? items.slice(0, limit) : items;
}

export function getProductDealsForCategory(categorySlug: string, limit = 4): ProductDeal[] {
  const norm = String(categorySlug || "").trim().toLowerCase();
  const themes = getProductThemes();
  const matched = themes.filter((t) => t.categorySlugs.includes(norm)).map((t) => t.id);
  const all = getProductDeals();

  if (matched.length > 0) {
    const primary = all.filter((item) => matched.includes(item.themeId));
    if (primary.length >= limit) return primary.slice(0, limit);
    const seen = new Set(primary.map((i) => i.id));
    const fill = all.filter((i) => !seen.has(i.id));
    return [...primary, ...fill].slice(0, limit);
  }
  return all.slice(0, limit);
}
