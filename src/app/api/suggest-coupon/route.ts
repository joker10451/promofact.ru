import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

interface SuggestedCouponEntry {
  id: string;
  createdAt: string;
  storeSlug: string;
  storeName: string;
  code: string;
  description: string;
  expires: string;
}

const SUGGESTIONS_FILE = path.join(process.cwd(), "data", "suggested-coupons.json");
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 5;
const rateMap = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const prev = (rateMap.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    rateMap.set(ip, prev);
    return true;
  }
  prev.push(now);
  rateMap.set(ip, prev);
  return false;
}

function appendSuggestion(entry: SuggestedCouponEntry): void {
  try {
    const dir = path.dirname(SUGGESTIONS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    let list: SuggestedCouponEntry[] = [];
    if (fs.existsSync(SUGGESTIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SUGGESTIONS_FILE, "utf8"));
      if (Array.isArray(parsed)) list = parsed;
    }
    list.unshift(entry);
    if (list.length > 500) list = list.slice(0, 500);
    const tmp = `${SUGGESTIONS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list, null, 2), "utf8");
    fs.renameSync(tmp, SUGGESTIONS_FILE);
  } catch {
    // Ignore FS write failures in restricted environments
  }
}

async function notifyTelegram(entry: SuggestedCouponEntry): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID || process.env.TELEGRAM_MODERATOR_CHAT_ID;
  if (!token || !chatId) return;

  const text = [
    `🆕 <b>Предложен промокод на сайте</b>`,
    `Магазин: <b>${entry.storeName}</b> (<code>${entry.storeSlug}</code>)`,
    `Код: <code>${entry.code || "без кода"}</code>`,
    `Условия: ${entry.description}`,
    entry.expires ? `Срок: ${entry.expires}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
    });
  } catch {
    // Non-blocking notification
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "Слишком много запросов. Попробуйте через минуту." }, { status: 429 });
    }

    const body = await request.json();
    // Honeypot anti-spam
    if (typeof body?.website === "string" && body.website.trim().length > 0) {
      return NextResponse.json({ ok: true });
    }

    const storeSlug = typeof body?.storeSlug === "string" ? body.storeSlug.trim().slice(0, 100) : "";
    const storeName = typeof body?.storeName === "string" ? body.storeName.trim().slice(0, 120) : "";
    const code = typeof body?.code === "string" ? body.code.trim().slice(0, 64) : "";
    const description = typeof body?.description === "string" ? body.description.trim().slice(0, 400) : "";
    const expires = typeof body?.expires === "string" ? body.expires.trim().slice(0, 60) : "";

    if (!storeName || (!code && description.length < 5) || description.length < 3) {
      return NextResponse.json(
        { error: "Укажите промокод и краткое описание скидки." },
        { status: 400 },
      );
    }

    const entry: SuggestedCouponEntry = {
      id: `sug_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      storeSlug,
      storeName,
      code,
      description,
      expires,
    };

    appendSuggestion(entry);
    void notifyTelegram(entry);

    return NextResponse.json({ ok: true, id: entry.id });
  } catch {
    return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
  }
}
