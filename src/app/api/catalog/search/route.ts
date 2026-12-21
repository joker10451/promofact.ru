import { matchesCatalogQuery, normalizeCatalogQuery, toCatalogCoupon } from "@/lib/catalogCoupon";
import { getCoupons } from "@/lib/perfluence";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = normalizeCatalogQuery(new URL(request.url).searchParams.get("q") ?? "");
  if (!query) return Response.json({ coupons: [] });

  const coupons = await getCoupons();
  return Response.json({
    coupons: coupons.filter((coupon) => matchesCatalogQuery(coupon, query)).map(toCatalogCoupon),
  });
}
