import { NextRequest, NextResponse } from "next/server";
import { isBearerAuthorized } from "@/lib/apiAuth";
import { selectVkCandidates, type VkReview } from "@/lib/vkEditorial";
import { getCoupons } from "@/lib/perfluence";
import { toCatalogCoupon } from "@/lib/catalogCoupon";
import reviews from "@/data/vk-reviewed-offers.json";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // A Telegram or general cron credential must not authorize the VK endpoint.
  if (!isBearerAuthorized(req.headers.get("authorization"), [process.env.VK_POSTING_SECRET])) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  if (searchParams.get("dryRun") !== "true") {
    return NextResponse.json({ error: "Legacy VK send disabled; use the separate VK editorial workflow" }, { status: 410 });
  }
  const ownerId = process.env.VK_OWNER_ID?.trim() || "";
  const store = searchParams.get("store") || undefined;
  if (store && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(store)) {
    return NextResponse.json({ error: "Invalid store filter" }, { status: 400 });
  }
  if (!reviews.length) return NextResponse.json({ dryRun: true, previews: [], status: "no-reviewed-offers" });
  if (!/^-[1-9]\d{0,14}$/.test(ownerId)) return NextResponse.json({ error: "VK owner ID missing" }, { status: 503 });
  try {
    const candidates = selectVkCandidates((await getCoupons()).map(toCatalogCoupon), reviews as VkReview[], ownerId, Date.now(), store);
    return NextResponse.json({
      dryRun: true,
      // Actual rendered-card proof happens in scripts/vk-editorial-runner.mjs.
      status: "catalogue-preview-only",
      previews: candidates.slice(0, 3).map(c => ({ id: c.coupon.id, store: c.coupon.store.slug, text: c.text, url: c.url })),
    });
  } catch {
    return NextResponse.json({ error: "Catalogue unavailable" }, { status: 503 });
  }
}
