import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export interface CouponStatEntry {
  opensToday: number;
  opensTotal: number;
  positive: number;
  negative: number;
  lastDate: string; // YYYY-MM-DD (Europe/Moscow)
}

type StatsStore = Record<string, CouponStatEntry>;

const STATS_FILE = path.join(process.cwd(), "data", "coupon-stats.json");
const VALID_EVENTS = new Set(["open", "positive", "negative"]);
const MAX_ID_LEN = 120;

let memoryStore: StatsStore | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

function getMskDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function loadStore(): StatsStore {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STATS_FILE)) {
      const raw = fs.readFileSync(STATS_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        memoryStore = parsed as StatsStore;
        return memoryStore;
      }
    }
  } catch {
    // Fallback to empty store if file is unreadable/corrupt
  }
  memoryStore = {};
  return memoryStore;
}

function scheduleFlush(): void {
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    try {
      const dir = path.dirname(STATS_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmp = `${STATS_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(loadStore()), "utf8");
      fs.renameSync(tmp, STATS_FILE);
    } catch {
      // Ignore write failures in read-only or restricted environments
    }
  }, 500);
}

function normalizeEntry(entry: CouponStatEntry | undefined, today: string): CouponStatEntry {
  if (!entry) {
    return { opensToday: 0, opensTotal: 0, positive: 0, negative: 0, lastDate: today };
  }
  if (entry.lastDate !== today) {
    return {
      opensToday: 0,
      opensTotal: entry.opensTotal || 0,
      positive: entry.positive || 0,
      negative: entry.negative || 0,
      lastDate: today,
    };
  }
  return entry;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const singleId = searchParams.get("id");
  const idsParam = searchParams.get("ids");

  const ids = (idsParam ? idsParam.split(",") : singleId ? [singleId] : [])
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= MAX_ID_LEN)
    .slice(0, 100);

  if (ids.length === 0) {
    return NextResponse.json({ stats: {} });
  }

  const store = loadStore();
  const today = getMskDate();
  const stats: Record<string, Omit<CouponStatEntry, "lastDate">> = {};

  for (const id of ids) {
    const entry = normalizeEntry(store[id], today);
    stats[id] = {
      opensToday: entry.opensToday,
      opensTotal: entry.opensTotal,
      positive: entry.positive,
      negative: entry.negative,
    };
  }

  return NextResponse.json({ stats });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const couponId = typeof body?.couponId === "string" ? body.couponId.trim() : "";
    const event = typeof body?.event === "string" ? body.event.trim() : "";

    if (!couponId || couponId.length > MAX_ID_LEN || !VALID_EVENTS.has(event)) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const store = loadStore();
    const today = getMskDate();
    const current = normalizeEntry(store[couponId], today);

    if (event === "open") {
      current.opensToday += 1;
      current.opensTotal += 1;
    } else if (event === "positive") {
      current.positive += 1;
    } else if (event === "negative") {
      current.negative += 1;
    }

    store[couponId] = current;
    scheduleFlush();

    return NextResponse.json({
      ok: true,
      stat: {
        opensToday: current.opensToday,
        opensTotal: current.opensTotal,
        positive: current.positive,
        negative: current.negative,
      },
    });
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
}
