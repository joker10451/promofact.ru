import { NextResponse } from "next/server";
import { toCatalogCoupon } from "@/lib/catalogCoupon";
import { getCoupons } from "@/lib/perfluence";

export const revalidate = 3600;

export async function GET() {
  const coupons = await getCoupons();
  return NextResponse.json(
    {
      coupons: coupons.map(toCatalogCoupon),
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    },
  );
}
