import { NextRequest, NextResponse } from "next/server";
import { isBearerAuthorized } from "@/lib/apiAuth";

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
  const store = searchParams.get("store") || undefined;
  if (store && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(store)) {
    return NextResponse.json({ error: "Invalid store filter" }, { status: 400 });
  }
  // No public site service-role endpoint to read or mutate review evidence.
  return NextResponse.json({ dryRun: true, previews: [], status: "use-private-vk-workflow" });
}
