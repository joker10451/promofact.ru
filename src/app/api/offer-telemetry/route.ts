import { NextRequest, NextResponse } from "next/server";
import { getOfferTelemetrySnapshot, recordOfferTelemetry } from "@/lib/offerTelemetry";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_UA_RE = /bot|crawler|spider|headless|lighthouse|pagespeed|slurp|yandexbot|googlebot/i;

export async function GET(req: NextRequest) {
  const idsParam = new URL(req.url).searchParams.get("ids") || "";
  const ids = idsParam
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^\d{1,12}$/.test(s))
    .slice(0, 100);

  return NextResponse.json(
    { ok: true, telemetry: getOfferTelemetrySnapshot(ids.length ? ids : undefined) },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}

export async function POST(req: NextRequest) {
  const ua = req.headers.get("user-agent") || "";
  if (!ua || BOT_UA_RE.test(ua)) {
    return NextResponse.json({ ok: true, ignored: "bot" }, { status: 202 });
  }

  try {
    const body = (await req.json()) as { couponIds?: unknown; event?: unknown };
    const event = body?.event === "click" ? "click" : body?.event === "seen" ? "seen" : null;
    if (!event || !Array.isArray(body?.couponIds)) {
      return NextResponse.json({ ok: false, error: "Invalid payload" }, { status: 400 });
    }
    const validIds = body.couponIds
      .map((x) => String(x).trim())
      .filter((s) => /^\d{1,12}$/.test(s))
      .slice(0, 30);

    if (validIds.length > 0) {
      recordOfferTelemetry(validIds, event);
    }
    return NextResponse.json(
      { ok: true, recorded: validIds.length },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed JSON" }, { status: 400 });
  }
}
