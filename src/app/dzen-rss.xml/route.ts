import { activeDzenItems, renderFeed } from "@/lib/dzenCouponFeed";

export const dynamic = "force-dynamic";
export async function GET() {
  return new Response(renderFeed(await activeDzenItems()), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
