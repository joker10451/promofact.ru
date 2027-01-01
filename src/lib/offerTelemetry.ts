import fs from "node:fs";
import path from "node:path";

export interface OfferTelemetryEntry {
  seen: number;
  clicks: number;
  lastDate: string; // YYYY-MM-DD (Europe/Moscow)
}

type TelemetryStore = Record<string, OfferTelemetryEntry>;

const TELEMETRY_FILE = path.join(process.cwd(), "data", "offer-telemetry.json");
const MAX_KEYS = 5000;

let memoryStore: TelemetryStore | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

function getMskDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function loadStore(): TelemetryStore {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(TELEMETRY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TELEMETRY_FILE, "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        memoryStore = parsed as TelemetryStore;
        return memoryStore;
      }
    }
  } catch {
    // Fallback to empty store
  }
  memoryStore = {};
  return memoryStore;
}

function scheduleFlush(): void {
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    try {
      const store = loadStore();
      const keys = Object.keys(store);
      if (keys.length > MAX_KEYS) {
        keys
          .sort((a, b) => (store[a].lastDate < store[b].lastDate ? -1 : 1))
          .slice(0, keys.length - MAX_KEYS)
          .forEach((k) => delete store[k]);
      }
      const dir = path.dirname(TELEMETRY_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${TELEMETRY_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(store), "utf8");
      fs.renameSync(tmp, TELEMETRY_FILE);
    } catch {
      // Ignore write errors in read-only environments
    }
  }, 800);
}

export function recordOfferTelemetry(couponIds: Array<string | number>, event: "seen" | "click"): void {
  if (!couponIds.length) return;
  const store = loadStore();
  const today = getMskDate();
  let mutated = false;

  for (const rawId of couponIds.slice(0, 30)) {
    const id = String(rawId).trim();
    if (!/^\d{1,12}$/.test(id)) continue;
    const prev = store[id] || { seen: 0, clicks: 0, lastDate: today };
    if (event === "seen") {
      prev.seen += 1;
    } else {
      prev.clicks += 1;
    }
    prev.lastDate = today;
    store[id] = prev;
    mutated = true;
  }

  if (mutated) scheduleFlush();
}

export function getOfferTelemetrySnapshot(ids?: string[]): Record<string, OfferTelemetryEntry & { ctr: number }> {
  const store = loadStore();
  const out: Record<string, OfferTelemetryEntry & { ctr: number }> = {};
  const targetIds = ids && ids.length > 0 ? ids.slice(0, 100) : Object.keys(store).slice(0, 200);
  for (const id of targetIds) {
    const entry = store[id];
    if (!entry) continue;
    const ctr = entry.seen > 0 ? Number(((entry.clicks / entry.seen) * 100).toFixed(2)) : 0;
    out[id] = { ...entry, ctr };
  }
  return out;
}

/**
 * Bayesian-smoothed CTR score (0..1) so offers with 1/1 clicks don't outrank
 * proven offers with 25/100 clicks. Prior = 4% CTR over 25 virtual impressions.
 */
export function computeCtrBoost(seen: number, clicks: number): number {
  const s = Math.max(0, Number(seen) || 0);
  const c = Math.max(0, Math.min(s, Number(clicks) || 0));
  const priorClicks = 1;
  const priorSeen = 25;
  return (c + priorClicks) / (s + priorSeen);
}

/**
 * Computes a truthful AggregateRating strictly from real visitor feedback votes
 * persisted in data/coupon-stats.json. Returns null when fewer than 3 real votes
 * exist so fabricated ratings are never emitted in JSON-LD.
 */
export function getStoreVerifiedRating(
  couponIds: Array<string | number>,
): { ratingValue: number; ratingCount: number; bestRating: 5; worstRating: 1 } | null {
  if (!couponIds.length) return null;
  try {
    const statsFile = path.join(process.cwd(), "data", "coupon-stats.json");
    if (!fs.existsSync(statsFile)) return null;
    const raw = JSON.parse(fs.readFileSync(statsFile, "utf8")) as Record<
      string,
      { positive?: number; negative?: number }
    >;
    let positive = 0;
    let negative = 0;
    for (const id of couponIds) {
      const entry = raw[String(id)];
      if (!entry) continue;
      positive += Math.max(0, Number(entry.positive) || 0);
      negative += Math.max(0, Number(entry.negative) || 0);
    }
    const total = positive + negative;
    if (total < 3) return null;
    const ratingValue = Number((1 + 4 * (positive / total)).toFixed(1));
    return { ratingValue, ratingCount: total, bestRating: 5, worstRating: 1 };
  } catch {
    return null;
  }
}
