import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Durable VPS-only data; outside Git and .next, survives an application deployment. */
export const MAX_LIVE_WIDGET_BYTES = 8 * 1024 * 1024;

export interface LiveWidgetSnapshot {
  version: 1;
  payload: string;
  digest: string;
  validatedCount: number;
  updatedAt: string;
}

export function liveWidgetSnapshotPath(): string {
  return process.env.PERFLUENCE_LIVE_SNAPSHOT_PATH ||
    path.join(process.cwd(), "data", "local", "perfluence-live-widget.json");
}

export function widgetDigest(payload: string): string {
  return createHash("sha256").update(payload).digest("hex");
}

export function normalizeWidgetPayload(raw: string): string {
  if (Buffer.byteLength(raw, "utf8") > MAX_LIVE_WIDGET_BYTES) throw new Error("WIDGET_TOO_LARGE");
  const parsed = JSON.parse(raw) as { data?: unknown } | null;
  if (!parsed || !Array.isArray(parsed.data) || parsed.data.length === 0) {
    throw new Error("EMPTY_OR_INVALID_WIDGET");
  }
  // Persist only the catalog, not unrelated top-level response metadata.
  return JSON.stringify({ data: parsed.data });
}

export function readLiveWidgetSnapshot(filename = liveWidgetSnapshotPath()): LiveWidgetSnapshot | null {
  try {
    if (statSync(filename).size > 2 * MAX_LIVE_WIDGET_BYTES + 4096) return null;
    const value = JSON.parse(readFileSync(filename, "utf8")) as Partial<LiveWidgetSnapshot>;
    if (value.version !== 1 || typeof value.payload !== "string" ||
        typeof value.digest !== "string" || value.digest !== widgetDigest(value.payload) ||
        typeof value.validatedCount !== "number" || !Number.isSafeInteger(value.validatedCount) ||
        value.validatedCount < 1 || typeof value.updatedAt !== "string" ||
        !Number.isFinite(Date.parse(value.updatedAt))) return null;
    normalizeWidgetPayload(value.payload);
    return value as LiveWidgetSnapshot;
  } catch {
    return null;
  }
}

/** Refuse empty/abnormally truncated catalogs. Keep the last known good data on failure. */
export function assertLiveWidgetSize(validatedCount: number, previous: LiveWidgetSnapshot | null): void {
  if (!Number.isSafeInteger(validatedCount) || validatedCount < 1) throw new Error("NO_VERIFIED_WIDGET_OFFERS");
  if (previous && previous.validatedCount >= 10 && validatedCount * 2 < previous.validatedCount) {
    throw new Error("SUSPICIOUS_WIDGET_SHRINK");
  }
}

/** Write complete replacement in the same directory and atomically rename. */
export function saveLiveWidgetSnapshot(
  payload: string,
  validatedCount: number,
  filename = liveWidgetSnapshotPath(),
): LiveWidgetSnapshot {
  const normalized = normalizeWidgetPayload(payload);
  const old = readLiveWidgetSnapshot(filename);
  assertLiveWidgetSize(validatedCount, old);
  const digest = widgetDigest(normalized);
  if (old?.digest === digest && old.validatedCount === validatedCount) return old;
  const snapshot: LiveWidgetSnapshot = {
    version: 1, payload: normalized, digest, validatedCount, updatedAt: new Date().toISOString(),
  };
  mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
  const temp = filename + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temp, JSON.stringify(snapshot), { encoding: "utf8", mode: 0o600, flag: "wx" });
    renameSync(temp, filename);
  } finally {
    rmSync(temp, { force: true });
  }
  return snapshot;
}
