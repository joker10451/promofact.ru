import { NextRequest, NextResponse } from "next/server";
import { isBearerAuthorized } from "@/lib/apiAuth";

export const dynamic = "force-dynamic";

async function handleDisabled(req: NextRequest) {
  const isAuthorized = isBearerAuthorized(req.headers.get("authorization"), [
    process.env.TELEGRAM_POSTING_SECRET,
    process.env.TELEGRAM_POSTING_SECRET_DEPLOYED,
    process.env.CRON_SECRET,
  ]);

  if (!isAuthorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(
    { ok: false, disabled: true, error: "Telegram autoposting is disabled as of 2027-01-01." },
    { status: 410 }
  );
}

export async function GET(req: NextRequest) {
  return handleDisabled(req);
}

export async function POST(req: NextRequest) {
  return handleDisabled(req);
}
