import { NextResponse } from "next/server";
import { toCatalogCoupon } from "@/lib/catalogCoupon";
import { buildCatalogSnapshot } from "@/lib/catalogSnapshot";
import { getCoupons } from "@/lib/perfluence";

export const revalidate = 3600;

export async function GET() {
  const coupons = (await getCoupons()).map(toCatalogCoupon);
  return NextResponse.json(
    {
      coupons,
      snapshot: buildCatalogSnapshot(coupons),
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    },
  );
}
